export interface FactorResult {
  eigenvalues: number[]
  explained: number[]
  cumulative: number[]
  /** 4 个变量在两个因子上的载荷 */
  loadings: { x: number; y: number }[]
}

/**
 * 对称矩阵的 Jacobi 特征分解（变量数很少，直接用循环 Jacobi 足够稳定）。
 * 返回按特征值降序排列的特征值与特征向量。
 */
export function jacobiEigen(matrix: number[][]): { values: number[]; vectors: number[][] } {
  const n = matrix.length
  const a = matrix.map((row) => row.slice())
  const v: number[][] = Array.from({ length: n }, (_, row) =>
    Array.from({ length: n }, (_, column) => (row === column ? 1 : 0)),
  )

  for (let sweep = 0; sweep < 60; sweep++) {
    let offDiagonal = 0
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) offDiagonal += a[i]![j]! ** 2
    }
    if (offDiagonal < 1e-18) break

    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p]![q]!
        if (Math.abs(apq) < 1e-15) continue
        const app = a[p]![p]!
        const aqq = a[q]![q]!
        const angle = 0.5 * Math.atan2(2 * apq, aqq - app)
        const c = Math.cos(angle)
        const s = Math.sin(angle)

        for (let k = 0; k < n; k++) {
          const akp = a[k]![p]!
          const akq = a[k]![q]!
          a[k]![p] = c * akp - s * akq
          a[k]![q] = s * akp + c * akq
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p]![k]!
          const aqk = a[q]![k]!
          a[p]![k] = c * apk - s * aqk
          a[q]![k] = s * apk + c * aqk
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k]![p]!
          const vkq = v[k]![q]!
          v[k]![p] = c * vkp - s * vkq
          v[k]![q] = s * vkp + c * vkq
        }
      }
    }
  }

  const entries = Array.from({ length: n }, (_, index) => ({
    value: a[index]![index]!,
    vector: v.map((row) => row[index]!),
  }))
  entries.sort((first, second) => second.value - first.value)
  return {
    values: entries.map((entry) => entry.value),
    vectors: entries.map((entry) => entry.vector),
  }
}

/** 由「因子强度」构造一个相关矩阵：两个潜在因子驱动四个指标 */
export function makeFactorCorrelation(strength = 0.8): number[][] {
  const loadings = [
    [0.92, 0.05],
    [0.84, 0.12],
    [0.08, 0.88],
    [0.15, 0.78],
  ]
  const matrix = Array.from({ length: 4 }, () => new Array<number>(4).fill(0))
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      if (i === j) {
        matrix[i]![j] = 1
      } else {
        const value =
          loadings[i]![0]! * loadings[j]![0]! + loadings[i]![1]! * loadings[j]![1]!
        matrix[i]![j] = Math.max(-0.95, Math.min(0.95, value * strength))
      }
    }
  }
  return matrix
}

/** 主因子法：取前两个特征值对应的载荷矩阵 Λ = V·diag(√λ) */
export function factorAnalysis(correlation: number[][]): FactorResult {
  const { values, vectors } = jacobiEigen(correlation)
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0)
  const explained = values.map((value) => Math.max(0, value) / Math.max(1e-12, total))
  let running = 0
  const cumulative = explained.map((value) => {
    running += value
    return running
  })

  const loadings = Array.from({ length: correlation.length }, (_, variable) => ({
    x: (vectors[0]?.[variable] ?? 0) * Math.sqrt(Math.max(0, values[0] ?? 0)),
    y: (vectors[1]?.[variable] ?? 0) * Math.sqrt(Math.max(0, values[1] ?? 0)),
  }))

  return { eigenvalues: values, explained, cumulative, loadings }
}
