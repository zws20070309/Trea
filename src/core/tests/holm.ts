export interface HolmResult {
  adjusted: number[]
  rejected: boolean[]
  alpha: number
}

/** Holm-Bonferroni 逐步向下校正，控制族错误率 */
export function holm(pValues: number[], alpha = 0.05): HolmResult {
  const m = pValues.length
  if (m === 0) return { adjusted: [], rejected: [], alpha }

  const order = pValues
    .map((p, index) => ({ p: Math.min(1, Math.max(0, p)), index }))
    .sort((a, b) => a.p - b.p)

  const adjusted = new Array<number>(m).fill(1)
  const rejected = new Array<boolean>(m).fill(false)

  let previous = 0
  let stopped = false

  for (let rank = 0; rank < m; rank++) {
    const item = order[rank]!
    const factor = m - rank
    const value = Math.min(1, Math.max(previous, item.p * factor))
    adjusted[item.index] = value
    previous = value

    if (!stopped && item.p <= alpha / factor) rejected[item.index] = true
    else stopped = true
  }

  return { adjusted, rejected, alpha }
}
