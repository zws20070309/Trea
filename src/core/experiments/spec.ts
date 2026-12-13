import {
  SALES_DATA_ID,
  SALES_DATA_SEED,
  SALES_DEFAULT_AMPLITUDE,
  SALES_GENERATOR,
  SALES_GENERATOR_VERSION,
  SALES_MONTHS,
  SALES_SERIES_FORMULA,
} from '@/data/benchmarks'

/** 实验配置版本：模型、协议或阈值变化时必须升版，旧记录按旧版本读取 */
export const EXPERIMENT_SPEC_VERSION = 'sales-experiment/1'

export type ExperimentModelId =
  | 'drift'
  | 'ols-trend'
  | 'holt'
  | 'naive'
  | 'mean'
  | 'last-year'
  | 'yoy-increment'

/** annual = 第 48 月末一次订货；rolling = 每月补货，逐目标月只用此前数据 */
export type ExperimentMode = 'annual' | 'rolling'

export type ExperimentHyperparams = Readonly<Record<string, number | string>>

export interface ExperimentModelSpec {
  id: ExperimentModelId
  name: string
  /** 写入方法段与运行记录的超参数；不含任何由训练段估出的量 */
  hyperparams: ExperimentHyperparams
  note: string
}

export interface ExperimentDataSpec {
  id: string
  generator: string
  generatorVersion: string
  source: string
  formula: string
  seed: number
  unit: string
  /** 完整序列期数 */
  length: number
  /** 训练 48 期 */
  trainSize: number
  /** 评测 12 期 */
  testSize: number
  /** 季节振幅 A；关闭季节时只改这一个生成参数 */
  amplitude: number
}

export interface ExperimentProtocol {
  mode: ExperimentMode
  trainStart: number
  trainEnd: number
  targetStart: number
  targetEnd: number
  /** annual 一次外推 12 期；rolling 每个目标月只外推 1 期 */
  horizon: number
  metric: 'RMSE'
  unit: string
  /** 预测先冻结、真值后进入评分 */
  scoring: string
  /** 如何从同一份冻结预测里选出参照 */
  selection: string
}

export interface ExperimentThresholds {
  /** 事前声明的可观察差距（件）：只用于展示判断，不是显著性阈值 */
  visibleGap: number
  /** 展示保留位数 */
  digits: number
  note: string
}

export interface ExperimentSpec {
  specId: string
  version: string
  data: ExperimentDataSpec
  models: readonly ExperimentModelSpec[]
  protocol: ExperimentProtocol
  thresholds: ExperimentThresholds
  /** 子实验指向父实验；用于“关闭季节”只改一个参数且可恢复原配置 */
  variantOf?: string
  /** 与父实验相比唯一的改动，写入证据记录 */
  changed?: string
}

const MODEL_SPECS: ExperimentModelSpec[] = [
  {
    id: 'drift',
    name: 'Drift 漂移',
    hyperparams: { slope: '首末值连线' },
    note: '只用首末值估斜率，沿最后一点继续外推',
  },
  {
    id: 'ols-trend',
    name: 'OLS 趋势',
    hyperparams: { degree: 1 },
    note: '对全部训练点拟合一条直线再外推',
  },
  {
    id: 'holt',
    name: 'Holt 趋势',
    hyperparams: { alpha: 0.35, beta: 0.12 },
    note: '水平与趋势分别指数平滑；水平初值取第 1 期，趋势初值取第 2 期减第 1 期',
  },
  {
    id: 'naive',
    name: 'Naive 末值',
    hyperparams: {},
    note: '下一期等于训练段最后一期，最低门槛对照',
  },
  {
    id: 'mean',
    name: 'Mean 均值',
    hyperparams: {},
    note: '下一期等于训练段均值，说明全历史均值在上升趋势中的局限',
  },
  {
    id: 'last-year',
    name: '去年同月',
    hyperparams: { lag: 12 },
    note: '直接沿用训练段最后 12 期，只补周期不补增长',
  },
  {
    id: 'yoy-increment',
    name: '去年同月 + 平均同比增量',
    hyperparams: { lag: 12 },
    note: 'Δ 取训练段全部 36 个同比差的均值，再把 Δ 加回去年同月',
  },
]

export const EXPERIMENT_MODELS: readonly ExperimentModelSpec[] = deepFreeze(
  MODEL_SPECS.map((model) => ({ ...model, hyperparams: { ...model.hyperparams } })),
)

const DATA_SOURCE = '内置合成序列（固定种子）；结构参考公开零售月度销量数据'

export interface CreateExperimentSpecOptions {
  /** 季节振幅 A，默认 9.5 */
  amplitude?: number
  /** 噪声种子，默认 20260303 */
  seed?: number
  /** 默认 annual：第 48 月末一次订货 */
  mode?: ExperimentMode
  variantOf?: string
  changed?: string
}

/** 生成一份冻结配置；默认就是首页主实验的 A=9.5 配置 */
export function createExperimentSpec(options: CreateExperimentSpecOptions = {}): ExperimentSpec {
  const amplitude = options.amplitude ?? SALES_DEFAULT_AMPLITUDE
  const seed = options.seed ?? SALES_DATA_SEED
  const mode = options.mode ?? 'annual'
  const trainSize = 48
  const testSize = 12
  const targetStart = trainSize + 1
  const targetEnd = trainSize + testSize

  const spec: ExperimentSpec = {
    specId: `${SALES_DATA_ID}|A=${amplitude}|${mode}|seed=${seed}|${EXPERIMENT_SPEC_VERSION}`,
    version: EXPERIMENT_SPEC_VERSION,
    data: {
      id: SALES_DATA_ID,
      generator: SALES_GENERATOR,
      generatorVersion: SALES_GENERATOR_VERSION,
      source: DATA_SOURCE,
      formula: SALES_SERIES_FORMULA,
      seed,
      unit: '件',
      length: SALES_MONTHS,
      trainSize,
      testSize,
      amplitude,
    },
    models: EXPERIMENT_MODELS,
    protocol: {
      mode,
      trainStart: 1,
      trainEnd: trainSize,
      targetStart,
      targetEnd,
      horizon: mode === 'annual' ? testSize : 1,
      metric: 'RMSE',
      unit: '件',
      scoring:
        mode === 'annual'
          ? '固定用第 1–48 月拟合并冻结第 49–60 月预测，之后才读真值评分'
          : '每个目标月 t 只用第 1…t−1 月数据外推 1 期，冻结全部单步预测后统一算 RMSE',
      selection: '取 RMSE 最小者为本次参照；并列时名次相同，不宣称显著',
    },
    thresholds: {
      visibleGap: 1,
      digits: 3,
      note: '展示阈值（不是显著性阈值）：两法 RMSE 差小于 1.0 件时只写“本次未观察到可见差距”，不声称等价，也不做显著性推断。',
    },
    ...(options.variantOf === undefined ? {} : { variantOf: options.variantOf }),
    ...(options.changed === undefined ? {} : { changed: options.changed }),
  }
  return deepFreeze(spec)
}

/** 主实验：A=9.5、种子 20260303、第 48 月末一次订货 */
export const DEFAULT_EXPERIMENT_SPEC: ExperimentSpec = createExperimentSpec()

/** 关闭季节：只把 A 改为 0，同一噪声向量、同一训练/评测切分与模型 */
export const SEASON_OFF_SPEC: ExperimentSpec = createExperimentSpec({
  amplitude: 0,
  variantOf: DEFAULT_EXPERIMENT_SPEC.specId,
  changed: 'data.amplitude: 9.5 → 0',
})

/** 每月补货：与主实验同一销量 A、同一真值，只是每个目标月重新拟合并外推 1 期 */
export const ROLLING_EXPERIMENT_SPEC: ExperimentSpec = createExperimentSpec({ mode: 'rolling' })

/** 每月补货 + 关闭季节 */
export const ROLLING_SEASON_OFF_SPEC: ExperimentSpec = createExperimentSpec({
  amplitude: 0,
  mode: 'rolling',
  variantOf: ROLLING_EXPERIMENT_SPEC.specId,
  changed: 'data.amplitude: 9.5 → 0',
})

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    Object.freeze(value)
    for (const nested of Object.values(value as Record<string, unknown>)) deepFreeze(nested)
  }
  return value
}
