import { mean } from '@/core/math/stats'
import { tQuantile, tTwoSidedP } from '@/core/math/dist'

export interface PairedLossInput {
  losses: number[]
  /** 与 losses 一一对应的评测单元键（回归折号 / 时序目标时点） */
  keys?: string[]
}

export interface PairedDifferences {
  /** 逐对差值 A − B，只在同一评测单元内相减 */
  differences: number[]
  /** 成功配上的对数 */
  matched: number
  /** 只有一侧有值、被丢弃的单元数 */
  unmatched: number
}

/**
 * 按评测单元键配对，绝不按位置硬减。
 *
 * - 两侧都带键：以键取交集，重复键视为不可配对（返回 null）。
 * - 任一侧缺键（旧记录）：只有两侧长度一致时才按位置配对，长度不同直接返回 null，
 *   避免把「40 折」与「50 折」错位相减。
 */
export function pairLossSeries(
  a: PairedLossInput,
  b: PairedLossInput,
): PairedDifferences | null {
  const keysA = a.keys
  const keysB = b.keys

  if (keysA && keysB) {
    if (keysA.length !== a.losses.length || keysB.length !== b.losses.length) return null

    const indexB = new Map<string, number>()
    for (let i = 0; i < keysB.length; i++) {
      const key = keysB[i]!
      if (indexB.has(key)) return null
      indexB.set(key, i)
    }

    const differences: number[] = []
    let matched = 0
    let unmatched = 0
    const seen = new Set<string>()
    for (let i = 0; i < keysA.length; i++) {
      const key = keysA[i]!
      if (seen.has(key)) return null
      seen.add(key)
      const other = indexB.get(key)
      if (other === undefined) {
        unmatched++
        continue
      }
      const valueA = a.losses[i]!
      const valueB = b.losses[other]!
      if (!Number.isFinite(valueA) || !Number.isFinite(valueB)) {
        unmatched++
        continue
      }
      differences.push(valueA - valueB)
      matched++
    }
    return { differences, matched, unmatched }
  }

  if (a.losses.length !== b.losses.length) return null

  const differences: number[] = []
  let unmatched = 0
  for (let i = 0; i < a.losses.length; i++) {
    const valueA = a.losses[i]!
    const valueB = b.losses[i]!
    if (!Number.isFinite(valueA) || !Number.isFinite(valueB)) {
      unmatched++
      continue
    }
    differences.push(valueA - valueB)
  }
  return { differences, matched: differences.length, unmatched }
}

export interface PairedTestResult {
  statistic: number
  df: number
  p: number
  meanDiff: number
  se: number
  ciLow: number
  ciHigh: number
  /** 实际参与检验的配对数 */
  matched: number
}

/**
 * Nadeau-Bengio 校正重采样 t 检验。
 *
 * 交叉验证的各折训练集高度重叠，若把 F 个折损失当作独立样本，方差会被低估、
 * p 值系统性偏小。这里在标准误中引入 (1/F + nTest/nTrain) 修正。
 *
 * 配对只在同一折（同一评测单元键）内进行；键对不上就直接返回 null，
 * 由调用方标记为「不可检验」，而不是按位置错位相减。
 */
export function correctedResampledT(
  lossesA: number[],
  lossesB: number[],
  nTest: number,
  nTrain: number,
  keysA?: string[],
  keysB?: string[],
): PairedTestResult | null {
  const paired = pairLossSeries({ losses: lossesA, keys: keysA }, { losses: lossesB, keys: keysB })
  if (!paired) return null

  const differences = paired.differences
  const count = differences.length
  if (count < 2) return null

  const meanDiff = mean(differences)
  let sumSquares = 0
  for (const value of differences) sumSquares += (value - meanDiff) ** 2
  const variance = sumSquares / (count - 1)

  if (variance <= 1e-18) {
    if (Math.abs(meanDiff) <= 1e-18) {
      return {
        statistic: 0,
        df: count - 1,
        p: 1,
        meanDiff,
        se: 0,
        ciLow: 0,
        ciHigh: 0,
        matched: paired.matched,
      }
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
    matched: paired.matched,
  }
}
