/** 目标值贴近 0 时 MAPE 会爆炸；存在 0 值则直接不可用 */
export function canUseMape(yTrue: number[]): boolean {
  if (yTrue.some((value) => value === 0)) return false
  const magnitudes = yTrue.map((value) => Math.abs(value)).sort((a, b) => a - b)
  if (magnitudes.length === 0) return false
  const median = magnitudes[Math.floor(magnitudes.length / 2)]!
  return magnitudes[0]! > 0.01 * median
}

/** 百分比，调用前应先通过 canUseMape */
export function mape(yTrue: number[], yPred: number[]): number {
  const n = Math.min(yTrue.length, yPred.length)
  if (n === 0) return Number.NaN
  let sum = 0
  let count = 0
  for (let i = 0; i < n; i++) {
    const actual = yTrue[i]!
    if (actual === 0) continue
    sum += Math.abs((actual - yPred[i]!) / actual)
    count++
  }
  return count === 0 ? Number.NaN : (sum / count) * 100
}

/** MASE：以训练段一阶差分的平均绝对值为分母，尺度无关 */
export function mase(yTrue: number[], yPred: number[], yTrain: number[]): number {
  let scaleSum = 0
  for (let i = 1; i < yTrain.length; i++) scaleSum += Math.abs(yTrain[i]! - yTrain[i - 1]!)
  const scale = scaleSum / Math.max(1, yTrain.length - 1)
  if (scale < 1e-12) return Number.NaN

  const n = Math.min(yTrue.length, yPred.length)
  if (n === 0) return Number.NaN
  let error = 0
  for (let i = 0; i < n; i++) error += Math.abs(yTrue[i]! - yPred[i]!)
  return error / n / scale
}
