import { mean } from '@/core/math/stats'
import { tTwoSidedP } from '@/core/math/dist'

export interface DmResult {
  statistic: number
  df: number
  p: number
  meanDiff: number
  bandwidth: number
  degenerate: boolean
}

/**
 * Diebold-Mariano 检验（一步预测）。
 * 损失差分用 Newey-West 估计长期方差，带宽取 floor(4·(N/100)^(2/9))。
 *
 * 退化情形：差分全为 0 → p=1；方差为 0 但均值非 0 → 标记 degenerate，调用方不应据此判显著。
 */
export function dieboldMariano(lossA: number[], lossB: number[]): DmResult | null {
  const n = Math.min(lossA.length, lossB.length)
  if (n < 3) return null

  const d: number[] = []
  for (let i = 0; i < n; i++) d.push(lossA[i]! - lossB[i]!)

  const meanDiff = mean(d)
  let maxAbs = 0
  for (const value of d) maxAbs = Math.max(maxAbs, Math.abs(value))

  if (maxAbs <= 1e-15) {
    return { statistic: 0, df: n - 1, p: 1, meanDiff: 0, bandwidth: 0, degenerate: false }
  }

  const demeaned = d.map((value) => value - meanDiff)
  let gamma0 = 0
  for (const value of demeaned) gamma0 += value * value
  gamma0 /= n

  const bandwidth = Math.min(n - 1, Math.floor(4 * (n / 100) ** (2 / 9)))
  let longRun = gamma0
  for (let lag = 1; lag <= bandwidth; lag++) {
    let covariance = 0
    for (let i = lag; i < n; i++) covariance += demeaned[i]! * demeaned[i - lag]!
    covariance /= n
    const weight = 1 - lag / (bandwidth + 1)
    longRun += 2 * weight * covariance
  }

  if (longRun <= 1e-18) {
    return {
      statistic: 0,
      df: n - 1,
      p: 1,
      meanDiff,
      bandwidth,
      degenerate: true,
    }
  }

  const statistic = meanDiff / Math.sqrt(longRun / n)
  return {
    statistic,
    df: n - 1,
    p: tTwoSidedP(statistic, n - 1),
    meanDiff,
    bandwidth,
    degenerate: false,
  }
}
