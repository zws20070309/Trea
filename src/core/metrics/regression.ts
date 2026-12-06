function assertSameLength(yTrue: number[], yPred: number[]): void {
  if (yTrue.length !== yPred.length) {
    throw new Error(
      `指标计算失败：预测长度 ${yPred.length} 与真值长度 ${yTrue.length} 不一致`,
    )
  }
}

export function rmse(yTrue: number[], yPred: number[]): number {
  assertSameLength(yTrue, yPred)
  const n = yTrue.length
  if (n === 0) return Number.NaN
  let sum = 0
  for (let i = 0; i < n; i++) sum += (yTrue[i]! - yPred[i]!) ** 2
  return Math.sqrt(sum / n)
}

export function mae(yTrue: number[], yPred: number[]): number {
  assertSameLength(yTrue, yPred)
  const n = yTrue.length
  if (n === 0) return Number.NaN
  let sum = 0
  for (let i = 0; i < n; i++) sum += Math.abs(yTrue[i]! - yPred[i]!)
  return sum / n
}

export function r2(yTrue: number[], yPred: number[]): number {
  assertSameLength(yTrue, yPred)
  const n = yTrue.length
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

  if (sst < 1e-12) return Number.NaN
  return 1 - sse / sst
}
