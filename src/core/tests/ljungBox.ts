import { chi2UpperP } from '@/core/math/dist'

export interface LjungBoxResult {
  statistic: number
  df: number
  p: number
}

/** Ljung-Box 残差自相关检验；h 默认取 min(10, floor(n/5)) */
export function ljungBox(residuals: number[], lags?: number): LjungBoxResult | null {
  const n = residuals.length
  if (n < 8) return null

  const h = Math.max(1, Math.min(lags ?? Math.min(10, Math.floor(n / 5)), n - 2))

  let mean = 0
  for (const value of residuals) mean += value
  mean /= n
  const centered = residuals.map((value) => value - mean)

  let gamma0 = 0
  for (const value of centered) gamma0 += value * value
  if (gamma0 <= 1e-18) return { statistic: 0, df: h, p: 1 }

  let sum = 0
  for (let k = 1; k <= h; k++) {
    let gamma = 0
    for (let i = k; i < n; i++) gamma += centered[i]! * centered[i - k]!
    const autocorrelation = gamma / gamma0
    sum += (autocorrelation * autocorrelation) / (n - k)
  }

  const statistic = n * (n + 2) * sum
  return { statistic, df: h, p: chi2UpperP(statistic, h) }
}
