import { invert } from '@/core/math/matrix'

/**
 * Cook's D：衡量单个样本对 OLS 拟合的影响。
 * D_i = e_i² · h_i / (p · MSE · (1 − h_i)²)
 */
export function cooksDistance(
  x: number[][],
  y: number[],
  predictions: number[],
): number[] {
  const n = x.length
  if (n === 0) return []

  const design = x.map((row) => [1, ...row])
  const p = design[0]!.length
  if (n <= p) return new Array<number>(n).fill(0)

  const xtx = Array.from({ length: p }, () => new Array<number>(p).fill(0))
  for (const row of design) {
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < p; j++) xtx[i]![j] = xtx[i]![j]! + row[i]! * row[j]!
    }
  }

  const inverse = invert(xtx)
  if (!inverse) return new Array<number>(n).fill(0)

  const residuals = y.map((value, i) => value - predictions[i]!)
  let sse = 0
  for (const residual of residuals) sse += residual * residual
  const mse = sse / (n - p)
  if (mse <= 1e-18) return new Array<number>(n).fill(0)

  const result: number[] = []
  for (let i = 0; i < n; i++) {
    const row = design[i]!
    let leverage = 0
    for (let a = 0; a < p; a++) {
      let inner = 0
      for (let b = 0; b < p; b++) inner += inverse[a]![b]! * row[b]!
      leverage += row[a]! * inner
    }
    leverage = Math.min(1 - 1e-9, Math.max(0, leverage))
    const denominator = p * mse * (1 - leverage) ** 2
    result.push((residuals[i]! ** 2 * leverage) / denominator)
  }

  return result
}
