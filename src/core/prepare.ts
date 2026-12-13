import { toNumber } from '@/core/io/profile'
import type { Dataset } from '@/core/types'

/** 同一时间点多行时的合并口径 */
export type MergeStrategy = 'mean' | 'sum'

/** 界面直接复用的策略名称 */
export const MERGE_LABELS: Record<MergeStrategy, string> = {
  mean: '均值',
  sum: '求和',
}

/** 同一时间点的合并前后对照 */
export interface MergeGroup {
  /** 排序用的时间键：数字原样，日期归一为毫秒时间戳 */
  time: number
  /** 原始时间文本（首次出现的写法），供界面原样展示 */
  label: string
  /** 按当前策略合并后的目标值 */
  value: number
  /** 合并前的目标值，与 rowIds 一一对应 */
  values: number[]
  /** 参与合并的原始行号（表头为第 1 行，数据从第 2 行起） */
  rowIds: number[]
}

/** 时间频率判断：只在间隔均匀时给出「月」「年」等说法 */
export interface TimeCadence {
  /** '日' | '周' | '月' | '季' | '年'；无法判断时为 null */
  label: string | null
  /** 相邻时间点的中位间隔；日期以天计，数字键按原单位 */
  medianGap: number
  minGap: number
  maxGap: number
  /** 相邻间隔是否落在同一量级内 */
  regular: boolean
  /** 给界面直接用的说明，明确「相邻行」是否等于「相邻一个月」 */
  note: string
}

/** 数据准备台账：载入、丢弃、去重、合并都留痕 */
export interface PrepareLedger {
  /** 表头之后的原始记录数（含载入阶段丢弃、去重、忽略的行） */
  rawRows: number
  /** 载入后仍在数据集里的行 */
  keptRows: number
  /** 列数与表头不一致、载入时已丢弃 */
  mismatchedRows: number
  /** 整行完全重复、载入时已去重 */
  duplicateRows: number
  /** 空行，载入时已忽略 */
  emptyRows: number
  /** 准备阶段整行丢弃的行数 */
  droppedRows: number
  /** 因时间无法解析（含缺失）被丢弃 */
  droppedTimeRows: number
  /** 因目标缺失或非数字被丢弃 */
  droppedTargetRows: number
  /** 因特征缺失或非数字被丢弃 */
  droppedFeatureRows: number
  /** 因同一时间点合并而不再单独成点的行 */
  mergedRows: number
  /** 进入 y 的样本数 */
  validRows: number
  /** 发生合并的时间点明细，按时间排序 */
  groups: MergeGroup[]
  /** 台账说明，例如求和时的「月销量可能更适合求和」 */
  notes: string[]
}

export interface PreparedData {
  mode: 'regression' | 'forecast'
  x: number[][]
  y: number[]
  /** 保留字段：准备阶段整行丢弃的行数，等于 ledger.droppedRows */
  dropped: number
  /** 保留字段：因重复时间被合并掉的行数，等于 ledger.mergedRows */
  merged: number
  /** 与 y 对齐的时间键；解释模式为空数组 */
  times: number[]
  /** 与 y 对齐的原始时间文本；解释模式为空数组 */
  timeLabels: string[]
  /** 与 y 对齐的原始行号；合并点保留全部来源行 */
  sourceRows: number[][]
  /** 目标列单位：取自表头括号，例如「销量(件)」→「件」；无法识别时为 null */
  unit: string | null
  /** 本次实际采用的合并策略 */
  merge: MergeStrategy
  /** 时间频率判断；解释模式为 null */
  cadence: TimeCadence | null
  ledger: PrepareLedger
}

export type PrepareProblemCode =
  | 'empty'
  | 'missing-target'
  | 'missing-time'
  | 'no-features'
  | 'too-few-rows'
  | 'too-few-points'

/** 准备失败的原因与修正办法；界面据此告诉用户下一步改什么 */
export interface PrepareProblem {
  code: PrepareProblemCode
  message: string
  fix: string
}

export interface PrepareReport {
  ready: boolean
  problems: PrepareProblem[]
  ledger: PrepareLedger
  cadence: TimeCadence | null
  merge: MergeStrategy
}

let preferredMerge: MergeStrategy = 'mean'

/**
 * 数据页确认后的默认合并口径。未显式传入策略的准备步骤沿用它，
 * 避免界面预览用求和、后续步骤却回落到均值。默认仍是均值，旧调用不变。
 */
export function setPreferredMergeStrategy(strategy: MergeStrategy): void {
  preferredMerge = strategy
}

interface TimePoint {
  time: number
  label: string
  date: boolean
  values: number[]
  rowIds: number[]
}

interface RegressionRow {
  x: number[]
  y: number
  rowId: number
}

interface Analysis {
  mode: 'regression' | 'forecast'
  unit: string | null
  cadence: TimeCadence | null
  ledger: PrepareLedger
  problems: PrepareProblem[]
  points: TimePoint[]
  rows: RegressionRow[]
}

const DAY = 86_400_000

function parseTime(raw: string): { key: number; date: boolean } | null {
  const text = raw.trim()
  if (text === '') return null
  if (/^\d+$/.test(text)) return { key: Number(text), date: false }
  const parsed = Date.parse(text.replace(/\//g, '-'))
  return Number.isNaN(parsed) ? null : { key: parsed, date: true }
}

/** 目标列单位：表头末尾括号里的写法，例如「销量（万件）」 */
function unitOf(header: string): string | null {
  const match = /[（(]\s*([^()（）]{1,12})\s*[)）]\s*$/.exec(header)
  return match ? match[1]!.trim() : null
}

function pretty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '')
}

function labelForDays(median: number): string | null {
  if (median <= 1.5) return '日'
  if (median >= 5.5 && median <= 8) return '周'
  if (median >= 26 && median <= 32) return '月'
  if (median >= 80 && median <= 100) return '季'
  if (median >= 330 && median <= 400) return '年'
  return null
}

/** 相邻时间点的间隔；间隔不均匀或写法混杂时明确说「不能当作相邻一个月」 */
function cadenceOf(points: TimePoint[]): TimeCadence | null {
  if (points.length < 2) return null
  const dated = points.every((point) => point.date)
  const numeric = points.every((point) => !point.date)
  if (!dated && !numeric) {
    return {
      label: null,
      medianGap: 0,
      minGap: 0,
      maxGap: 0,
      regular: false,
      note: '时间列混用了日期与数字，无法判断频率；请统一成同一种写法后再按时间合并。',
    }
  }

  const gaps: number[] = []
  for (let index = 1; index < points.length; index++) {
    const gap = points[index]!.time - points[index - 1]!.time
    gaps.push(dated ? gap / DAY : gap)
  }
  const sorted = [...gaps].sort((left, right) => left - right)
  const median = sorted[Math.floor(sorted.length / 2)]!
  const min = sorted[0]!
  const max = sorted[sorted.length - 1]!
  const label =
    dated
      ? labelForDays(median)
      : median === 1 && points.every((point) => point.time >= 1900 && point.time <= 2100)
        ? '年'
        : null
  const tolerance = Math.max(dated ? 1 : 0, median * 0.15)
  const regular = max - min <= tolerance
  const unit = dated ? '天' : '个键单位'

  if (!regular) {
    const period = label === '月' ? '一个月' : label ? `一个${label}` : '一个月'
    return {
      label,
      medianGap: median,
      minGap: min,
      maxGap: max,
      regular,
      note: `时间间隔不均匀（最短 ${pretty(min)} ${unit}、最长 ${pretty(max)} ${unit}、中位 ${pretty(median)} ${unit}）；不能把相邻行当作相邻${period}，请先补齐缺失期间或改用解释模式。`,
    }
  }

  if (label === null) {
    return {
      label,
      medianGap: median,
      minGap: min,
      maxGap: max,
      regular,
      note: dated
        ? `相邻间隔中位 ${pretty(median)} 天，不在日/周/月/季/年的常见范围；不按每月解读，请确认时间列的写法。`
        : `时间键是数字（相邻差 ${pretty(median)}），无法判断月还是年；不按每月解读，请在源文件里改用日期。`,
    }
  }

  return {
    label,
    medianGap: median,
    minGap: min,
    maxGap: max,
    regular,
    note: `相邻间隔中位 ${pretty(median)} ${unit}，约按${label}解读（最短 ${pretty(min)}、最长 ${pretty(max)}）。`,
  }
}

function mergeValue(point: TimePoint, strategy: MergeStrategy): number {
  const sum = point.values.reduce((total, value) => total + value, 0)
  return strategy === 'sum' ? sum : sum / point.values.length
}

function toGroup(point: TimePoint, strategy: MergeStrategy): MergeGroup {
  return {
    time: point.time,
    label: point.label,
    value: mergeValue(point, strategy),
    values: [...point.values],
    rowIds: [...point.rowIds],
  }
}

function createLedger(dataset: Dataset): PrepareLedger {
  return {
    rawRows:
      dataset.rowCount + dataset.droppedRows + dataset.duplicateRows + dataset.emptyRows,
    keptRows: dataset.rowCount,
    mismatchedRows: dataset.droppedRows,
    duplicateRows: dataset.duplicateRows,
    emptyRows: dataset.emptyRows,
    droppedRows: 0,
    droppedTimeRows: 0,
    droppedTargetRows: 0,
    droppedFeatureRows: 0,
    mergedRows: 0,
    validRows: 0,
    groups: [],
    notes: [],
  }
}

function pointsProblem(count: number, cadence: TimeCadence | null): PrepareProblem {
  if (cadence?.label === '月' && cadence.regular) {
    return {
      code: 'too-few-points',
      message: `去重后只有 ${count} 个月度时间点（约 ${(count / 12).toFixed(1)} 年，不足两年），预测模式至少需要 20 个时间点。`,
      fix: '按月补到 24 个以上（两年）再判断季节；暂时不够时，请在目标页改用解释模式（至少 12 行）。',
    }
  }
  return {
    code: 'too-few-points',
    message: `去重后只有 ${count} 个时间点，预测模式至少需要 20 个。`,
    fix: '补充更长的历史（至少 20 个时间点）；只有短历史时，请在目标页改用解释模式（至少 12 行）。',
  }
}

function rowsProblem(count: number): PrepareProblem {
  return {
    code: 'too-few-rows',
    message: `有效样本只有 ${count} 行，解释模式至少需要 12 行。`,
    fix: '补齐缺失或无法解析的单元格；样本确实不足时，请补充更多行，或先改用内置示例跑通流程。',
  }
}

function forecastNotes(ledger: PrepareLedger, strategy: MergeStrategy): string[] {
  const notes: string[] = []
  if (strategy === 'sum') {
    notes.push(
      '合并策略为求和：同一时间点的多行会相加；如果这些行是同一月份的不同渠道或门店记录，月销量可能更适合求和，若只是重复录入则应改回均值。',
    )
  } else if (ledger.groups.length > 0) {
    notes.push(
      '合并策略为均值：适合同一个量被重复测量；如果同一时间点的多行是并列计数（例如多渠道销量），应改选求和。',
    )
  }
  return notes
}

function analyze(
  dataset: Dataset,
  target: string,
  features: string[],
  timeColumn: string | null,
  strategy: MergeStrategy,
): Analysis {
  const ledger = createLedger(dataset)
  const mode: 'regression' | 'forecast' = timeColumn ? 'forecast' : 'regression'
  const analysis: Analysis = {
    mode,
    unit: unitOf(target),
    cadence: null,
    ledger,
    problems: [],
    points: [],
    rows: [],
  }
  const problems = analysis.problems

  if (dataset.headers.length === 0) {
    problems.push({
      code: 'empty',
      message: '没有读到表头，也没有可用的数据行。',
      fix: '确认文件是逗号、分号或制表符分隔的文本，第一行放列名；也可以先用内置示例跑通流程。',
    })
    return analysis
  }
  if (dataset.rows.length === 0) {
    problems.push({
      code: 'empty',
      message: `表头有 ${dataset.headers.length} 列，但没有数据行。`,
      fix: '检查文件是否只剩表头，或数据行整行为空被忽略；补上数据行后重新导入。',
    })
    return analysis
  }

  const targetIndex = dataset.headers.indexOf(target)
  if (targetIndex < 0) {
    problems.push(
      target.trim() === ''
        ? {
            code: 'missing-target',
            message: '还没有选定目标列。',
            fix: '在「选择列」里指定一列数值作为目标，再决定解释还是预测。',
          }
        : {
            code: 'missing-target',
            message: `目标列「${target}」不在表头里。`,
            fix: `当前表头是：${dataset.headers.join('、')}；请在「选择列」里重新指定，或把源文件列名改成一致。`,
          },
    )
  }

  if (mode === 'forecast') {
    const timeIndex = dataset.headers.indexOf(timeColumn!)
    if (timeIndex < 0) {
      problems.push({
        code: 'missing-time',
        message: `时间列「${timeColumn}」不在表头里。`,
        fix: `当前表头是：${dataset.headers.join('、')}；请重新指定时间列，或改回「不使用时间列」以解释模式运行。`,
      })
    }
    if (problems.length > 0) return analysis

    const buckets = new Map<number, TimePoint>()
    for (let rowIndex = 0; rowIndex < dataset.rows.length; rowIndex++) {
      const row = dataset.rows[rowIndex]!
      const parsed = parseTime(row[timeIndex] ?? '')
      if (!parsed) {
        ledger.droppedTimeRows++
        continue
      }
      const value = toNumber(row[targetIndex] ?? '')
      if (value === null) {
        ledger.droppedTargetRows++
        continue
      }
      const rowId = rowIndex + 2
      const bucket = buckets.get(parsed.key)
      if (bucket) {
        bucket.values.push(value)
        bucket.rowIds.push(rowId)
      } else {
        buckets.set(parsed.key, {
          time: parsed.key,
          label: (row[timeIndex] ?? '').trim(),
          date: parsed.date,
          values: [value],
          rowIds: [rowId],
        })
      }
    }

    analysis.points = [...buckets.values()].sort((left, right) => left.time - right.time)
    ledger.droppedRows = ledger.droppedTimeRows + ledger.droppedTargetRows
    ledger.validRows = analysis.points.length
    ledger.mergedRows = analysis.points.reduce(
      (sum, point) => sum + point.values.length - 1,
      0,
    )
    ledger.groups = analysis.points
      .filter((point) => point.values.length > 1)
      .map((point) => toGroup(point, strategy))
    analysis.cadence = cadenceOf(analysis.points)
    ledger.notes.push(...forecastNotes(ledger, strategy))
    if (analysis.points.length < 20) {
      problems.push(pointsProblem(analysis.points.length, analysis.cadence))
    }
    return analysis
  }

  if (problems.length > 0) return analysis

  const featureIndexes = features
    .map((name) => dataset.headers.indexOf(name))
    .filter((index) => index >= 0)
  if (featureIndexes.length === 0) {
    problems.push({
      code: 'no-features',
      message: '没有可用的特征列：解释模式至少需要一列数值特征。',
      fix: '在「选择列」里勾选至少一列数值特征（不能与目标相同）；若只想做时序预测，请指定时间列。',
    })
    return analysis
  }

  for (let rowIndex = 0; rowIndex < dataset.rows.length; rowIndex++) {
    const row = dataset.rows[rowIndex]!
    const targetValue = toNumber(row[targetIndex] ?? '')
    if (targetValue === null) {
      ledger.droppedTargetRows++
      continue
    }
    const values: number[] = []
    let valid = true
    for (const index of featureIndexes) {
      const value = toNumber(row[index] ?? '')
      if (value === null) {
        valid = false
        break
      }
      values.push(value)
    }
    if (!valid) {
      ledger.droppedFeatureRows++
      continue
    }
    analysis.rows.push({ x: values, y: targetValue, rowId: rowIndex + 2 })
  }

  ledger.droppedRows = ledger.droppedTargetRows + ledger.droppedFeatureRows
  ledger.validRows = analysis.rows.length
  ledger.notes.push('未指定时间列：按行进入解释模式，同一时间点的合并策略不参与本次清洗。')
  if (analysis.rows.length < 12) problems.push(rowsProblem(analysis.rows.length))
  return analysis
}

/** 只做诊断，不做截断：界面用它展示台账、合并预览与修正办法 */
export function prepareReport(
  dataset: Dataset,
  target: string,
  features: string[],
  timeColumn: string | null,
  strategy: MergeStrategy = preferredMerge,
): PrepareReport {
  const analysis = analyze(dataset, target, features, timeColumn, strategy)
  return {
    ready: analysis.problems.length === 0,
    problems: analysis.problems,
    ledger: analysis.ledger,
    cadence: analysis.cadence,
    merge: strategy,
  }
}

/** 协议按样本量自适应，控制浏览器内计算量 */
export function protocolFor(n: number): {
  repetitions: number
  folds: number
  innerFolds: number
} {
  if (n <= 2000) return { repetitions: 10, folds: 5, innerFolds: 5 }
  if (n <= 5000) return { repetitions: 10, folds: 5, innerFolds: 3 }
  return { repetitions: 5, folds: 5, innerFolds: 3 }
}

export function prepareData(
  dataset: Dataset,
  target: string,
  features: string[],
  timeColumn: string | null,
  strategy: MergeStrategy = preferredMerge,
): PreparedData | null {
  const analysis = analyze(dataset, target, features, timeColumn, strategy)
  if (analysis.problems.length > 0) return null

  const ledger = analysis.ledger
  if (analysis.mode === 'forecast') {
    return {
      mode: 'forecast',
      x: [],
      y: analysis.points.map((point) => mergeValue(point, strategy)),
      dropped: ledger.droppedRows,
      merged: ledger.mergedRows,
      times: analysis.points.map((point) => point.time),
      timeLabels: analysis.points.map((point) => point.label),
      sourceRows: analysis.points.map((point) => [...point.rowIds]),
      unit: analysis.unit,
      merge: strategy,
      cadence: analysis.cadence,
      ledger,
    }
  }

  return {
    mode: 'regression',
    x: analysis.rows.map((row) => row.x),
    y: analysis.rows.map((row) => row.y),
    dropped: ledger.droppedRows,
    merged: 0,
    times: [],
    timeLabels: [],
    sourceRows: analysis.rows.map((row) => [row.rowId]),
    unit: analysis.unit,
    merge: strategy,
    cadence: null,
    ledger,
  }
}
