import { mae, rmse } from '@/core/metrics/regression'
import { dieboldMariano } from '@/core/tests/dm'
import { holm } from '@/core/tests/holm'
import { correctedResampledT } from '@/core/tests/resampledT'
import type { ModelRun, RunResult } from '@/core/validation/run'
import { ALPHA, DELTA } from './thresholds'

export type VerdictState = 'win' | 'equivalent' | 'unclear'

/**
 * 判定门槛状态：先判断「能不能比较」，再判断「差多少」。
 * 覆盖不足、只剩一个模型、全部失败、常量目标、非有限数、检验退化各自独立，
 * 任何一种都不是「胜负」。
 */
export type VerdictStatus =
  | 'comparable'
  | 'coverage'
  | 'single_model'
  | 'no_model'
  | 'constant_target'
  | 'non_finite'
  | 'degenerate'

export type StepStage = 'data' | 'protocol' | 'estimate' | 'test' | 'threshold' | 'limits'

export type StepTone = 'ok' | 'warn' | 'fail'

/** 固定顺序的判定步骤：数据与覆盖 → 协议 → 点估计与差距 → 检验可靠性与方向 → 阈值 → 限制 */
export interface VerdictStep {
  stage: StepStage
  title: string
  detail: string
  tone: StepTone
}

export interface ModelCoverage {
  familyId: string
  familyLabel: string
  planned: number
  completed: number
  failed: number
  ratio: number
  reasons: string[]
}

export interface PairwiseVsBest {
  familyId: string
  familyLabel: string
  pRaw: number
  pAdjusted: number
  statistic: number
  meanDiff: number
  degenerate: boolean
  significant: boolean
  /** 实际参与配对的评测单元数 */
  matched: number
  testStatus: 'ok' | 'degenerate' | 'insufficient'
}

/** 排行榜与判定共用的排序/并列规则 */
export interface ModelRank {
  familyId: string
  familyLabel: string
  loss: number
  /** 同分并列使用相同名次 */
  rank: number
}

/** 共同成功子集上的单个候选指标：只描述，不排名 */
export interface CommonSubsetMetric {
  familyId: string
  familyLabel: string
  /** 共同键上的主指标（回归：共同折均值；时序：共同点损失先聚合成 RMSE/MAE） */
  loss: number
  /** 实际参与计算的共同评测单元数 */
  matched: number
}

/**
 * 共同成功子集：只保留所有候选都成功完成的评测单元（同一折 / 同一目标时点）。
 * 覆盖不足时用于探索性观察，默认不生成，也不参与胜负与可信集合。
 */
export interface CommonSubset {
  available: boolean
  /** 不可用原因；可用时为空字符串 */
  reason: string
  /** 共同成功的评测单元键，保持第一个候选的顺序 */
  keys: string[]
  /** 共同键数 */
  count: number
  /** 参与共同子集的候选数 */
  modelCount: number
  /** 计划评测单元数，用于说明缺失了多少 */
  plannedUnits: number
  /** 按候选原有顺序给出，不排序、不排名 */
  metrics: CommonSubsetMetric[]
  /** 缺失提示 */
  missingNote: string
  /** 固定警告：仅供探索，不能据此下正式胜负 */
  warning: string
}

export interface DecideOptions {
  /** 附带「共同成功子集」探索性指标；默认不生成 */
  commonSubset?: boolean
}

export interface Verdict {
  state: VerdictState
  label: string
  headline: string
  status: VerdictStatus
  /** 覆盖不足或退化时只展示描述性结果，不判胜负 */
  descriptiveOnly: boolean
  steps: VerdictStep[]
  coverage: ModelCoverage[]
  /** 计划评测单元数（回归折数 / 时序原点数） */
  plannedUnits: number
  /** 次优与最优的绝对差（主指标单位） */
  absoluteDiff: number
  /** 相对改善是否有定义；次优主指标为 0 时只报绝对差 */
  relativeAvailable: boolean
  /** 两两差值的口径与单位 */
  pairwiseUnit: string
  ranks: ModelRank[]
  bestFamilyId: string
  bestLabel: string
  credibleIds: string[]
  excludedIds: string[]
  pairwise: PairwiseVsBest[]
  alpha: number
  delta: number
  effect: number
  bestLoss: number
  secondLoss: number
  consistency: number
  nextSteps: string[]
  /** 覆盖不足时的探索性共同子集；默认不生成 */
  commonSubset?: CommonSubset
}

const COMMON_SUBSET_WARNING =
  '仅供探索：共同子集只保留所有候选都成功完成的评测单元，困难样本可能集中缺失，分数会偏乐观，不能据此下正式胜负，也不改变「暂不判定」结论与可信集合。'

const RELATIVE_TOLERANCE = 1e-12

function sameScore(a: number, b: number): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false
  return Math.abs(a - b) <= RELATIVE_TOLERANCE * Math.max(1, Math.abs(a), Math.abs(b))
}

function compareModels(a: ModelRun, b: ModelRun): number {
  const finiteA = Number.isFinite(a.loss)
  const finiteB = Number.isFinite(b.loss)
  if (!finiteA && !finiteB) return a.familyId.localeCompare(b.familyId)
  if (!finiteA) return 1
  if (!finiteB) return -1
  if (!sameScore(a.loss, b.loss)) return a.loss - b.loss
  return a.familyId.localeCompare(b.familyId)
}

/**
 * 排行榜排序：未舍入分数 + 明确容差；同分并列同名次。
 * 判定与表格都调用它，保证「判定里的第一名」就是「表里的第一名」。
 */
export function rankModels(models: ModelRun[]): ModelRank[] {
  const sorted = [...models].sort(compareModels)
  const ranks: ModelRank[] = []
  let current = 0
  let previous: number | null = null
  sorted.forEach((model, index) => {
    if (previous === null || !sameScore(model.loss, previous)) current = index + 1
    previous = model.loss
    ranks.push({
      familyId: model.familyId,
      familyLabel: model.familyLabel,
      loss: model.loss,
      rank: current,
    })
  })
  return ranks
}

function plannedOf(model: ModelRun): number {
  return model.plannedFolds ?? model.folds.length
}

function completedOf(model: ModelRun): number {
  return model.completedFolds ?? model.folds.length
}

function coverageOf(model: ModelRun): number {
  const planned = plannedOf(model)
  if (planned <= 0) return 0
  return Math.min(1, Math.max(0, completedOf(model) / planned))
}

function num(value: number | null | undefined, digits = 4): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(digits)
}

function pct(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return `${(value * 100).toFixed(1)}%`
}

function sortedCoverage(result: RunResult): ModelCoverage[] {
  return result.models.map((model) => {
    const planned = plannedOf(model)
    const completed = completedOf(model)
    const failed = model.failedFolds ?? Math.max(0, planned - completed)
    const reasons: string[] = []
    for (const failure of model.failures ?? []) {
      if (!reasons.includes(failure.reason)) reasons.push(failure.reason)
    }
    return {
      familyId: model.familyId,
      familyLabel: model.familyLabel,
      planned,
      completed,
      failed,
      ratio: planned > 0 ? completed / planned : 0,
      reasons,
    }
  })
}

function keysFor(
  result: RunResult,
  model: ModelRun,
): { keys: string[] | undefined; values: number[] } {
  const values = result.lossSeries[model.familyId] ?? []
  const keys = result.lossKeys?.[model.familyId]
  if (keys && keys.length === values.length) return { keys, values }
  return { keys: undefined, values }
}

/** 时序的 lossSeries 存的是逐点损失（平方/绝对），RMSE 需要先平均再开根号 */
function aggregateCommonLoss(
  values: number[],
  mode: RunResult['mode'],
  mainMetric: RunResult['mainMetric'],
): number {
  if (values.length === 0) return Number.NaN
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  if (mode === 'forecast' && mainMetric === 'rmse') return Math.sqrt(mean)
  return mean
}

/**
 * 只在所有候选都成功完成的评测单元（同一折 / 同一目标时点）上算描述性指标。
 * 任何候选缺键或键对不齐都直接判不可用，不按索引硬凑。
 */
function commonSubsetOf(result: RunResult, plannedUnits: number): CommonSubset {
  const unavailable = (reason: string): CommonSubset => ({
    available: false,
    reason,
    keys: [],
    count: 0,
    modelCount: result.models.length,
    plannedUnits,
    metrics: [],
    missingNote: '',
    warning: COMMON_SUBSET_WARNING,
  })

  if (result.models.length < 2) {
    return unavailable('候选不足 2 个，共同成功子集需要至少 2 个候选才有比较意义。')
  }

  const series = result.models.map((model) => ({
    model,
    ...keysFor(result, model),
  }))

  const withoutKeys = series.filter((entry) => !entry.keys)
  if (withoutKeys.length > 0) {
    const labels = withoutKeys.map((entry) => entry.model.familyLabel).join('、')
    return unavailable(
      `运行记录缺少「${labels}」的评测单元编号（lossKeys），无法核对哪些折与其他候选对齐；重跑一次生成新记录后再看。`,
    )
  }

  const lookup = series.map((entry) => {
    const map = new Map<string, number>()
    entry.keys!.forEach((key, index) => map.set(key, entry.values[index]!))
    return map
  })

  const keys = (series[0]!.keys ?? []).filter((key) =>
    lookup.every((map) => {
      const value = map.get(key)
      return value !== undefined && Number.isFinite(value)
    }),
  )

  if (keys.length === 0) {
    return unavailable('没有任何评测单元被全部候选共同完成，共同子集为空；请先补齐失败折后重跑。')
  }

  const metrics: CommonSubsetMetric[] = series.map((entry, index) => {
    const values = keys.map((key) => lookup[index]!.get(key)!)
    return {
      familyId: entry.model.familyId,
      familyLabel: entry.model.familyLabel,
      loss: aggregateCommonLoss(values, result.mode, result.mainMetric),
      matched: values.length,
    }
  })

  const missing = Math.max(0, plannedUnits - keys.length)
  const missingNote =
    missing > 0
      ? `计划 ${plannedUnits} 个评测单元，共同完成 ${keys.length} 个；其余 ${missing} 个至少有一个候选缺失（失败或未完成）。如果失败集中在困难样本，共同子集的分数会偏乐观。`
      : `全部 ${plannedUnits} 个评测单元都被所有候选完成；共同子集与全量口径一致，但这里仍只是描述性指标。`

  return {
    available: true,
    reason: '',
    keys,
    count: keys.length,
    modelCount: result.models.length,
    plannedUnits,
    metrics,
    missingNote,
    warning: COMMON_SUBSET_WARNING,
  }
}

export function decide(
  result: RunResult,
  alpha = ALPHA,
  delta = DELTA,
  options: DecideOptions = {},
): Verdict {
  const ranks = rankModels(result.models)
  const byId = new Map(result.models.map((model) => [model.familyId, model]))
  const usable = ranks
    .filter((item) => Number.isFinite(item.loss))
    .map((item) => byId.get(item.familyId)!)
  const coverage = sortedCoverage(result)
  const plannedUnits = coverage.reduce((max, item) => Math.max(max, item.planned), 0)
  const minCompleted = coverage.reduce(
    (min, item) => Math.min(min, item.completed),
    Number.POSITIVE_INFINITY,
  )
  const failedUnits = coverage.reduce((max, item) => Math.max(max, item.failed), 0)
  const pairwiseUnit =
    result.mode === 'forecast'
      ? result.mainMetric === 'rmse'
        ? '平方损失差（单位²）'
        : '绝对损失差（单位）'
      : '主指标差（单位）'

  const nonFinite = result.models.some((model) =>
    (model.failures ?? []).some((failure) => failure.code === 'non_finite'),
  )

  let status: VerdictStatus = 'comparable'
  if (result.targetConstant) status = 'constant_target'
  else if (usable.length === 0) status = 'no_model'
  else if (usable.length === 1) status = 'single_model'
  else if (nonFinite) status = 'non_finite'
  else if (usable.some((model) => coverageOf(model) < 1)) status = 'coverage'

  const best = usable[0]
  const second = usable[1]
  const bestLoss = best?.loss ?? Number.NaN
  const secondLoss = second?.loss ?? Number.NaN
  const absoluteDiff =
    best && second && Number.isFinite(second.loss) ? second.loss - best.loss : Number.NaN
  const relativeAvailable =
    Number.isFinite(secondLoss) && secondLoss > 0 && Number.isFinite(absoluteDiff)
  const effect = relativeAvailable ? absoluteDiff / secondLoss : 0

  let consistency = 0
  if (best) {
    const repeats = best.perRepeat.length
    let bestWins = 0
    for (let repeat = 0; repeat < repeats; repeat++) {
      let minimum = Number.POSITIVE_INFINITY
      let winner = ''
      for (const model of usable) {
        const value = model.perRepeat[repeat]
        if (value !== undefined && Number.isFinite(value) && value < minimum) {
          minimum = value
          winner = model.familyId
        }
      }
      if (winner === best.familyId) bestWins++
    }
    consistency = repeats > 0 ? bestWins / repeats : 0
  }

  let pairwise: PairwiseVsBest[] = []
  let credibleIds: string[] = []
  let excludedIds: string[] = []

  if (status === 'comparable' && best) {
    const bestSeries = keysFor(result, best)
    const raw = usable.slice(1).map((model) => {
      const series = keysFor(result, model)
      let pRaw = 1
      let statistic = 0
      let meanDiff = Number.NaN
      let degenerate = false
      let matched = 0

      const observed = result.mode === 'regression'
        ? correctedResampledT(
            series.values,
            bestSeries.values,
            result.testTrainRatio,
            1,
            series.keys,
            bestSeries.keys,
          )
        : dieboldMariano(series.values, bestSeries.values, series.keys, bestSeries.keys)

      if (observed) {
        pRaw = observed.p
        statistic = observed.statistic
        meanDiff = observed.meanDiff
        matched = observed.matched
        degenerate = 'degenerate' in observed ? observed.degenerate : false
      } else {
        degenerate = true
      }

      return { model, pRaw, statistic, meanDiff, degenerate, matched }
    })

    const adjusted = holm(
      raw.map((item) => item.pRaw),
      alpha,
    )
    pairwise = raw.map((item, index) => {
      const pAdjusted = adjusted.adjusted[index] ?? 1
      const significant = adjusted.rejected[index] ?? false
      const testStatus: PairwiseVsBest['testStatus'] =
        item.matched < 2 ? 'insufficient' : item.degenerate ? 'degenerate' : 'ok'
      return {
        familyId: item.model.familyId,
        familyLabel: item.model.familyLabel,
        pRaw: item.pRaw,
        pAdjusted,
        statistic: item.statistic,
        meanDiff: item.meanDiff,
        degenerate: item.degenerate,
        significant,
        matched: item.matched,
        testStatus,
      }
    })

    credibleIds = [
      best.familyId,
      ...pairwise.filter((item) => item.pAdjusted >= alpha).map((item) => item.familyId),
    ]
    excludedIds = pairwise
      .filter((item) => item.pAdjusted < alpha)
      .map((item) => item.familyId)

    // 所有检验都退化时，点估计仍可展示，但不能据此判胜负
    if (pairwise.length > 0 && pairwise.every((item) => item.testStatus !== 'ok')) {
      status = 'degenerate'
    }
  }

  const descriptiveOnly = status !== 'comparable'
  if (descriptiveOnly) {
    credibleIds = []
    excludedIds = []
  }

  const bestLabel = best?.familyLabel ?? ''
  const secondLabel = second?.familyLabel ?? ''
  const deltaPercent = `${(delta * 100).toFixed(0)}%`
  const diffText = relativeAvailable
    ? `绝对差 ${num(absoluteDiff)}，相对 ${pct(effect)}`
    : `绝对差 ${num(absoluteDiff)}（次优主指标为 ${num(secondLoss)}，相对改善无定义，只报绝对差）`

  let state: VerdictState = 'unclear'
  let label = '本次未检出差异'
  let headline = ''

  if (descriptiveOnly) {
    label = '暂不判定'
    if (status === 'coverage') {
      const incomplete = coverage
        .filter((item) => item.ratio < 1)
        .map((item) => `${item.familyLabel} 完成 ${item.completed}/${item.planned}`)
        .join('、')
      headline = `覆盖不足：${incomplete}（失败 ${failedUnits} 个评测单元），暂不能公平比较；下面只展示可用分数、覆盖率与失败原因。`
    } else if (status === 'no_model') {
      headline = '所有候选都没有完成任何一折，暂不判定；下面只列出失败原因。'
    } else if (status === 'single_model') {
      headline = '只有一个模型完成验证，无法比较，暂不判定。'
    } else if (status === 'constant_target') {
      headline = '目标列所有取值相同：R²、相对改善与胜负比较都没有定义，只展示描述性结果。'
    } else if (status === 'non_finite') {
      headline = '有折的预测或损失出现非有限数（NaN/Inf），覆盖无法核对，暂不判定。'
    } else {
      headline = '损失差分方差为零或配对单元不足，检验退化，本次未检出差异。'
    }
  } else if (credibleIds.length > 1) {
    state = 'unclear'
    label = '本次未检出差异'
    const credibleLabels = ranks
      .filter(
        (item) =>
          item.familyId !== (best?.familyId ?? '') && credibleIds.includes(item.familyId),
      )
      .map((item) => item.familyLabel)
    const excludedLabels = ranks
      .filter((item) => excludedIds.includes(item.familyId))
      .map((item) => item.familyLabel)
    headline =
      excludedLabels.length === 0
        ? `与参照的探索性比较：以 ${bestLabel} 为参照，校正后仍无法把 ${credibleLabels.join('、')} 与它区分开，本次未检出差异。`
        : `与参照的探索性比较：以 ${bestLabel} 为参照，无法把 ${credibleLabels.join('、')} 与它区分开，本次未检出差异；可排除 ${excludedLabels.join('、')}。`
  } else if (relativeAvailable && effect >= delta) {
    state = 'win'
    label = '观察改善超过门槛'
    headline = `与参照的探索性比较：${bestLabel} 的主指标比次优 ${secondLabel} 低 ${num(absoluteDiff)}（相对 ${pct(effect)}），超过事前门槛 δ=${deltaPercent}。`
  } else {
    state = 'equivalent'
    label = '观察改善未达门槛'
    headline = `与参照的探索性比较：${bestLabel} 与次优 ${secondLabel} 的差距 ${diffText}，低于事前门槛 δ=${deltaPercent}，观察改善未达门槛。`
  }

  const significantCount = pairwise.filter((item) => item.significant).length
  const matchedMax = pairwise.reduce((max, item) => Math.max(max, item.matched), 0)
  const directionOk = pairwise.every((item) => !item.significant || item.meanDiff > 0)

  const steps: VerdictStep[] = [
    {
      stage: 'data',
      title: '数据与覆盖',
      detail: descriptiveOnly && status !== 'degenerate'
        ? `计划 ${plannedUnits} 个评测单元；最少的一个候选只完成 ${minCompleted} 个，共 ${failedUnits} 个单元失败。可用分数照常展示，但不在不完整覆盖上判胜负；若失败集中在困难样本，剩下的共同子集分数会偏乐观。`
        : `样本 ${result.n} 行；计划 ${plannedUnits} 个评测单元，全部候选都已完成（最少 ${minCompleted} 个）。`,
      tone: descriptiveOnly && status !== 'degenerate' ? 'warn' : 'ok',
    },
    {
      stage: 'protocol',
      title: '协议是否允许推断',
      detail:
        result.mode === 'regression'
          ? `重复 K 折：${result.repetitions} 次重复 × ${result.folds} 折，主指标 ${result.mainMetric.toUpperCase()}，聚合为「先算每折，再对折取均值」。`
          : `滚动原点一步预测：扩展窗口、逐点向前，主指标 ${result.mainMetric.toUpperCase()}；RMSE 由全部滚动平方误差平均后再开根号。`,
      tone: 'ok',
    },
    {
      stage: 'estimate',
      title: '点估计与差距',
      detail: best
        ? `第一名 ${bestLabel} 的主指标 ${num(bestLoss)}，次优 ${secondLabel} ${num(secondLoss)}；${diffText}。`
        : '没有可用的点估计。',
      tone: best ? 'ok' : 'fail',
    },
    {
      stage: 'test',
      title: '检验可靠性与方向',
      detail:
        pairwise.length === 0
          ? '没有进入配对检验：先满足覆盖与候选数量条件。'
          : `${result.mode === 'regression' ? 'Nadeau-Bengio 校正重采样 t' : 'Diebold-Mariano（Newey-West）'} 配对 ${matchedMax} 个单元后做 Holm 校正；${significantCount} 个候选与参照可辨，方向${directionOk ? '与排序一致' : '与排序不一致，需谨慎'}。`,
      tone: pairwise.length === 0 ? 'warn' : directionOk ? 'ok' : 'warn',
    },
    {
      stage: 'threshold',
      title: '事前门槛',
      detail: `δ=${deltaPercent}（运行前确定）；本次观察差 ${relativeAvailable ? pct(effect) : '无相对改善定义'}，${!descriptiveOnly && state === 'win' ? '达到门槛' : '未达门槛或不可判定'}。`,
      tone: !descriptiveOnly && state === 'win' ? 'ok' : 'warn',
    },
    {
      stage: 'limits',
      title: '限制与下一步',
      detail:
        '第一名由同一批折选出，存在轻微乐观偏差；嵌套模型的 DM 检验偏保守；解释模式假设样本独立；Holt 在初始窗口定参后固定。以上限制只限定解释边界，不改变上面的描述性事实。',
      tone: 'warn',
    },
  ]

  const nextSteps: string[] = []
  if (state === 'unclear' && (status === 'comparable' || status === 'degenerate') && best && second) {
    nextSteps.push(
      `当前在 ${matchedMax} 个可比单元上，${bestLabel} 与 ${secondLabel} 的差距 ${diffText}；增加可比单元或更换主指标之前，不给方向性结论。`,
    )
    nextSteps.push(
      '排行榜里的「等权组合」是参考行：它不保证更准，只是降低押错单一模型的风险，不参与判定。',
    )
    const credibleModels = usable.filter((model) => credibleIds.includes(model.familyId))
    const simplest = credibleModels.reduce(
      (current, model) => (model.params < current.params ? model : current),
      credibleModels[0] ?? best,
    )
    nextSteps.push(
      credibleModels.length > 0
        ? `若必须选，可信集合里参数最少的是「${simplest.familyLabel}」（参数规模 ${simplest.params}）；参数少只说明复杂度低，不构成过拟合风险的判断。`
        : `若必须选，点估计第一的是「${simplest.familyLabel}」（参数规模 ${simplest.params}），但当前没有形成可信集合；参数少只说明复杂度低，不构成过拟合风险的判断。`,
    )
  }

  const verdict: Verdict = {
    state,
    label,
    headline,
    status,
    descriptiveOnly,
    steps,
    coverage,
    plannedUnits,
    absoluteDiff,
    relativeAvailable,
    pairwiseUnit,
    ranks,
    bestFamilyId: best?.familyId ?? '',
    bestLabel,
    credibleIds,
    excludedIds,
    pairwise,
    alpha,
    delta,
    effect,
    bestLoss,
    secondLoss,
    consistency,
    nextSteps,
  }

  // 只在显式开启时附带，且不回流到 state / credibleIds 等任何判定字段
  if (options.commonSubset) verdict.commonSubset = commonSubsetOf(result, plannedUnits)

  return verdict
}

export interface CombinationReference {
  rmse: number
  mae: number
  loss: number
}

/** 等权组合的参考分数；基于每样本跨折平均预测，仅作参考，不参与判定 */
export function combinationReference(result: RunResult): CombinationReference | null {
  const samples = result.samplePredictions
  if (samples.length === 0 || result.models.length < 2) return null

  const ids = result.models.map((model) => model.familyId)
  const truth: number[] = []
  const predicted: number[] = []

  for (const sample of samples) {
    if (!Number.isFinite(sample.yTrue)) continue
    let sum = 0
    let count = 0
    for (const id of ids) {
      const value = sample.predictions[id]
      if (value !== undefined && Number.isFinite(value)) {
        sum += value
        count++
      }
    }
    if (count === 0) continue
    truth.push(sample.yTrue)
    predicted.push(sum / count)
  }

  if (truth.length === 0) return null
  const rmseValue = rmse(truth, predicted)
  const maeValue = mae(truth, predicted)
  return { rmse: rmseValue, mae: maeValue, loss: result.mainMetric === 'rmse' ? rmseValue : maeValue }
}
