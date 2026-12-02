export interface AhpResult {
  weights: number[]
  lambdaMax: number
  ci: number
  cr: number
  normalized: number[][]
}

const RI = [0, 0, 0.58, 0.9, 1.12, 1.24, 1.32, 1.41, 1.45, 1.49]

/** 列归一化后按行求平均，得到权重；再计算 λmax、CI 与 CR */
export function ahpWeights(matrix: number[][]): AhpResult {
  const n = matrix.length
  const columnSums = new Array<number>(n).fill(0)
  for (let row = 0; row < n; row++) {
    for (let column = 0; column < n; column++) {
      columnSums[column]! += matrix[row]![column]!
    }
  }
  const normalized = matrix.map((row) =>
    row.map((value, column) => value / Math.max(1e-12, columnSums[column]!)),
  )
  const weights = normalized.map(
    (row) => row.reduce((sum, value) => sum + value, 0) / Math.max(1, n),
  )

  let lambdaMax = 0
  for (let row = 0; row < n; row++) {
    let product = 0
    for (let column = 0; column < n; column++) {
      product += matrix[row]![column]! * weights[column]!
    }
    lambdaMax += product / Math.max(1e-12, weights[row]!)
  }
  lambdaMax /= Math.max(1, n)
  const ci = n > 1 ? (lambdaMax - n) / (n - 1) : 0
  const cr = n > 2 ? ci / Math.max(1e-12, RI[n] ?? 1.49) : 0

  return { weights, lambdaMax, ci, cr, normalized }
}

export interface EntropyResult {
  normalized: number[][]
  entropies: number[]
  weights: number[]
  /** 所有差异系数之和为 0，权重已回退为等权 */
  degenerate: boolean
}

/**
 * 极差归一化 + 信息熵。direction = 1 表示越大越好，-1 表示越小越好。
 */
export function entropyWeights(
  matrix: number[][],
  directions: number[],
): EntropyResult {
  const rows = matrix.length
  const columns = matrix[0]?.length ?? 0
  const normalized: number[][] = Array.from({ length: rows }, () =>
    new Array<number>(columns).fill(0),
  )

  for (let column = 0; column < columns; column++) {
    const values = matrix.map((row) => row[column]!)
    let min = Math.min(...values)
    let max = Math.max(...values)
    if (max - min < 1e-12) {
      min = 0
      max = 1
    }
    for (let row = 0; row < rows; row++) {
      const value = (matrix[row]![column]! - min) / (max - min)
      normalized[row]![column] = directions[column] === -1 ? 1 - value : value
    }
  }

  const k = 1 / Math.log(Math.max(2, rows))
  const entropies: number[] = []
  for (let column = 0; column < columns; column++) {
    const sum = normalized.reduce((total, row) => total + row[column]!, 0)
    if (sum <= 0) {
      entropies.push(1)
      continue
    }
    let entropy = 0
    for (let row = 0; row < rows; row++) {
      const p = normalized[row]![column]! / sum
      if (p > 0) entropy -= p * Math.log(p)
    }
    entropies.push(entropy * k)
  }

  const differences = entropies.map((value) => 1 - value)
  const total = differences.reduce((sum, value) => sum + value, 0)
  const degenerate = total <= 0
  const weights = degenerate
    ? new Array<number>(columns).fill(columns > 0 ? 1 / columns : 0)
    : differences.map((value) => value / total)
  return { normalized, entropies, weights, degenerate }
}

export interface TopsisResult {
  normalized: number[][]
  weighted: number[][]
  idealBest: number[]
  idealWorst: number[]
  dBest: number[]
  dWorst: number[]
  closeness: number[]
  ranking: number[]
  /** 范数为 0 的列下标 */
  degenerateColumns: number[]
  /** 存在退化列或所有候选都无法区分，贴近度已统一为 0.5 */
  degenerate: boolean
}

export function topsis(
  matrix: number[][],
  weights: number[],
  directions: number[],
): TopsisResult {
  const columns = matrix[0]?.length ?? 0
  const norms = new Array<number>(columns).fill(0)
  for (let column = 0; column < columns; column++) {
    norms[column] = Math.sqrt(
      matrix.reduce((sum, row) => sum + row[column]! ** 2, 0),
    )
  }
  const degenerateColumns = norms
    .map((norm, index) => (norm <= 1e-12 ? index : -1))
    .filter((index) => index >= 0)
  const normalized = matrix.map((row) =>
    row.map((value, column) => value / Math.max(1e-12, norms[column]!)),
  )
  const weighted = normalized.map((row) =>
    row.map((value, column) => value * (weights[column] ?? 1)),
  )

  const idealBest: number[] = []
  const idealWorst: number[] = []
  for (let column = 0; column < columns; column++) {
    const values = weighted.map((row) => row[column]!)
    const high = Math.max(...values)
    const low = Math.min(...values)
    const benefit = (directions[column] ?? 1) === 1
    idealBest.push(benefit ? high : low)
    idealWorst.push(benefit ? low : high)
  }

  const dBest: number[] = []
  const dWorst: number[] = []
  for (const row of weighted) {
    dBest.push(
      Math.sqrt(row.reduce((sum, value, column) => sum + (value - idealBest[column]!) ** 2, 0)),
    )
    dWorst.push(
      Math.sqrt(row.reduce((sum, value, column) => sum + (value - idealWorst[column]!) ** 2, 0)),
    )
  }
  const allZeroDistance = dBest.every(
    (value, index) => value + dWorst[index]! <= 1e-12,
  )
  const allColumnsDegenerate = columns > 0 && degenerateColumns.length === columns
  const degenerate = allColumnsDegenerate || allZeroDistance
  const closeness = degenerate
    ? new Array<number>(dBest.length).fill(0.5)
    : dBest.map((value, index) => dWorst[index]! / Math.max(1e-12, value + dWorst[index]!))
  const ranking = degenerate
    ? closeness.map((_, index) => index)
    : closeness
        .map((value, index) => ({ value, index }))
        .sort((a, b) => b.value - a.value)
        .map((item) => item.index)

  return {
    normalized,
    weighted,
    idealBest,
    idealWorst,
    dBest,
    dWorst,
    closeness,
    ranking,
    degenerateColumns,
    degenerate,
  }
}

export const fuzzyLevels = ['很差', '较差', '一般', '较好', '很好']

export function triangularMembership(x: number, center: number, width = 20): number {
  const distance = Math.abs(x - center)
  return Math.max(0, 1 - distance / width)
}

export interface FuzzyResult {
  memberships: number[][]
  aggregated: number[]
  score: number
  level: number
}

export function fuzzyEvaluate(scores: number[], weights: number[]): FuzzyResult {
  const centers = [10, 30, 50, 70, 90]
  const memberships = scores.map((score) =>
    centers.map((center) => triangularMembership(score, center)),
  )
  const aggregated = centers.map((_, levelIndex) =>
    memberships.reduce(
      (sum, row, index) => sum + row[levelIndex]! * (weights[index] ?? 1),
      0,
    ),
  )
  const total = aggregated.reduce((sum, value) => sum + value, 0)
  const normalized = total > 0 ? aggregated.map((value) => value / total) : aggregated
  const score = normalized.reduce((sum, value, index) => sum + value * centers[index]!, 0)
  let level = 0
  normalized.forEach((value, index) => {
    if (value > normalized[level]!) level = index
  })
  return { memberships, aggregated: normalized, score, level }
}
