export interface ClusterPoint {
  x: number
  y: number
  label: string
}

export const fuzzyClusterPoints: ClusterPoint[] = [
  { x: 0.16, y: 0.22, label: 'P1' },
  { x: 0.23, y: 0.3, label: 'P2' },
  { x: 0.13, y: 0.34, label: 'P3' },
  { x: 0.72, y: 0.68, label: 'P4' },
  { x: 0.8, y: 0.76, label: 'P5' },
  { x: 0.68, y: 0.8, label: 'P6' },
]

/** 夹角余弦式的高斯相似度：距离越近，相似系数越接近 1 */
export function similarityMatrix(points: ClusterPoint[], sigma = 0.34): number[][] {
  return points.map((first, i) =>
    points.map((second, j) => {
      if (i === j) return 1
      const distance = Math.hypot(first.x - second.x, first.y - second.y)
      return Math.exp(-(distance * distance) / (2 * sigma * sigma))
    }),
  )
}

export interface ClosureResult {
  closure: number[][]
  iterations: number
}

/** 模糊传递闭包：反复做 max-min 合成 R ← R∘R，直到不再变化 */
export function transitiveClosure(matrix: number[][]): ClosureResult {
  const size = matrix.length
  let current = matrix.map((row) => row.slice())
  let iterations = 0
  for (; iterations < 12; iterations++) {
    const next = Array.from({ length: size }, () => new Array<number>(size).fill(0))
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        let best = 0
        for (let k = 0; k < size; k++) {
          best = Math.max(best, Math.min(current[i]![k]!, current[k]![j]!))
        }
        next[i]![j] = best
      }
    }
    let difference = 0
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        difference += Math.abs(next[i]![j]! - current[i]![j]!)
      }
    }
    current = next
    if (difference < 1e-12) break
  }
  return { closure: current, iterations }
}

/** λ-截矩阵聚类：相似度 ≥ λ 的点并为一类 */
export function lambdaClusters(closure: number[][], lambda: number): number[] {
  const size = closure.length
  const parent = Array.from({ length: size }, (_, index) => index)

  function find(index: number): number {
    let root = index
    while (parent[root] !== root) root = parent[root]!
    while (parent[index] !== root) {
      const next = parent[index]!
      parent[index] = root
      index = next
    }
    return root
  }

  function union(first: number, second: number): void {
    const rootA = find(first)
    const rootB = find(second)
    if (rootA !== rootB) parent[rootB] = rootA
  }

  for (let i = 0; i < size; i++) {
    for (let j = i + 1; j < size; j++) {
      if (closure[i]![j]! >= lambda) union(i, j)
    }
  }

  const labels: number[] = []
  const mapping = new Map<number, number>()
  for (let index = 0; index < size; index++) {
    const root = find(index)
    if (!mapping.has(root)) mapping.set(root, mapping.size)
    labels.push(mapping.get(root)!)
  }
  return labels
}
