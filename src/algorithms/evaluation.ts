export interface AhpResult {
  weights: number[]
  lambdaMax: number
  ci: number
  cr: number
  normalized: number[][]
  /** 本次按阶数查到的 RI；n ≤ 2 或 n > 10 时没有对应值，为 NaN */
  ri: number
}

/** 随机一致性指标 RI，下标为 n−1：3/4/5 阶分别是 0.58/0.90/1.12，10 阶以上不提供 */
const RI = [0, 0, 0.58, 0.9, 1.12, 1.24, 1.32, 1.41, 1.45, 1.49]

/**
 * 列归一化后按行求平均，得到近似权重（只遍历矩阵，O(n²)，不做特征分解）；
 * 再用 (Aw)_i/w_i 的均值估计 λmax，除以按阶数查到的 RI 得到 CR。n ≤ 2 不需要一致性检验。
 */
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
  const ri = n >= 3 && n <= RI.length ? RI[n - 1]! : Number.NaN
  // n ≤ 2 不需要一致性检验，CR 记 0；表外阶数没有 RI 参考值，CR 记 NaN
  const cr = n <= 2 ? 0 : Number.isFinite(ri) ? ci / Math.max(1e-12, ri) : Number.NaN

  return { weights, lambdaMax, ci, cr, normalized, ri }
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

/** 五个评语等级的中心：等距 20，因此相邻三角恰好衔接 */
export const fuzzyCenters = [10, 30, 50, 70, 90]
export const fuzzyWidth = 20

/**
 * 肩形隶属函数：分数越高越好，所以最低档在 0–10 饱和、最高档在 90–100 饱和，
 * 中间三档是对称三角。宽度等于中心间距，同一分数对五档的隶属度之和恒为 1，
 * 端点不会再因为行和不足 1 而被归一化削弱。
 */
export function fuzzyMembership(score: number, levelIndex: number): number {
  const center = fuzzyCenters[levelIndex]
  if (center === undefined) return 0
  if (levelIndex === 0) {
    return score <= center ? 1 : Math.max(0, 1 - (score - center) / fuzzyWidth)
  }
  if (levelIndex === fuzzyCenters.length - 1) {
    return score >= center ? 1 : Math.max(0, 1 - (center - score) / fuzzyWidth)
  }
  return Math.max(0, 1 - Math.abs(score - center) / fuzzyWidth)
}

export function fuzzyMemberships(score: number): number[] {
  return fuzzyCenters.map((_, levelIndex) => fuzzyMembership(score, levelIndex))
}

export interface FuzzyResult {
  memberships: number[][]
  aggregated: number[]
  score: number
  level: number
}

export function fuzzyEvaluate(scores: number[], weights: number[]): FuzzyResult {
  const memberships = scores.map((score) => fuzzyMemberships(score))
  // 各因素先在自己这一行归一，再按权重合成，避免某一因素的量纲或饱和影响其他因素
  const rows = memberships.map((row) => {
    const sum = row.reduce((total, value) => total + value, 0)
    return sum > 0 ? row.map((value) => value / sum) : row
  })
  const aggregated = fuzzyCenters.map((_, levelIndex) =>
    rows.reduce(
      (sum, row, index) => sum + row[levelIndex]! * (weights[index] ?? 1),
      0,
    ),
  )
  const total = aggregated.reduce((sum, value) => sum + value, 0)
  const normalized = total > 0 ? aggregated.map((value) => value / total) : aggregated
  const score = normalized.reduce((sum, value, index) => sum + value * fuzzyCenters[index]!, 0)
  let level = 0
  normalized.forEach((value, index) => {
    if (value > normalized[level]!) level = index
  })
  return { memberships, aggregated: normalized, score, level }
}
