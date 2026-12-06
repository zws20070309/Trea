export type ColumnKind = 'number' | 'date' | 'text'
export type Encoding = 'utf-8' | 'utf-8-bom' | 'gbk'

export interface NumericProfile {
  min: number
  max: number
  mean: number
  sd: number
  /** |z| > 3 的样本数 */
  outliers: number
  /** 非缺失但无法解析为数值的样本数 */
  invalid: number
}

export interface ColumnProfile {
  name: string
  index: number
  kind: ColumnKind
  /** 原始值为空或 NA 类标记的样本数 */
  missing: number
  /** 非缺失值的去重个数 */
  unique: number
  numeric?: NumericProfile
}

export interface Dataset {
  name: string
  headers: string[]
  rows: string[][]
  columns: ColumnProfile[]
  rowCount: number
  /** 列数与表头不一致、已被丢弃的行 */
  droppedRows: number
  /** 内容完全重复、已去除的行数（保留首次出现） */
  duplicateRows: number
  /** 表头之后、内容全空白的记录数（已忽略，不计入 rows） */
  emptyRows: number
  delimiter: string
  encoding: Encoding
}

export interface ParsedCsv {
  headers: string[]
  rows: string[][]
  delimiter: string
  /** 表头之后、内容全空白的记录数 */
  emptyRows?: number
}

export interface Predictor {
  predict(row: number[]): number
}

export interface ForecastPredictor {
  /** 一步向前预测 */
  predict(): number
}
