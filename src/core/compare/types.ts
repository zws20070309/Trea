export interface CompareRow {
  id: string
  name: string
  /** 有排名时表格第一列显示序号 */
  rank?: number
  /** 与 columns 一一对应 */
  cells: string[]
  colorVar: string
  note?: string
}

export interface CompareChartData {
  xLabel: string
  yLabel: string
  series: { name: string; points: number[]; colorVar: string }[]
  /** 参考线，例如预测任务里的真实值 */
  guide?: { name: string; points: number[] }
}

export interface CompareScatterData {
  points: { x: number; y: number }[]
  panels: { name: string; labels: number[]; colorVar: string }[]
}

export interface CompareOutcome {
  summary: string
  columns: string[]
  rows: CompareRow[]
  chart?: CompareChartData
  scatter?: CompareScatterData
  notes: string[]
}
