import { mae, r2, rmse } from '@/core/metrics/regression'
import { canUseMape, mape, mase } from '@/core/metrics/forecast'
import type { ForecastPredictor, Predictor } from '@/core/types'
import type { ForecastCandidate, ModelFamily, RegressionCandidate } from '@/core/models/registry'
import { familiesFor } from '@/core/models/registry'
import { fitHoltWithInitialSearch } from '@/core/models/holt'
import { makeRepeatedFolds, type Fold } from './kfold'
import { rollingOrigins } from './rolling'

export type MainMetric = 'rmse' | 'mae'

export type FailureCode = 'rank' | 'non_finite' | 'fit_error'

/** 一次评测单元（回归一折 / 时序一个预测原点）的稳定编号 */
export function foldKey(repeat: number, fold: number): string {
  return `r${repeat}f${fold}`
}

/**
 * 由稳定片段派生 32 位种子。相同片段在任何环境、任何候选集合下都得到同一个数，
 * 因此内层划分与模型随机流不会被「多选了一个模型」打乱。
 */
export function deriveSeed(...parts: Array<string | number>): number {
  let hash = 2166136261 >>> 0
  for (const part of parts) {
    const text = String(part)
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i)
      hash = Math.imul(hash, 16777619) >>> 0
    }
    hash ^= 0x9e3779b9
    hash = Math.imul(hash, 16777619) >>> 0
  }
  return hash >>> 0
}

/** 行索引摘要：长度 + 顺序敏感哈希 + 首尾预览，用于核对两次运行是否用了同一批行 */
function digestIndices(indices: number[]): string {
  let hash = 2166136261 >>> 0
  for (const index of indices) {
    hash ^= index & 0xffff
    hash = Math.imul(hash, 16777619) >>> 0
    hash ^= (index >>> 16) & 0xffff
    hash = Math.imul(hash, 16777619) >>> 0
  }
  const preview =
    indices.length <= 8
      ? indices.join(',')
      : `${indices.slice(0, 4).join(',')}…${indices.slice(-4).join(',')}`
  return `n=${indices.length};h=${(hash >>> 0).toString(16)};${preview}`
}

export interface FoldMetrics {
  repeat: number
  fold: number
  rmse: number
  mae: number
  r2: number
  mase: number | null
  mape: number | null
}

/** 失败折占位：没有分数也要留住计划键、测试行摘要与原因 */
export interface FoldFailure {
  key: string
  repeat: number
  fold: number
  testDigest: string
  code: FailureCode
  reason: string
}

export interface FoldPlanEntry {
  kind: 'fold'
  key: string
  repeat: number
  fold: number
  trainSize: number
  testSize: number
  trainDigest: string
  testDigest: string
  /** 内层调参划分的种子：全局种子 + 重复号 + 外折号，所有候选共用 */
  innerSeed: number
}

export interface OriginPlanEntry {
  kind: 'origin'
  key: string
  /** 预测原点：训练段最后一个时点（绝对索引） */
  origin: number
  /** 目标时点（绝对索引） */
  target: number
  /** 预测步长，一步预测为 1 */
  step: number
  trainSize: number
  trainDigest: string
}

export type PlanEntry = FoldPlanEntry | OriginPlanEntry

/** 先建立、再填结果的评测计划：失败单元同样占一个位置 */
export interface EvaluationPlan {
  mode: 'regression' | 'forecast'
  entries: PlanEntry[]
}

export interface ModelRun {
  familyId: string
  familyLabel: string
  candidateId: string
  candidateLabel: string
  params: number
  /** 主指标的折均值，用于排序；没有可用折时为 NaN */
  loss: number
  /** 已完成的折；失败折不伪造分数，见 failures */
  folds: FoldMetrics[]
  /** 每个重复的主指标均值，用于「重复间最优一致性」 */
  perRepeat: number[]
  summary: {
    rmse: number
    mae: number
    r2: number
    mase: number | null
    mape: number | null
  }
  /** 计划折数（含失败折）。旧记录可能缺失，缺失时按 folds.length 处理 */
  plannedFolds?: number
  completedFolds?: number
  failedFolds?: number
  /** 覆盖率 = 完成折 / 计划折；<1 时默认暂停胜负判断 */
  coverage?: number
  failures?: FoldFailure[]
  /** 该模型自己的随机流种子，由稳定模型 ID 与全局配置派生 */
  streamSeed?: number
  status?: 'ok' | 'partial' | 'failed'
}

export interface SamplePrediction {
  index: number
  yTrue: number
  predictions: Record<string, number>
}

export interface ExportBlock {
  indices: number[]
  yTrue: number[]
  predictions: Record<string, number[]>
}

export interface RunConfig {
  mode: 'regression' | 'forecast'
  x: number[][]
  y: number[]
  familyIds: string[]
  repetitions: number
  folds: number
  seed: number
  mainMetric: MainMetric
  /** 内层超参搜索折数，默认 3 */
  innerFolds?: number
  onProgress?: (done: number, total: number) => void
}

export interface RunResult {
  mode: 'regression' | 'forecast'
  seed: number
  repetitions: number
  folds: number
  mainMetric: MainMetric
  /** 样本量，用于效应量与所需样本的换算 */
  n: number
  models: ModelRun[]
  samplePredictions: SamplePrediction[]
  exportBlock: ExportBlock | null
  /** 回归：逐折损失；时序：逐点损失。供 M4 做配对检验 */
  lossSeries: Record<string, number[]>
  /** 与 lossSeries 一一对应的计划键；只有键相同的两个值才允许配对 */
  lossKeys?: Record<string, string[]>
  /** 先建立、再填结果的评测计划 */
  plan?: EvaluationPlan
  /** 目标列是否只有一个取值：此时 R² 与相对改善都没有定义 */
  targetConstant?: boolean
  /** 外层折的测试/训练规模比，供 Nadeau-Bengio 修正 */
  testTrainRatio: number
  elapsedMs: number
}

const SCORE_EPS = 1e-12

function messageOf(cause: unknown): string {
  if (cause instanceof Error) return cause.message
  return String(cause)
}

function classifyFailure(cause: unknown): FailureCode {
  const message = messageOf(cause)
  if (/秩亏|秩不足|rank/i.test(message)) return 'rank'
  if (/非有限|NaN|Infinity/i.test(message)) return 'non_finite'
  return 'fit_error'
}

function pickCandidate(
  family: Extract<ModelFamily, { kind: 'regression' }>,
  xTrain: number[][],
  yTrain: number[],
  inner: Fold[] | undefined,
  mainMetric: MainMetric,
  streamSeed: number,
): RegressionCandidate {
  const candidates = family.candidates
  if (candidates.length === 1 || !inner || inner.length === 0) return candidates[0]!

  let best = candidates[0]!
  let bestScore = Number.POSITIVE_INFINITY
  let bestTie = Number.POSITIVE_INFINITY

  for (const candidate of candidates) {
    let sum = 0
    let count = 0
    for (const fold of inner) {
      try {
        const model = candidate.fit(
          fold.train.map((index) => xTrain[index]!),
          fold.train.map((index) => yTrain[index]!),
        )
        const truth = fold.test.map((index) => yTrain[index]!)
        const predicted = fold.test.map((index) => model.predict(xTrain[index]!))
        if (!predicted.every(Number.isFinite)) continue
        const loss = mainMetric === 'rmse' ? rmse(truth, predicted) : mae(truth, predicted)
        if (Number.isFinite(loss)) {
          sum += loss
          count++
        }
      } catch {
        // 单个候选失败不影响同家族其他候选
      }
    }
    const score = count > 0 ? sum / count : Number.POSITIVE_INFINITY
    // 平局用模型自己的随机流打破，保证与候选顺序无关
    const tie = deriveSeed(streamSeed, candidate.id)
    const better =
      score < bestScore - SCORE_EPS ||
      (Math.abs(score - bestScore) <= SCORE_EPS && tie < bestTie)
    if (better) {
      best = candidate
      bestScore = score
      bestTie = tie
    }
  }

  return best
}

function meanOf(values: number[]): number {
  const finite = values.filter((value) => Number.isFinite(value))
  if (finite.length === 0) return Number.NaN
  return finite.reduce((sum, value) => sum + value, 0) / finite.length
}

export function runComparison(config: RunConfig): RunResult {
  const started = Date.now()
  const families = familiesFor(config.mode).filter((family) =>
    config.familyIds.includes(family.id),
  )

  const models: ModelRun[] = []
  const exportPredictions: Record<string, number[]> = {}
  let exportIndices: number[] = []
  let exportTruth: number[] = []
  const lossSeries: Record<string, number[]> = {}
  const lossKeys: Record<string, string[]> = {}

  const sumMap = new Map<number, Record<string, number>>()
  const countMap = new Map<number, Record<string, number>>()

  function recordPrediction(index: number, familyId: string, value: number): void {
    const sums = sumMap.get(index) ?? {}
    sums[familyId] = (sums[familyId] ?? 0) + value
    sumMap.set(index, sums)
    const counts = countMap.get(index) ?? {}
    counts[familyId] = (counts[familyId] ?? 0) + 1
    countMap.set(index, counts)
  }

  const n = config.y.length
  const targetConstant = n > 0 && config.y.every((value) => value === config.y[0])

  if (config.mode === 'regression') {
    const folds = makeRepeatedFolds(n, config.folds, config.repetitions, config.seed)
    const innerFolds = Math.max(2, Math.min(config.innerFolds ?? 3, config.folds - 1))

    // 1) 先建计划：重复号、折号、训练/测试索引摘要
    const entries: FoldPlanEntry[] = folds.map((fold) => ({
      kind: 'fold',
      key: foldKey(fold.repeat, fold.fold),
      repeat: fold.repeat,
      fold: fold.fold,
      trainSize: fold.train.length,
      testSize: fold.test.length,
      trainDigest: digestIndices(fold.train),
      testDigest: digestIndices(fold.test),
      innerSeed: deriveSeed('inner', config.seed, fold.repeat, fold.fold),
    }))
    const plan: EvaluationPlan = { mode: 'regression', entries }

    // 2) 内层划分在模型循环之前派生一次，所有候选共用同一套内层折
    const innerSplits = new Map<string, Fold[]>()
    entries.forEach((entry, index) => {
      const trainSize = folds[index]!.train.length
      if (trainSize < innerFolds * 2) return
      innerSplits.set(
        entry.key,
        makeRepeatedFolds(trainSize, innerFolds, 1, entry.innerSeed),
      )
    })

    const total = folds.length * families.length
    let done = 0

    for (const family of families) {
      if (family.kind !== 'regression') continue

      const foldRows: FoldMetrics[] = []
      const failures: FoldFailure[] = []
      const perRepeat = new Map<number, number[]>()
      const foldLosses: number[] = []
      const familyKeys: string[] = []
      const candidateCounts = new Map<
        string,
        { id: string; label: string; count: number; params: number }
      >()
      let collected = false
      const streamSeed = deriveSeed('model', config.seed, family.id)

      folds.forEach((fold, index) => {
        const entry = entries[index]!
        try {
          const xTrain = fold.train.map((row) => config.x[row]!)
          const yTrain = fold.train.map((row) => config.y[row]!)
          const candidate = pickCandidate(
            family,
            xTrain,
            yTrain,
            innerSplits.get(entry.key),
            config.mainMetric,
            streamSeed,
          )
          const model: Predictor = candidate.fit(xTrain, yTrain)

          const truth = fold.test.map((row) => config.y[row]!)
          const predicted = fold.test.map((row) => model.predict(config.x[row]!))
          if (!predicted.every((value) => Number.isFinite(value))) {
            throw new Error('预测值出现非有限数（NaN/Inf）')
          }

          const foldRmse = rmse(truth, predicted)
          const foldMae = mae(truth, predicted)
          const foldR2 = r2(truth, predicted)
          const primary = config.mainMetric === 'rmse' ? foldRmse : foldMae
          if (!Number.isFinite(primary)) {
            throw new Error(`${config.mainMetric.toUpperCase()} 出现非有限数（NaN/Inf）`)
          }

          foldRows.push({
            repeat: fold.repeat,
            fold: fold.fold,
            rmse: foldRmse,
            mae: foldMae,
            r2: foldR2,
            mase: null,
            mape: null,
          })
          familyKeys.push(entry.key)
          foldLosses.push(primary)

          const list = perRepeat.get(fold.repeat) ?? []
          list.push(primary)
          perRepeat.set(fold.repeat, list)

          for (let i = 0; i < fold.test.length; i++) {
            recordPrediction(fold.test[i]!, family.id, predicted[i]!)
          }

          if (fold.repeat === 0 && fold.fold === 0 && !collected) {
            collected = true
            exportIndices = fold.test.slice()
            exportTruth = truth.slice()
            exportPredictions[family.id] = predicted.slice()
          }

          candidateCounts.set(candidate.id, {
            id: candidate.id,
            label: candidate.label,
            count: (candidateCounts.get(candidate.id)?.count ?? 0) + 1,
            params: candidate.params(config.x[0]?.length ?? 0),
          })
        } catch (cause) {
          // 失败折保留占位，不换模型、不静默丢弃
          failures.push({
            key: entry.key,
            repeat: fold.repeat,
            fold: fold.fold,
            testDigest: entry.testDigest,
            code: classifyFailure(cause),
            reason: messageOf(cause),
          })
        }

        done++
        config.onProgress?.(done, total)
      })

      const repeatMeans = [...perRepeat.keys()]
        .sort((a, b) => a - b)
        .map((key) => meanOf(perRepeat.get(key) ?? []))

      const chosen = [...candidateCounts.values()].sort((a, b) => b.count - a.count)[0]
      const candidateLabel =
        chosen && candidateCounts.size > 1
          ? `${chosen.label}（按折自选，最常见 ${chosen.count}/${foldRows.length} 折）`
          : (chosen?.label ?? '')

      models.push({
        familyId: family.id,
        familyLabel: family.label,
        candidateId: chosen?.id ?? '',
        candidateLabel,
        params: chosen?.params ?? 0,
        loss: meanOf(foldLosses),
        folds: foldRows,
        perRepeat: repeatMeans,
        summary: {
          rmse: meanOf(foldRows.map((row) => row.rmse)),
          mae: meanOf(foldRows.map((row) => row.mae)),
          r2: meanOf(foldRows.map((row) => row.r2)),
          mase: null,
          mape: null,
        },
        plannedFolds: entries.length,
        completedFolds: foldRows.length,
        failedFolds: failures.length,
        coverage: entries.length > 0 ? foldRows.length / entries.length : 0,
        failures,
        streamSeed,
        status:
          foldRows.length === 0 ? 'failed' : failures.length > 0 ? 'partial' : 'ok',
      })
      lossSeries[family.id] = foldLosses
      lossKeys[family.id] = familyKeys
    }

    return {
      mode: 'regression',
      seed: config.seed,
      repetitions: config.repetitions,
      folds: config.folds,
      mainMetric: config.mainMetric,
      n,
      models,
      samplePredictions: buildSamples(sumMap, countMap, config.y),
      exportBlock:
        exportIndices.length > 0
          ? { indices: exportIndices, yTrue: exportTruth, predictions: exportPredictions }
          : null,
      lossSeries,
      lossKeys,
      plan,
      targetConstant,
      testTrainRatio: 1 / (config.folds - 1),
      elapsedMs: Date.now() - started,
    }
  }

  const splits = rollingOrigins(n)

  // 1) 先建计划：预测原点、目标时点、步长
  const planEntries: OriginPlanEntry[] = splits.map((split) => ({
    kind: 'origin',
    key: `t${split.testIndex}`,
    origin: split.trainEnd - 1,
    target: split.testIndex,
    step: 1,
    trainSize: split.trainEnd,
    trainDigest: `0..${split.trainEnd - 1}`,
  }))
  const plan: EvaluationPlan = { mode: 'forecast', entries: planEntries }

  const total = splits.length * families.length
  let done = 0

  for (const family of families) {
    if (family.kind !== 'forecast') continue

    const candidate: ForecastCandidate = family.candidates[0]!
    const predictions: number[] = []
    const truths: number[] = []
    const indices: number[] = []
    const failures: FoldFailure[] = []
    const familyKeys: string[] = []
    const pointLosses: number[] = []
    let trainScale: number[] = []
    /** Holt 只在初始窗口定参，之后固定，避免每个测试点重复网格搜索 */
    let holtFitter: ((series: number[]) => ForecastPredictor) | null = null

    splits.forEach((split, index) => {
      const entry = planEntries[index]!
      try {
        const yTrain = config.y.slice(0, split.trainEnd)
        if (trainScale.length === 0) trainScale = yTrain
        const model =
          family.id === 'holt'
            ? (holtFitter ??= fitHoltWithInitialSearch(yTrain))(yTrain)
            : candidate.fit(yTrain)
        const value = model.predict()
        const truth = config.y[split.testIndex]!
        if (!Number.isFinite(value) || !Number.isFinite(truth)) {
          throw new Error('预测值或真值出现非有限数（NaN/Inf）')
        }
        predictions.push(value)
        truths.push(truth)
        indices.push(split.testIndex)
        familyKeys.push(entry.key)
        pointLosses.push(
          config.mainMetric === 'rmse' ? (truth - value) ** 2 : Math.abs(truth - value),
        )
        recordPrediction(split.testIndex, family.id, value)
      } catch (cause) {
        failures.push({
          key: entry.key,
          repeat: 0,
          fold: split.testIndex,
          testDigest: `target=${split.testIndex};origin=${split.trainEnd - 1}`,
          code: classifyFailure(cause),
          reason: messageOf(cause),
        })
      }

      done++
      config.onProgress?.(done, total)
    })

    const streamSeed = deriveSeed('model', config.seed, family.id)
    const completed = predictions.length
    const coverage = planEntries.length > 0 ? completed / planEntries.length : 0

    // 时序 RMSE：全部滚动点的平方误差先平均，再开根号
    const foldRmse = completed > 0 ? rmse(truths, predictions) : Number.NaN
    const foldMae = completed > 0 ? mae(truths, predictions) : Number.NaN
    const foldR2 = completed > 0 ? r2(truths, predictions) : Number.NaN
    const foldMase = completed > 0 ? mase(truths, predictions, trainScale) : null
    const foldMape = completed > 0 && canUseMape(truths) ? mape(truths, predictions) : null
    const primary = config.mainMetric === 'rmse' ? foldRmse : foldMae

    models.push({
      familyId: family.id,
      familyLabel: family.label,
      candidateId: candidate.id,
      candidateLabel: candidate.label,
      params: candidate.params(),
      loss: primary,
      folds:
        completed > 0
          ? [
              {
                repeat: 0,
                fold: 0,
                rmse: foldRmse,
                mae: foldMae,
                r2: foldR2,
                mase: foldMase,
                mape: foldMape,
              },
            ]
          : [],
      perRepeat: completed > 0 ? [primary] : [],
      summary: {
        rmse: foldRmse,
        mae: foldMae,
        r2: foldR2,
        mase: foldMase,
        mape: foldMape,
      },
      plannedFolds: planEntries.length,
      completedFolds: completed,
      failedFolds: failures.length,
      coverage,
      failures,
      streamSeed,
      status: completed === 0 ? 'failed' : failures.length > 0 ? 'partial' : 'ok',
    })

    lossSeries[family.id] = pointLosses
    lossKeys[family.id] = familyKeys

    if (completed > 0) {
      exportIndices = indices.slice()
      exportTruth = truths.slice()
      exportPredictions[family.id] = predictions.slice()
    }
  }

  return {
    mode: 'forecast',
    seed: config.seed,
    repetitions: config.repetitions,
    folds: config.folds,
    mainMetric: config.mainMetric,
    n,
    models,
    samplePredictions: buildSamples(sumMap, countMap, config.y),
    exportBlock:
      exportIndices.length > 0
        ? { indices: exportIndices, yTrue: exportTruth, predictions: exportPredictions }
        : null,
    lossSeries,
    lossKeys,
    plan,
    targetConstant,
    testTrainRatio: 0,
    elapsedMs: Date.now() - started,
  }
}

function buildSamples(
  sumMap: Map<number, Record<string, number>>,
  countMap: Map<number, Record<string, number>>,
  y: number[],
): SamplePrediction[] {
  return [...sumMap.keys()]
    .sort((a, b) => a - b)
    .map((index) => {
      const sums = sumMap.get(index) ?? {}
      const counts = countMap.get(index) ?? {}
      const predictions: Record<string, number> = {}
      for (const key of Object.keys(sums)) {
        predictions[key] = sums[key]! / Math.max(1, counts[key] ?? 1)
      }
      return { index, yTrue: y[index]!, predictions }
    })
}
