/** 统一聚合口径：先算每折指标，再对折取均值；不做事后池化 */
export function meanOfFoldMetrics(values: number[]): number {
  const finite = values.filter((value) => Number.isFinite(value))
  if (finite.length === 0) return Number.NaN
  let sum = 0
  for (const value of finite) sum += value
  return sum / finite.length
}
