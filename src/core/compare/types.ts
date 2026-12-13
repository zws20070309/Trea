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

export interface CompareChartSeries {
  name: string
  points: number[]
  colorVar: string
  /** 与 points 等长的显式横坐标（代数、期号、序号等）；缺省时按记录点序号定位 */
  x?: number[]
}

export interface CompareChartGuide {
  name: string
  points: number[]
  /** 与 points 等长的显式横坐标；与 series 共用同一坐标轴 */
  x?: number[]
}

export interface CompareChartData {
  xLabel: string
  /** 横坐标单位，例如「次」「期」「号」；有值时横轴标题显示为「xLabel（xUnit）」 */
  xUnit?: string
  yLabel: string
  series: CompareChartSeries[]
  /** 参考线，例如预测任务里的真实值 */
  guide?: CompareChartGuide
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
