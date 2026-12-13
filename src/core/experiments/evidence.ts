import { compareExperimentRuns, estimateYoyIncrement } from './runner'
import type { ExperimentRun } from './runner'
import type { ExperimentModelId } from './spec'

/** 首页与记录页共用的问题句，避免两处措辞漂移 */
export const SALES_EXPERIMENT_QUESTION =
  '同一份销量，只接趋势的三条线都错过了旺季；补上去年同月与平均同比增量后，第 49–60 月谁更接近实际？'

export interface StudentNotes {
  /** 揭晓前的原判断 */
  priorJudgment: string
  /** 哪个现象让判断改变 */
  changeBasis: string
  /** 仍待确认、换什么条件要重测 */
  openQuestions: string
}

export const EMPTY_STUDENT_NOTES: StudentNotes = Object.freeze({
  priorJudgment: '',
  changeBasis: '',
  openQuestions: '',
})

export interface EvidenceKeyNumber {
  label: string
  value: number
  display: string
  unit: string
  note?: string
}

export interface EvidenceRow {
  modelId: ExperimentModelId
  name: string
  seasonalRmse: number | null
  seasonOffRmse: number | null
  /** 关闭季节 − 有季节 */
  delta: number | null
  seasonalRank: number | null
  seasonOffRank: number | null
  /** 展示行：保留原始数值在左侧字段，最后一步才格式化 */
  cells: string[]
}

export interface EvidenceTable {
  columns: string[]
  rows: EvidenceRow[]
  unit: string
}

export interface EvidenceFigureSeries {
  modelId: ExperimentModelId
  name: string
  variant: 'seasonal' | 'season-off'
  points: number[]
}

export interface EvidenceFigure {
  xLabel: string
  yLabel: string
  unit: string
  months: number[]
  actual: number[]
  series: EvidenceFigureSeries[]
}

export interface EvidenceMonthRow {
  modelId: ExperimentModelId
  name: string
  predicted: number
  signedError: number
}

export interface EvidenceMonthCheck {
  month: number
  actual: number
  rows: EvidenceMonthRow[]
}

export interface ExperimentEvidence {
  evidenceId: string
  question: string
  version: {
    spec: string
    generator: string
    evidence: string
  }
  dataId: string
  runId: string
  controlRunId: string
  /** 与父实验相比唯一的改动 */
  change: string | null
  unit: string
  protocolSummary: string
  comparable: boolean
  /** 关闭季节会改变真值；为 false 时只能并排看两列 RMSE，不能合并排名 */
  sameTruth: boolean
  differences: string[]
  table: EvidenceTable
  figure: EvidenceFigure
  keyNumbers: EvidenceKeyNumber[]
  monthChecks: EvidenceMonthCheck[]
  /** 本次只给描述性证据，不做显著性推断 */
  evidenceStrength: 'descriptive'
  significance: 'not-tested'
  limitations: string[]
  studentFields: StudentNotes
}

export interface BuildEvidenceOptions {
  seasonal: ExperimentRun
  seasonOff: ExperimentRun
  studentFields?: Partial<StudentNotes>
}

function format(value: number, digits: number): string {
  return Number.isFinite(value) ? value.toFixed(digits) : '—'
}

function formatSigned(value: number, digits: number): string {
  const text = value.toFixed(digits)
  return value > 0 ? `+${text}` : text
}

function bestOf(run: ExperimentRun): { name: string; rmse: number; rank: number } | null {
  const best = run.leaderboard[0]
  if (!best) return null
  return { name: best.name, rmse: best.rmse, rank: best.rank }
}

function monthCheck(run: ExperimentRun, month: number): EvidenceMonthCheck | null {
  const index = run.months.indexOf(month)
  const actual = index >= 0 ? run.actual[index] : undefined
  if (index < 0 || actual === undefined) return null
  const rows: EvidenceMonthRow[] = []
  for (const model of run.models) {
    const point = model.points[index]
    if (model.status !== 'ok' || point === undefined) continue
    rows.push({
      modelId: model.modelId,
      name: model.name,
      predicted: point.predicted,
      signedError: point.signedError,
    })
  }
  return { month, actual, rows }
}

/**
 * 把一次“有季节 / 关闭季节”对照整理成可复用的证据记录。
 * 只陈述本次算出的数值与适用范围，不生成显著性结论。
 */
export function buildEvidence(options: BuildEvidenceOptions): ExperimentEvidence {
  const { seasonal, seasonOff } = options
  const comparison = compareExperimentRuns(seasonal, seasonOff)
  const unit = seasonal.unit
  const bestSeasonal = bestOf(seasonal)
  const bestOff = bestOf(seasonOff)
  const yoySeasonal = seasonal.models.find((model) => model.modelId === 'yoy-increment')
  const yoySeasonOff = seasonOff.models.find((model) => model.modelId === 'yoy-increment')
  const delta = estimateYoyIncrement(seasonal.train)

  const keyNumbers: EvidenceKeyNumber[] = []
  if (bestSeasonal) {
    keyNumbers.push({
      label: 'A=9.5 · 最低 RMSE',
      value: bestSeasonal.rmse,
      display: `${format(bestSeasonal.rmse, 3)} ${unit}`,
      unit,
      note: `${bestSeasonal.name}，名次 ${bestSeasonal.rank}`,
    })
  }
  if (bestOff) {
    keyNumbers.push({
      label: '关闭季节 · 最低 RMSE',
      value: bestOff.rmse,
      display: `${format(bestOff.rmse, 3)} ${unit}`,
      unit,
      note: `${bestOff.name}，名次 ${bestOff.rank}`,
    })
  }
  if (yoySeasonal?.rmse != null) {
    keyNumbers.push({
      label: '新对照二 · A=9.5 RMSE',
      value: yoySeasonal.rmse,
      display: `${format(yoySeasonal.rmse, 3)} ${unit}`,
      unit,
    })
    const rank = seasonal.leaderboard.find((entry) => entry.modelId === 'yoy-increment')?.rank
    if (rank !== undefined) {
      keyNumbers.push({
        label: '新对照二 · A=9.5 名次',
        value: rank,
        display: `第 ${rank} 名`,
        unit: '名',
      })
    }
  }
  if (yoySeasonOff?.rmse != null) {
    keyNumbers.push({
      label: '新对照二 · 关闭季节 RMSE',
      value: yoySeasonOff.rmse,
      display: `${format(yoySeasonOff.rmse, 3)} ${unit}`,
      unit,
    })
  }
  if (Number.isFinite(delta)) {
    keyNumbers.push({
      label: '训练期平均同比增量 Δ',
      value: delta,
      display: `${format(delta, 6)} ${unit}`,
      unit,
      note: `第 13–48 月共 36 个同比差的均值`,
    })
  }

  const table: EvidenceTable = {
    columns: [
      '方法',
      `A=9.5 RMSE（${unit}）`,
      `关闭季节 RMSE（${unit}）`,
      '差值（关−开）',
      'A=9.5 名次',
      '关闭季节名次',
    ],
    rows: comparison.rows.map((row) => ({
      modelId: row.modelId,
      name: row.name,
      seasonalRmse: row.rmseA,
      seasonOffRmse: row.rmseB,
      delta: row.delta,
      seasonalRank: row.rankA,
      seasonOffRank: row.rankB,
      cells: [
        row.name,
        row.rmseA === null ? '失败' : format(row.rmseA, 3),
        row.rmseB === null ? '失败' : format(row.rmseB, 3),
        row.delta === null ? '—' : formatSigned(row.delta, 3),
        row.rankA === null ? '—' : String(row.rankA),
        row.rankB === null ? '—' : String(row.rankB),
      ],
    })),
    unit,
  }

  const figure: EvidenceFigure = {
    xLabel: `第 ${seasonal.months[0] ?? '—'}–${seasonal.months[seasonal.months.length - 1] ?? '—'} 月`,
    yLabel: `销量（${unit}）`,
    unit,
    months: [...seasonal.months],
    actual: [...seasonal.actual],
    series: [
      ...seasonal.models
        .filter((model) => model.status === 'ok')
        .map<EvidenceFigureSeries>((model) => ({
          modelId: model.modelId,
          name: model.name,
          variant: 'seasonal',
          points: model.points.map((point) => point.predicted),
        })),
      ...seasonOff.models
        .filter((model) => model.status === 'ok')
        .map<EvidenceFigureSeries>((model) => ({
          modelId: model.modelId,
          name: model.name,
          variant: 'season-off',
          points: model.points.map((point) => point.predicted),
        })),
    ],
  }

  const amplitudeNote =
    seasonal.amplitude === seasonOff.amplitude
      ? '两组生成参数相同，不能称为季节性对照。'
      : `关闭季节只把 A 从 ${seasonal.amplitude} 改为 ${seasonOff.amplitude}，噪声向量、训练/评测切分、模型与超参不变；两份数据不同，不能拼成一个排行榜。`

  const monthChecks = [52, 57]
    .map((month) => monthCheck(seasonal, month))
    .filter((check): check is EvidenceMonthCheck => check !== null)

  return {
    evidenceId: `evidence:${seasonal.runId}|vs:${seasonOff.runId}`,
    question: SALES_EXPERIMENT_QUESTION,
    version: {
      spec: seasonal.spec.version,
      generator: `${seasonal.generatorVersion} / ${seasonOff.generatorVersion}`,
      evidence: 'sales-evidence/1',
    },
    dataId: seasonal.dataId,
    runId: seasonal.runId,
    controlRunId: seasonOff.runId,
    change: seasonOff.spec.changed ?? null,
    unit,
    protocolSummary: `${
      seasonal.mode === 'annual' ? '第 48 月末一次订货' : '每月补货'
    }：${seasonal.spec.protocol.scoring}；指标 ${seasonal.spec.protocol.metric}（${unit}）。`,
    comparable: comparison.comparable,
    sameTruth: comparison.sameTruth,
    differences: comparison.differences,
    table,
    figure,
    keyNumbers,
    monthChecks,
    evidenceStrength: 'descriptive',
    significance: 'not-tested',
    limitations: [
      '数据是固定种子生成的合成销量（教学用），不能代表真实门店，也不能据此承诺库存收益。',
      '“去年同月 + 平均同比增量”依赖本题已知的 12 期周期，属于事后设计优势；换新样本或周期未知时需复核，不能把本次测试段精度当作外部验证。',
      'RMSE 以件为单位，只衡量预测偏差，不等价于缺货/积压成本；若引入库存成本需另建代价函数。',
      '本次只做描述性比较，未做显著性检验，不写“显著优于”或“统计等价”。',
      '主实验只用一个噪声种子；30 个种子的配对实验只检验该生成机制内的重复性。',
      amplitudeNote,
    ],
    studentFields: { ...EMPTY_STUDENT_NOTES, ...(options.studentFields ?? {}) },
  }
}
