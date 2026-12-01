export interface Gm11Result {
  a: number
  b: number
  cumulative: number[]
  fitted: number[]
  forecast: number[]
  relativeErrors: number[]
  meanRelativeError: number
  ratioValid: boolean
  ratios: number[]
}

/** 标准 GM(1,1)：一次累加 → 紧邻均值 → 最小二乘估 a,b → 还原预测 */
export function gm11(values: number[], horizon: number): Gm11Result {
  const n = values.length
  const cumulative: number[] = []
  let running = 0
  for (const value of values) {
    running += value
    cumulative.push(running)
  }

  const ratios: number[] = []
  for (let index = 1; index < n; index++) {
    ratios.push(values[index - 1]! / Math.max(1e-12, values[index]!))
  }
  const lower = Math.exp(-2 / (n + 1))
  const upper = Math.exp(2 / (n + 1))
  const ratioValid = ratios.every((ratio) => ratio >= lower && ratio <= upper)

  const z: number[] = []
  for (let index = 1; index < n; index++) {
    z.push(0.5 * (cumulative[index]! + cumulative[index - 1]!))
  }

  let sumZZ = 0
  let sumZ = 0
  let sumZY = 0
  let sumY = 0
  for (let index = 0; index < z.length; index++) {
    sumZZ += z[index]! ** 2
    sumZ += z[index]!
    sumZY += z[index]! * values[index + 1]!
    sumY += values[index + 1]!
  }
  const m = Math.max(1, z.length)
  const denominator = m * sumZZ - sumZ * sumZ
  const a = denominator !== 0 ? (sumZ * sumY - m * sumZY) / denominator : 0
  const b = denominator !== 0 ? (sumZZ * sumY - sumZ * sumZY) / denominator : 0

  const fittedCumulative: number[] = [values[0]!]
  for (let index = 1; index < n + horizon; index++) {
    const value =
      (values[0]! - b / (a || 1e-12)) * Math.exp(-a * index) + b / (a || 1e-12)
    fittedCumulative.push(value)
  }

  const fitted: number[] = [values[0]!]
  for (let index = 1; index < n; index++) {
    fitted.push(fittedCumulative[index]! - fittedCumulative[index - 1]!)
  }

  const forecast: number[] = []
  for (let index = n; index < n + horizon; index++) {
    forecast.push(fittedCumulative[index]! - fittedCumulative[index - 1]!)
  }

  const relativeErrors = values.map((value, index) =>
    Math.abs((value - fitted[index]!) / Math.max(1e-12, value)),
  )

  return {
    a,
    b,
    cumulative,
    fitted,
    forecast,
    relativeErrors,
    meanRelativeError:
      relativeErrors.reduce((sum, value) => sum + value, 0) / Math.max(1, relativeErrors.length),
    ratioValid,
    ratios,
  }
}

/** 近指数增长的小样本序列，用于 GM(1,1) 演示 */
export function makeGmSeries(): number[] {
  const base = [12.4, 13.8, 15.5, 17.1, 19.4, 21.6, 24.3, 27.0]
  return base.map((value, index) => Number((value + Math.sin(index * 1.7) * 0.25).toFixed(2)))
}
