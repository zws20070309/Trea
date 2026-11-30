export function rmse(yTrue: number[], yPred: number[]): number {
  const n = Math.min(yTrue.length, yPred.length)
  if (n === 0) return Number.NaN
  let sum = 0
  for (let i = 0; i < n; i++) sum += (yTrue[i]! - yPred[i]!) ** 2
  return Math.sqrt(sum / n)
}

export function mae(yTrue: number[], yPred: number[]): number {
  const n = Math.min(yTrue.length, yPred.length)
  if (n === 0) return Number.NaN
  let sum = 0
  for (let i = 0; i < n; i++) sum += Math.abs(yTrue[i]! - yPred[i]!)
  return sum / n
}

export function r2(yTrue: number[], yPred: number[]): number {
  const n = Math.min(yTrue.length, yPred.length)
  if (n === 0) return Number.NaN
  let mean = 0
  for (let i = 0; i < n; i++) mean += yTrue[i]!
  mean /= n

  let sse = 0
  let sst = 0
  for (let i = 0; i < n; i++) {
    sse += (yTrue[i]! - yPred[i]!) ** 2
    sst += (yTrue[i]! - mean) ** 2
  }

  if (sst < 1e-12) return sse < 1e-12 ? 1 : 0
  return 1 - sse / sst
}
