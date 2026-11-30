import { mean } from '@/core/math/stats'
import { tQuantile, tTwoSidedP } from '@/core/math/dist'

export interface PairedTestResult {
  statistic: number
  df: number
  p: number
  meanDiff: number
  se: number
  ciLow: number
  ciHigh: number
}

/**
 * Nadeau-Bengio 校正重采样 t 检验。
 *
 * 交叉验证的各折训练集高度重叠，若把 F 个折损失当作独立样本，方差会被低估、
 * p 值系统性偏小。这里在标准误中引入 (1/F + nTest/nTrain) 修正。
 */
export function correctedResampledT(
  lossesA: number[],
  lossesB: number[],
  nTest: number,
  nTrain: number,
): PairedTestResult | null {
  const count = Math.min(lossesA.length, lossesB.length)
  if (count < 2) return null

  const differences: number[] = []
  for (let i = 0; i < count; i++) differences.push(lossesA[i]! - lossesB[i]!)

  const meanDiff = mean(differences)
  let sumSquares = 0
  for (const value of differences) sumSquares += (value - meanDiff) ** 2
  const variance = sumSquares / (count - 1)

  if (variance <= 1e-18) {
    if (Math.abs(meanDiff) <= 1e-18) {
      return { statistic: 0, df: count - 1, p: 1, meanDiff, se: 0, ciLow: 0, ciHigh: 0 }
    }
    return null
  }

  const factor = 1 / count + (nTrain > 0 ? nTest / nTrain : 0)
  const se = Math.sqrt(factor * variance)
  if (!Number.isFinite(se) || se <= 0) return null

  const statistic = meanDiff / se
  const df = count - 1
  const critical = tQuantile(0.95, df)

  return {
    statistic,
    df,
    p: tTwoSidedP(statistic, df),
    meanDiff,
    se,
    ciLow: meanDiff - critical * se,
    ciHigh: meanDiff + critical * se,
  }
}
