import { meanOfFoldMetrics } from '@/core/metrics/aggregate'
import { SALES_DEFAULT_AMPLITUDE, generateSalesSeries } from '@/data/benchmarks'
import {
  DEFAULT_EXPERIMENT_SPEC,
  EXPERIMENT_MODELS,
  SEASON_OFF_SPEC,
  createExperimentSpec,
  type ExperimentHyperparams,
  type ExperimentMode,
  type ExperimentModelId,
  type ExperimentModelSpec,
  type ExperimentSpec,
} from './spec'

export type ForecastResult =
  | { ok: true; forecast: number[] }
  | { ok: false; reason: string }

export interface ExperimentPoint {
  month: number
  predicted: number
  actual: number
  /** 实际 − 预测；正数表示低估，负数表示高估 */
  signedError: number
  absoluteError: number
  squaredError: number
}

export interface ModelRun {
  modelId: ExperimentModelId
  name: string
  hyperparams: ExperimentHyperparams
  status: 'ok' | 'failed'
  failureReason: string | null
  points: ExperimentPoint[]
  rmse: number | null
  mae: number | null
}

export interface LeaderboardEntry {
  modelId: ExperimentModelId
  name: string
  rmse: number
  mae: number
  /** 并列时名次相同 */
  rank: number
}

export interface EvaluationPlanEntry {
  key: string
  modelId: ExperimentModelId
  originMonth: number
  targetMonth: number
  trainSize: number
  horizon: number
}

export interface EvaluationPlan {
  planKey: string
  specId: string
  mode: ExperimentMode
  entries: EvaluationPlanEntry[]
}

export interface ExperimentRun {
  runId: string
  spec: ExperimentSpec
  /** 与 plan.planKey 相同，便于记录页直接读取 */
  planKey: string
  dataId: string
  generatorVersion: string
  mode: ExperimentMode
  amplitude: number
  seed: number
  unit: string
  /** 评测前的初始训练段（第 1–48 月）；逐目标月的窗口见 plan */
  train: number[]
  months: number[]
  actual: number[]
  models: ModelRun[]
  leaderboard: LeaderboardEntry[]
  failures: { modelId: ExperimentModelId; reason: string }[]
  plan: EvaluationPlan
}

/* ---------------------------------- 七法 ---------------------------------- */

function numberParam(params: ExperimentHyperparams, key: string, fallback: number): number {
  const value = params[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function finishForecast(forecast: number[], horizon: number): ForecastResult {
  if (forecast.length !== horizon) {
    return { ok: false, reason: `预测长度 ${forecast.length} 与计划的 ${horizon} 期不一致` }
  }
  if (forecast.some((value) => !Number.isFinite(value))) {
    return { ok: false, reason: '预测含非有限值' }
  }
  return { ok: true, forecast }
}

/** 训练段全部同比差的均值；样本不足 24 期（至少 12 个同比差）时返回 NaN */
export function estimateYoyIncrement(train: number[]): number {
  const n = train.length
  if (n < 24) return Number.NaN
  let sum = 0
  for (let t = 12; t < n; t++) sum += train[t]! - train[t - 12]!
  return sum / (n - 12)
}

/**
 * 七法统一入口：只接收训练段与预测长度，不接触真值。
 * Holt 的水平初值取第 1 期、趋势初值取第 2 期减第 1 期（与对比页 holtForecast 同口径）。
 */
export function forecastModel(
  modelId: ExperimentModelId,
  train: number[],
  horizon: number,
  hyperparams: ExperimentHyperparams = {},
): ForecastResult {
  if (!Number.isInteger(horizon) || horizon < 1) {
    return { ok: false, reason: '预测长度必须是正整数' }
  }
  if (train.length === 0) return { ok: false, reason: '训练段为空' }
  if (train.some((value) => !Number.isFinite(value))) {
    return { ok: false, reason: '训练段含非有限值' }
  }

  const n = train.length
  const last = train[n - 1]!

  if (modelId === 'naive') {
    return finishForecast(new Array<number>(horizon).fill(last), horizon)
  }

  if (modelId === 'mean') {
    const average = train.reduce((sum, value) => sum + value, 0) / n
    return finishForecast(new Array<number>(horizon).fill(average), horizon)
  }

  if (modelId === 'drift') {
    if (n < 2) return { ok: false, reason: '训练期不足 2 期，无法估计漂移斜率' }
    const slope = (last - train[0]!) / (n - 1)
    return finishForecast(
      Array.from({ length: horizon }, (_, index) => last + slope * (index + 1)),
      horizon,
    )
  }

  if (modelId === 'ols-trend') {
    if (n < 2) return { ok: false, reason: '训练期不足 2 期，无法拟合趋势' }
    const meanX = (n + 1) / 2
    const meanY = train.reduce((sum, value) => sum + value, 0) / n
    let numerator = 0
    let denominator = 0
    for (let t = 1; t <= n; t++) {
      numerator += (t - meanX) * (train[t - 1]! - meanY)
      denominator += (t - meanX) ** 2
    }
    if (denominator <= 1e-12) return { ok: false, reason: '训练期时间序号退化，无法拟合趋势' }
    const slope = numerator / denominator
    const intercept = meanY - slope * meanX
    return finishForecast(
      Array.from({ length: horizon }, (_, index) => intercept + slope * (n + index + 1)),
      horizon,
    )
  }

  if (modelId === 'holt') {
    if (n < 2) return { ok: false, reason: '训练期不足 2 期，无法初始化 Holt' }
    const alpha = numberParam(hyperparams, 'alpha', 0.35)
    const beta = numberParam(hyperparams, 'beta', 0.12)
    if (!(alpha > 0 && alpha < 1) || !(beta >= 0 && beta < 1)) {
      return { ok: false, reason: 'Holt 的 α、β 超出 (0,1) 范围' }
    }
    let level = train[0]!
    let trend = train[1]! - train[0]!
    for (let t = 1; t < n; t++) {
      const previousLevel = level
      const prediction = level + trend
      level = alpha * train[t]! + (1 - alpha) * prediction
      trend = beta * (level - previousLevel) + (1 - beta) * trend
    }
    return finishForecast(
      Array.from({ length: horizon }, (_, index) => level + (index + 1) * trend),
      horizon,
    )
  }

  if (modelId === 'last-year') {
    if (n < 12) return { ok: false, reason: '训练期不足 12 期，无法对齐去年同月' }
    if (horizon > 12) return { ok: false, reason: '去年同月对照最多外推 12 期' }
    return finishForecast(
      Array.from({ length: horizon }, (_, index) => train[n - 12 + index]!),
      horizon,
    )
  }

  if (modelId === 'yoy-increment') {
    if (n < 24) return { ok: false, reason: '训练期不足 24 期，无法估计平均同比增量' }
    const delta = estimateYoyIncrement(train)
    if (!Number.isFinite(delta)) return { ok: false, reason: '同比增量不是有限值' }
    return finishForecast(
      Array.from({ length: horizon }, (_, index) => train[n - 12 + index]! + delta),
      horizon,
    )
  }

  return { ok: false, reason: `未知模型 ${String(modelId)}` }
}

/* -------------------------------- 评测计划 -------------------------------- */

export function planKeyFor(spec: ExperimentSpec): string {
  const { data, protocol } = spec
  return `${data.id}|A=${data.amplitude}|mode=${protocol.mode}|train=${protocol.trainStart}-${protocol.trainEnd}|target=${protocol.targetStart}-${protocol.targetEnd}|seed=${data.seed}|metric=${protocol.metric}`
}

/** 先列出每个模型、每个目标月的评测键，再按计划填结果 */
export function buildEvaluationPlan(spec: ExperimentSpec): EvaluationPlan {
  const planKey = planKeyFor(spec)
  const entries: EvaluationPlanEntry[] = []
  for (const model of spec.models) {
    for (let target = spec.protocol.targetStart; target <= spec.protocol.targetEnd; target++) {
      const originMonth = spec.protocol.mode === 'annual' ? spec.protocol.trainEnd : target - 1
      const horizon = target - originMonth
      entries.push({
        key: `${planKey}|${model.id}|m${target}|origin=${originMonth}|h=${horizon}`,
        modelId: model.id,
        originMonth,
        targetMonth: target,
        trainSize: originMonth,
        horizon,
      })
    }
  }
  return { planKey, specId: spec.specId, mode: spec.protocol.mode, entries }
}

/* --------------------------------- 评分 --------------------------------- */

function makePoint(month: number, predicted: number, actual: number): ExperimentPoint {
  const signedError = actual - predicted
  return {
    month,
    predicted,
    actual,
    signedError,
    absoluteError: Math.abs(signedError),
    squaredError: signedError * signedError,
  }
}

function failedModelRun(model: ExperimentModelSpec, reason: string): ModelRun {
  return {
    modelId: model.id,
    name: model.name,
    hyperparams: model.hyperparams,
    status: 'failed',
    failureReason: reason,
    points: [],
    rmse: null,
    mae: null,
  }
}

function completeModelRun(model: ExperimentModelSpec, points: ExperimentPoint[]): ModelRun {
  const count = points.length
  const rmse = count
    ? Math.sqrt(points.reduce((sum, point) => sum + point.squaredError, 0) / count)
    : null
  const mae = count
    ? points.reduce((sum, point) => sum + point.absoluteError, 0) / count
    : null
  return {
    modelId: model.id,
    name: model.name,
    hyperparams: model.hyperparams,
    status: count ? 'ok' : 'failed',
    failureReason: count ? null : '没有任何可评分的预测点',
    points,
    rmse,
    mae,
  }
}

function scoredModelRun(
  model: ExperimentModelSpec,
  months: number[],
  actual: number[],
  forecast: number[],
): ModelRun {
  if (forecast.length !== months.length) {
    return failedModelRun(model, `预测 ${forecast.length} 期，计划 ${months.length} 期`)
  }
  if (actual.length !== months.length) {
    return failedModelRun(model, '评测真值长度与计划不一致')
  }
  if (forecast.some((value) => !Number.isFinite(value))) {
    return failedModelRun(model, '预测含非有限值')
  }
  return completeModelRun(
    model,
    months.map((month, index) => makePoint(month, forecast[index]!, actual[index]!)),
  )
}

function rankModels(models: ModelRun[]): LeaderboardEntry[] {
  const scored = models.filter(
    (model): model is ModelRun & { rmse: number; mae: number } =>
      model.status === 'ok' && model.rmse !== null && model.mae !== null,
  )
  const sorted = [...scored].sort((a, b) => a.rmse - b.rmse)
  return sorted.map((model) => ({
    modelId: model.modelId,
    name: model.name,
    rmse: model.rmse,
    mae: model.mae,
    rank: 1 + sorted.filter((other) => other.rmse < model.rmse - 1e-12).length,
  }))
}

/* --------------------------------- 运行 --------------------------------- */

function assertSeries(values: number[], required: number): void {
  if (values.length < required) {
    throw new RangeError(`销量序列至少需要 ${required} 期，实际只有 ${values.length} 期`)
  }
  if (values.some((value) => !Number.isFinite(value))) {
    throw new RangeError('销量序列含非有限值')
  }
}

function runAnnualModels(
  spec: ExperimentSpec,
  train: number[],
  months: number[],
  actual: number[],
): ModelRun[] {
  return spec.models.map((model) => {
    const result = forecastModel(model.id, train, months.length, model.hyperparams)
    if (!result.ok) return failedModelRun(model, result.reason)
    return scoredModelRun(model, months, actual, result.forecast)
  })
}

function runRollingModels(
  spec: ExperimentSpec,
  values: number[],
  months: number[],
): ModelRun[] {
  return spec.models.map((model) => {
    const points: ExperimentPoint[] = []
    for (const month of months) {
      const window = values.slice(0, month - 1)
      const result = forecastModel(model.id, window, 1, model.hyperparams)
      if (!result.ok) return failedModelRun(model, `第 ${month} 月：${result.reason}`)
      const predicted = result.forecast[0]
      if (predicted === undefined || !Number.isFinite(predicted)) {
        return failedModelRun(model, `第 ${month} 月：预测为空或非有限值`)
      }
      points.push(makePoint(month, predicted, values[month - 1]!))
    }
    return completeModelRun(model, points)
  })
}

/**
 * 运行一次冻结实验。annual 先冻结 12 期预测再评分；
 * rolling 每个目标月只用 1…t−1 月拟合，预测长度 1，最后统一算 RMSE。
 */
export function runExperiment(
  spec: ExperimentSpec = DEFAULT_EXPERIMENT_SPEC,
  series?: number[],
): ExperimentRun {
  const values = series ?? generateSalesSeries({ amplitude: spec.data.amplitude, seed: spec.data.seed }).values
  assertSeries(values, spec.protocol.targetEnd)

  const months = Array.from(
    { length: spec.protocol.targetEnd - spec.protocol.targetStart + 1 },
    (_, index) => spec.protocol.targetStart + index,
  )
  const actual = months.map((month) => values[month - 1]!)
  const train = values.slice(0, spec.protocol.trainEnd)
  const models =
    spec.protocol.mode === 'annual'
      ? runAnnualModels(spec, train, months, actual)
      : runRollingModels(spec, values, months)
  const leaderboard = rankModels(models)
  const failures = models
    .filter((model) => model.status === 'failed')
    .map((model) => ({ modelId: model.modelId, reason: model.failureReason ?? '未说明原因' }))

  return {
    runId: `run:${spec.specId}`,
    spec,
    planKey: planKeyFor(spec),
    dataId: spec.data.id,
    generatorVersion: spec.data.generatorVersion,
    mode: spec.protocol.mode,
    amplitude: spec.data.amplitude,
    seed: spec.data.seed,
    unit: spec.data.unit,
    train,
    months,
    actual,
    models,
    leaderboard,
    failures,
    plan: buildEvaluationPlan(spec),
  }
}

/* ------------------------------- 运行对照 ------------------------------- */

export interface ComparisonRow {
  modelId: ExperimentModelId
  name: string
  rmseA: number | null
  rmseB: number | null
  rankA: number | null
  rankB: number | null
  /** 第二个运行减第一个运行（例如：关闭季节 − 有季节） */
  delta: number | null
  status: 'ok' | 'failed'
  failureReason: string | null
}

export interface RunComparison {
  runA: string
  runB: string
  unit: string
  /** 两份记录能否按同一协议并排对照；唯一改动 A 时真值仍可不同 */
  comparable: boolean
  /** 评测真值是否逐项相同 */
  sameTruth: boolean
  differences: string[]
  rows: ComparisonRow[]
}

function rankMap(run: ExperimentRun): Map<ExperimentModelId, number> {
  return new Map(run.leaderboard.map((entry) => [entry.modelId, entry.rank]))
}

export function compareExperimentRuns(a: ExperimentRun, b: ExperimentRun): RunComparison {
  const blocking: string[] = []
  if (a.dataId !== b.dataId) blocking.push(`数据：${a.dataId} ≠ ${b.dataId}`)
  if (a.seed !== b.seed) blocking.push(`噪声种子：${a.seed} ≠ ${b.seed}`)
  if (a.mode !== b.mode) blocking.push(`协议：${a.mode} ≠ ${b.mode}`)
  if (
    a.months.length !== b.months.length ||
    a.months.some((month, index) => month !== b.months[index])
  ) {
    blocking.push('评测月份不同')
  }
  if (
    a.amplitude === b.amplitude &&
    (a.actual.length !== b.actual.length ||
      a.actual.some((value, index) => Math.abs(value - (b.actual[index] ?? Number.NaN)) > 1e-12))
  ) {
    blocking.push('同一生成参数下评测真值不同')
  }
  if (
    a.models.length !== b.models.length ||
    a.models.some((model, index) => model.modelId !== b.models[index]?.modelId)
  ) {
    blocking.push('模型集合或顺序不同')
  }
  if (a.unit !== b.unit) blocking.push(`单位：${a.unit} ≠ ${b.unit}`)
  const sameTruth =
    a.actual.length === b.actual.length &&
    a.actual.every((value, index) => Math.abs(value - (b.actual[index] ?? Number.NaN)) <= 1e-12)

  const changes: string[] = []
  if (a.amplitude !== b.amplitude) {
    changes.push(`生成参数 A：${a.amplitude} → ${b.amplitude}`)
    changes.push('两组真值随 A 不同，只能并排看各自 RMSE，不能合并成一个排行榜')
  }

  const rankA = rankMap(a)
  const rankB = rankMap(b)
  const modelsB = new Map(b.models.map((model) => [model.modelId, model]))
  const rows = a.models.map<ComparisonRow>((model) => {
    const other = modelsB.get(model.modelId) ?? null
    const reasons = [model.failureReason, other?.failureReason ?? null].filter(
      (reason): reason is string => reason !== null,
    )
    return {
      modelId: model.modelId,
      name: model.name,
      rmseA: model.rmse,
      rmseB: other?.rmse ?? null,
      rankA: rankA.get(model.modelId) ?? null,
      rankB: rankB.get(model.modelId) ?? null,
      delta:
        model.rmse !== null && other?.rmse != null
          ? other.rmse - model.rmse
          : null,
      status: model.status === 'ok' && other?.status === 'ok' ? 'ok' : 'failed',
      failureReason: reasons.length ? reasons.join('；') : null,
    }
  })

  return {
    runA: a.runId,
    runB: b.runId,
    unit: a.unit,
    comparable: blocking.length === 0,
    sameTruth,
    differences: [...blocking, ...changes],
    rows,
  }
}

export interface SeasonToggleExperiment {
  seasonal: ExperimentRun
  seasonOff: ExperimentRun
  comparison: RunComparison
}

/** 只改生成参数 A；同一噪声向量、同一训练/评测切分与模型，原 A=9.5 配置仍由 DEFAULT_EXPERIMENT_SPEC 保留 */
export function runSeasonToggleExperiment(
  options: { amplitude?: number } = {},
): SeasonToggleExperiment {
  const amplitude = options.amplitude ?? SALES_DEFAULT_AMPLITUDE
  const seasonalSpec =
    amplitude === SALES_DEFAULT_AMPLITUDE ? DEFAULT_EXPERIMENT_SPEC : createExperimentSpec({ amplitude })
  const seasonOffSpec =
    seasonalSpec === DEFAULT_EXPERIMENT_SPEC
      ? SEASON_OFF_SPEC
      : createExperimentSpec({
          amplitude: 0,
          seed: seasonalSpec.data.seed,
          variantOf: seasonalSpec.specId,
          changed: `data.amplitude: ${amplitude} → 0`,
        })
  const seasonal = runExperiment(seasonalSpec)
  const seasonOff = runExperiment(seasonOffSpec)
  return { seasonal, seasonOff, comparison: compareExperimentRuns(seasonal, seasonOff) }
}

/* ----------------------------- 30 个噪声种子 ----------------------------- */

const PAIRED_SEED_START = 20260304

/** 20260304–20260333，含首尾 */
export const PAIRED_SEEDS: readonly number[] = Object.freeze(
  Array.from({ length: 30 }, (_, index) => PAIRED_SEED_START + index),
)

export interface PairedSeedRun {
  seed: number
  seasonal: ExperimentRun
  seasonOff: ExperimentRun
  /** 该序列上 RMSE 最低的模型（并列时可能多于一个） */
  seasonalWinners: ExperimentModelId[]
  seasonOffWinners: ExperimentModelId[]
}

export interface PairedModelSummary {
  modelId: ExperimentModelId
  name: string
  /** 先对每条序列算 12 月 RMSE，再对种子取平均 */
  seasonalMeanRmse: number
  seasonOffMeanRmse: number
  seasonalWins: number
  seasonOffWins: number
}

export interface PairedNoiseExperiment {
  seeds: readonly number[]
  perSeed: PairedSeedRun[]
  models: PairedModelSummary[]
  method: string
}

function winnerIds(run: ExperimentRun): ExperimentModelId[] {
  const best = run.leaderboard[0]
  if (!best) return []
  return run.leaderboard
    .filter((entry) => entry.rmse <= best.rmse + 1e-9)
    .map((entry) => entry.modelId)
}

export function runPairedNoiseExperiment(
  options: { seeds?: readonly number[] } = {},
): PairedNoiseExperiment {
  const seeds = options.seeds ?? PAIRED_SEEDS
  const perSeed = seeds.map((seed) => {
    const seasonalSpec = createExperimentSpec({ seed })
    const seasonOffSpec = createExperimentSpec({
      amplitude: 0,
      seed,
      variantOf: seasonalSpec.specId,
      changed: 'data.amplitude: 9.5 → 0',
    })
    const seasonal = runExperiment(seasonalSpec)
    const seasonOff = runExperiment(seasonOffSpec)
    return {
      seed,
      seasonal,
      seasonOff,
      seasonalWinners: winnerIds(seasonal),
      seasonOffWinners: winnerIds(seasonOff),
    }
  })

  const models = EXPERIMENT_MODELS.map((model) => {
    const seasonalRmse = perSeed.map(
      (entry) => entry.seasonal.models.find((run) => run.modelId === model.id)?.rmse ?? Number.NaN,
    )
    const seasonOffRmse = perSeed.map(
      (entry) => entry.seasonOff.models.find((run) => run.modelId === model.id)?.rmse ?? Number.NaN,
    )
    return {
      modelId: model.id,
      name: model.name,
      seasonalMeanRmse: meanOfFoldMetrics(seasonalRmse),
      seasonOffMeanRmse: meanOfFoldMetrics(seasonOffRmse),
      seasonalWins: perSeed.filter((entry) => entry.seasonalWinners.includes(model.id)).length,
      seasonOffWins: perSeed.filter((entry) => entry.seasonOffWinners.includes(model.id)).length,
    }
  })

  const testSize = DEFAULT_EXPERIMENT_SPEC.data.testSize
  return {
    seeds,
    perSeed,
    models,
    method: `每条序列独立算 ${testSize} 期 RMSE，再对 ${seeds.length} 个 RMSE 取平均；不池化 ${seeds.length * testSize} 个误差。`,
  }
}

/* --------------------------- 年初订货 / 每月补货 --------------------------- */

export interface ReplenishmentRow {
  modelId: ExperimentModelId
  name: string
  annualRmse: number | null
  rollingRmse: number | null
  /** 每月补货减年初订货 */
  rmseChange: number | null
  annualRank: number | null
  rollingRank: number | null
  rankChanged: boolean
}

export interface ReplenishmentComparison {
  annual: ExperimentRun
  rolling: ExperimentRun
  rows: ReplenishmentRow[]
  method: string
}

/** 同一销量 A、同一组第 49–60 月真值；只改变可用信息与决策时点 */
export function runReplenishmentExperiment(
  options: { amplitude?: number; seed?: number } = {},
): ReplenishmentComparison {
  const annualSpec =
    options.amplitude === undefined && options.seed === undefined
      ? DEFAULT_EXPERIMENT_SPEC
      : createExperimentSpec(options)
  const rollingSpec = createExperimentSpec({
    mode: 'rolling',
    ...(options.amplitude === undefined ? {} : { amplitude: options.amplitude }),
    ...(options.seed === undefined ? {} : { seed: options.seed }),
  })
  const series = generateSalesSeries({
    amplitude: annualSpec.data.amplitude,
    seed: annualSpec.data.seed,
  }).values
  const annual = runExperiment(annualSpec, series)
  const rolling = runExperiment(rollingSpec, series)

  const rollingById = new Map(rolling.models.map((model) => [model.modelId, model]))
  const rollingRank = rankMap(rolling)
  const annualRank = rankMap(annual)
  const rows = annual.models.map<ReplenishmentRow>((model) => {
    const other = rollingById.get(model.modelId) ?? null
    const annualValue = model.rmse
    const rollingValue = other?.rmse ?? null
    const annualPlace = annualRank.get(model.modelId) ?? null
    const rollingPlace = rollingRank.get(model.modelId) ?? null
    return {
      modelId: model.modelId,
      name: model.name,
      annualRmse: annualValue,
      rollingRmse: rollingValue,
      rmseChange:
        annualValue !== null && rollingValue !== null ? rollingValue - annualValue : null,
      annualRank: annualPlace,
      rollingRank: rollingPlace,
      rankChanged:
        annualPlace !== null && rollingPlace !== null && annualPlace !== rollingPlace,
    }
  })

  return {
    annual,
    rolling,
    rows,
    method: '同一销量 A 与同一真值；每月补货对每个目标月 t 只用第 1…t−1 月数据外推 1 期，冻结全部单步预测后统一算 RMSE。',
  }
}
