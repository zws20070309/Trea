/**
 * Householder QR 最小二乘。返回 null 表示列向量线性相关（秩亏）。
 * 相比正规方程，避免条件数平方放大，适合小样本、强共线数据。
 */
export function lstsq(input: number[][], target: number[]): number[] | null {
  const m = input.length
  const n = input[0]?.length ?? 0
  if (m === 0 || n === 0 || m < n) return null

  const a = input.map((row) => row.slice())
  const b = target.slice()

  for (let k = 0; k < n; k++) {
    let norm = 0
    for (let i = k; i < m; i++) norm += (a[i]![k] ?? 0) ** 2
    norm = Math.sqrt(norm)
    if (norm < 1e-12) return null

    const alpha = (a[k]![k] ?? 0) > 0 ? -norm : norm
    const v = new Array<number>(m - k).fill(0)
    v[0] = (a[k]![k] ?? 0) - alpha
    for (let i = k + 1; i < m; i++) v[i - k] = a[i]![k] ?? 0

    let vnorm2 = 0
    for (const value of v) vnorm2 += value * value
    if (vnorm2 < 1e-24) continue

    for (let j = k; j < n; j++) {
      let dot = 0
      for (let i = k; i < m; i++) dot += v[i - k]! * (a[i]![j] ?? 0)
      const factor = (2 * dot) / vnorm2
      for (let i = k; i < m; i++) a[i]![j] = (a[i]![j] ?? 0) - factor * v[i - k]!
    }

    let dot = 0
    for (let i = k; i < m; i++) dot += v[i - k]! * (b[i] ?? 0)
    const factor = (2 * dot) / vnorm2
    for (let i = k; i < m; i++) b[i] = (b[i] ?? 0) - factor * v[i - k]!

    a[k]![k] = alpha
    for (let i = k + 1; i < m; i++) a[i]![k] = 0
  }

  const solution = new Array<number>(n).fill(0)
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i] ?? 0
    for (let j = i + 1; j < n; j++) sum -= (a[i]![j] ?? 0) * solution[j]!
    const pivot = a[i]![i] ?? 0
    if (Math.abs(pivot) < 1e-12) return null
    solution[i] = sum / pivot
  }

  return solution
}

/** 高斯-约当求逆，部分主元；奇异矩阵返回 null */
export function invert(matrix: number[][]): number[][] | null {
  const n = matrix.length
  if (n === 0 || (matrix[0]?.length ?? 0) !== n) return null

  const a = matrix.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ])

  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row
    }
    if (Math.abs(a[pivot]![col]!) < 1e-12) return null

    if (pivot !== col) {
      const tmp = a[col]!
      a[col] = a[pivot]!
      a[pivot] = tmp
    }

    const divisor = a[col]![col]!
    for (let j = col; j < 2 * n; j++) a[col]![j] = a[col]![j]! / divisor

    for (let row = 0; row < n; row++) {
      if (row === col) continue
      const factor = a[row]![col]!
      if (factor === 0) continue
      for (let j = col; j < 2 * n; j++) a[row]![j] = a[row]![j]! - factor * a[col]![j]!
    }
  }

  return a.map((row) => row.slice(n))
}
