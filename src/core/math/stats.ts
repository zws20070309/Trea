export function mean(values: number[]): number {
  if (values.length === 0) return Number.NaN
  let sum = 0
  for (const value of values) sum += value
  return sum / values.length
}

/** 样本标准差（n-1） */
export function sd(values: number[]): number {
  const n = values.length
  if (n < 2) return 0
  const avg = mean(values)
  let sum = 0
  for (const value of values) sum += (value - avg) ** 2
  return Math.sqrt(sum / (n - 1))
}

export function median(values: number[]): number {
  return quantile(values, 0.5)
}

/** 线性插值分位数，values 不必有序 */
export function quantile(values: number[], p: number): number {
  if (values.length === 0) return Number.NaN
  const sorted = [...values].sort((a, b) => a - b)
  if (sorted.length === 1) return sorted[0]!
  const position = (sorted.length - 1) * Math.min(1, Math.max(0, p))
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  const weight = position - lower
  return sorted[lower]! * (1 - weight) + sorted[upper]! * weight
}
