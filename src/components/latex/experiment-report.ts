/**
 * 第 04 章的结果表与实验记录页数据。
 *
 * 优先读 run store 里最近一次完成的运行；本机没有记录时，才用固定种子的内置示例，
 * 并在标题、来源与警告里明确标“示例”，不冒充任何人的数据。
 */
import { buildEvidence, type ExperimentEvidence } from '@/core/experiments/evidence'
import { runSeasonToggleExperiment } from '@/core/experiments/runner'
import type { RunResult } from '@/core/validation/run'
import type { RunRecord } from '@/stores/run'
import type { ReportColumn, ReportRow, ReportTableData } from './report-table'

export interface EvidenceFigureSeriesData {
  name: string
  points: (number | null)[]
}

export interface EvidenceFigureData {
  xLabel: string
  yLabel: string
  unit: string
  labels: number[]
  actual: number[]
  series: EvidenceFigureSeriesData[]
}

export interface EvidenceKeyValue {
  label: string
  value: string
  note?: string
}

export interface EvidenceMonthCheckData {
  month: number
  actual: number
  rows: { name: string; predicted: number; signedError: number }[]
}

export interface EvidenceSheetData {
  question: string
  version: string
  date: string
  runId: string
  controlRunId: string
  sourceLabel: string
  protocol: string
  unit: string
  figure: EvidenceFigureData
  keyNumbers: EvidenceKeyValue[]
  monthChecks: EvidenceMonthCheckData[]
  limitations: string[]
  notes: { priorJudgment: string; changeBasis: string; openQuestions: string }
  warning?: string
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function formatStamp(iso: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`
}

function finiteOrNull(value: number | null | undefined): number | null {
  return value !== null && value !== undefined && Number.isFinite(value) ? value : null
}

function metricLabel(result: RunResult): string {
  return result.mainMetric.toUpperCase()
}

function modeLabel(record: RunRecord): string {
  return record.config.mode === 'forecast'
    ? '滚动原点一步预测（训练集 70%，逐点向前推进）'
    : `重复 K 折交叉验证（${record.config.repetitions} 次重复 × ${record.config.folds} 折）`
}

function unitLabelOf(record: RunRecord): string {
  const target = record.config.cleaning.target
  return target ? `${target} 的原单位` : '目标列原单位'
}

/* ------------------------------- 结果表 ------------------------------- */

export function buildRunReport(record: RunRecord, result: RunResult, stale: boolean): ReportTableData {
  const unit = unitLabelOf(record)
  const columns: ReportColumn[] = [
    { key: 'rmse', label: 'RMSE', unit, align: 'r', decimals: 3 },
    { key: 'mae', label: 'MAE', unit, align: 'r', decimals: 3 },
    { key: 'r2', label: 'R²', align: 'r', decimals: 3 },
    { key: 'loss', label: `主指标 ${metricLabel(result)}`, unit, align: 'r', decimals: 3 },
    { key: 'folds', label: '完成折 / 计划折', align: 'r' },
  ]

  const rows: ReportRow[] = result.models.map((model) => ({
    key: `${model.familyId}:${model.candidateId}`,
    label: `${model.familyLabel} · ${model.candidateLabel}`,
    values: {
      rmse: finiteOrNull(model.summary.rmse),
      mae: finiteOrNull(model.summary.mae),
      r2: result.targetConstant ? '不适用' : finiteOrNull(model.summary.r2),
      loss: finiteOrNull(model.loss),
      folds: `${model.completedFolds ?? model.folds.length} / ${model.plannedFolds ?? result.folds}`,
    },
  }))

  return {
    title: stale ? '上次运行结果表 · 只读' : '本次运行结果表',
    caption: `模型对比结果（主指标 ${metricLabel(result)}，折均值）`,
    runId: record.runId,
    source: 'run',
    stale,
    sourceLabel: `${stale ? '上次运行 · 只读' : '本次运行'} · ${record.source.datasetName} · ${formatStamp(
      record.finishedAt,
    )}`,
    version: `${record.config.software} · 种子 ${record.config.seed}`,
    protocol: `${modeLabel(record)}；${record.source.n} 行进入计算。`,
    unit,
    stubLabel: '模型',
    columns,
    rows,
    footnotes: [
      `主指标为 ${metricLabel(result)}，取各折均值的均值（mean of fold metrics），不池化样本；目标列为常量时 R² 不适用。`,
      '最优模型由同一批折选出，存在轻微选择偏差；覆盖不足的模型只给描述性结果，不据此宣称胜负或显著。',
      `运行 ID：${record.runId}；完成时间：${formatStamp(record.finishedAt)}；软件：${record.config.software}。`,
      `数据：${record.source.datasetName}（${record.source.n} 行进入计算）；单位：${unit}，未做标准化。`,
    ],
    warning: stale
      ? '这份记录与当前数据或设置不一致，只读展示；重新运行后，第 04 章才会换成新的结果表。'
      : undefined,
  }
}

let exampleEvidence: ExperimentEvidence | null = null
const exampleBuiltAt = new Date().toISOString()

export function loadExampleEvidence(): ExperimentEvidence {
  if (!exampleEvidence) {
    const { seasonal, seasonOff } = runSeasonToggleExperiment()
    exampleEvidence = buildEvidence({ seasonal, seasonOff })
  }
  return exampleEvidence
}

export function buildExampleReport(evidence: ExperimentEvidence = loadExampleEvidence()): ReportTableData {
  const columns: ReportColumn[] = [
    { key: 'seasonal', label: 'A=9.5 RMSE', unit: evidence.unit, align: 'r', decimals: 3 },
    { key: 'seasonOff', label: '关闭季节 RMSE', unit: evidence.unit, align: 'r', decimals: 3 },
    { key: 'delta', label: '差值（关−开）', unit: evidence.unit, align: 'r', decimals: 3, signed: true },
    { key: 'rankA', label: 'A=9.5 名次', align: 'r', decimals: 0 },
    { key: 'rankB', label: '关闭季节名次', align: 'r', decimals: 0 },
  ]

  const rows: ReportRow[] = evidence.table.rows.map((row) => ({
    key: row.modelId,
    label: row.name,
    values: {
      seasonal: finiteOrNull(row.seasonalRmse),
      seasonOff: finiteOrNull(row.seasonOffRmse),
      delta: finiteOrNull(row.delta),
      rankA: finiteOrNull(row.seasonalRank),
      rankB: finiteOrNull(row.seasonOffRank),
    },
  }))

  return {
    title: '内置主实验结果表',
    caption: `销量预测误差：A=9.5 与关闭季节（第 49–60 月，RMSE，单位：${evidence.unit}）`,
    runId: evidence.runId,
    controlRunId: evidence.controlRunId,
    source: 'example',
    sourceLabel: '内置主实验 · 与首页同源，固定种子',
    version: `${evidence.version.spec} · ${evidence.version.evidence}`,
    protocol: evidence.protocolSummary,
    unit: evidence.unit,
    stubLabel: '方法',
    columns,
    rows,
    footnotes: [
      `数据：内置合成销量（固定种子 20260303，与首页主实验同一组），训练第 1–48 月，评测第 49–60 月；单位：${evidence.unit}。`,
      '关闭季节只把生成参数 A 从 9.5 改为 0，噪声向量、训练/评测切分与模型不变；两组真值不同，不能合并成一个排行榜。',
      '差值 = 关闭季节 RMSE − A=9.5 RMSE；负数表示关闭季节后误差更小。',
      `运行 ID：${evidence.runId}；对照：${evidence.controlRunId}；只做描述性比较，未做显著性检验。`,
    ],
    warning:
      '当前没有本机运行记录：这张表来自首页主实验的固定种子数据，不是你的 CSV 运行。做完一次运行后会自动替换成本次结果。',
  }
}

/* ----------------------------- 实验记录页 ----------------------------- */

function runFigure(record: RunRecord, result: RunResult): EvidenceFigureData {
  const points = result.samplePredictions.slice(0, 24)
  const ranked = [...result.models].sort((a, b) => a.loss - b.loss).slice(0, 3)
  return {
    xLabel: '样本序号（前 24 个有预测的样本）',
    yLabel: '预测值 / 实际值',
    unit: unitLabelOf(record),
    labels: points.map((point) => point.index + 1),
    actual: points.map((point) => point.yTrue),
    series: ranked.map((model) => ({
      name: model.familyLabel,
      points: points.map((point) => point.predictions[model.familyId] ?? null),
    })),
  }
}

function runKeyNumbers(record: RunRecord, result: RunResult): EvidenceKeyValue[] {
  const unit = unitLabelOf(record)
  const ranked = [...result.models].sort((a, b) => a.loss - b.loss)
  const best = ranked[0]
  const second = ranked[1]
  const values: EvidenceKeyValue[] = []
  values.push({
    label: `最低 ${metricLabel(result)}`,
    value: best && Number.isFinite(best.loss) ? `${best.loss.toFixed(3)} ${unit}` : '—',
    note: best ? `${best.familyLabel} · ${best.candidateLabel}` : '没有可用模型',
  })
  values.push({
    label: `${metricLabel(result)} 次优`,
    value:
      second && Number.isFinite(second.loss) ? `${second.loss.toFixed(3)} ${unit}` : '—',
    note:
      second && best && Number.isFinite(second.loss) && Number.isFinite(best.loss)
        ? `与最低相差 ${Math.abs(second.loss - best.loss).toFixed(3)}；不据此判显著`
        : '只有一条可用候选',
  })
  values.push({
    label: '完成折 / 计划折',
    value: best ? `${best.completedFolds ?? best.folds.length} / ${best.plannedFolds ?? result.folds}` : '—',
    note: '覆盖不足只给描述性结果',
  })
  values.push({
    label: 'R²',
    value: result.targetConstant
      ? '不适用'
      : best && Number.isFinite(best.summary.r2)
        ? best.summary.r2.toFixed(3)
        : '—',
    note: result.targetConstant ? '目标列为常量' : '折均值口径',
  })
  return values
}

export function buildRunEvidenceSheet(
  record: RunRecord,
  result: RunResult,
  stale: boolean,
): EvidenceSheetData {
  return {
    question: `同一份数据上，${result.models.length} 个模型的折均误差相差多少？换一组参数后，这个排序还站得住吗？`,
    version: `${record.config.software} · 主指标 ${metricLabel(result)}`,
    date: formatStamp(record.finishedAt),
    runId: record.runId,
    controlRunId: '',
    sourceLabel: `${stale ? '上次运行 · 只读' : '本次运行'} · ${record.source.datasetName}`,
    protocol: `${modeLabel(record)}；${record.source.n} 行进入计算；单位 ${unitLabelOf(record)}。`,
    unit: unitLabelOf(record),
    figure: runFigure(record, result),
    keyNumbers: runKeyNumbers(record, result),
    monthChecks: [],
    limitations: [
      '最优模型由同一批折选出，优势存在轻微乐观偏差，不能当作外部验证。',
      '覆盖不足的模型不参与胜负判断；本次只给描述性比较，未做显著性宣称。',
      `数据来自 ${record.source.datasetName}，指标单位沿用 ${unitLabelOf(record)}，未做标准化。`,
    ],
    notes: { priorJudgment: '', changeBasis: '', openQuestions: '' },
    warning: stale ? '记录与当前数据或设置不一致，仅供参考；请重新运行后再写结论。' : undefined,
  }
}

export function buildExampleEvidenceSheet(
  evidence: ExperimentEvidence = loadExampleEvidence(),
): EvidenceSheetData {
  const rankedRows = [...evidence.table.rows].sort(
    (a, b) => (a.seasonalRmse ?? Number.POSITIVE_INFINITY) - (b.seasonalRmse ?? Number.POSITIVE_INFINITY),
  )
  const top = rankedRows.slice(0, 3)
  const series: EvidenceFigureSeriesData[] = top.map((row) => {
    const matched = evidence.figure.series.find(
      (item) => item.modelId === row.modelId && item.variant === 'seasonal',
    )
    return {
      name: row.name,
      points: matched ? matched.points.map((value) => (Number.isFinite(value) ? value : null)) : [],
    }
  })

  return {
    question: evidence.question,
    version: `${evidence.version.spec} · ${evidence.version.evidence}`,
    date: formatStamp(exampleBuiltAt),
    runId: evidence.runId,
    controlRunId: evidence.controlRunId,
    sourceLabel: '内置主实验 · 与首页同源，固定种子',
    protocol: evidence.protocolSummary,
    unit: evidence.unit,
    figure: {
      xLabel: evidence.figure.xLabel,
      yLabel: evidence.figure.yLabel,
      unit: evidence.figure.unit,
      labels: [...evidence.figure.months],
      actual: [...evidence.figure.actual],
      series,
    },
    keyNumbers: evidence.keyNumbers.slice(0, 4).map((item) => ({
      label: item.label,
      value: item.display,
      note: item.note,
    })),
    monthChecks: evidence.monthChecks.map((check) => ({
      month: check.month,
      actual: check.actual,
      rows: check.rows.map((row) => ({
        name: row.name,
        predicted: row.predicted,
        signedError: row.signedError,
      })),
    })),
    limitations: evidence.limitations.slice(0, 3),
    notes: { ...evidence.studentFields },
    warning: '这张记录页来自首页主实验的固定种子数据，不是你的 CSV 运行；关键数值与留白都可以照着在实验室里重做一遍。',
  }
}
