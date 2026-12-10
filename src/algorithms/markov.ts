export type ProbabilityVector = number[]
export type TransitionMatrix = number[][]

/** 一步转移：π' = πP */
export function markovStep(pi: ProbabilityVector, matrix: TransitionMatrix): ProbabilityVector {
  const size = matrix.length
  const next = new Array<number>(size).fill(0)
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      next[column]! += (pi[row] ?? 0) * (matrix[row]?.[column] ?? 0)
    }
  }
  return next
}

export function simulateMarkov(
  matrix: TransitionMatrix,
  initial: ProbabilityVector,
  steps: number,
): ProbabilityVector[] {
  const trace: ProbabilityVector[] = [initial.slice()]
  let current = initial.slice()
  for (let step = 0; step < steps; step++) {
    current = markovStep(current, matrix)
    trace.push(current)
  }
  return trace
}

/** 幂迭代求平稳分布：π = πP，Σπ = 1 */
export function stationaryDistribution(matrix: TransitionMatrix): ProbabilityVector {
  const size = matrix.length
  let current = new Array<number>(size).fill(1 / Math.max(1, size))
  for (let iteration = 0; iteration < 600; iteration++) {
    const next = markovStep(current, matrix)
    let difference = 0
    for (let index = 0; index < size; index++) {
      difference += Math.abs((next[index] ?? 0) - (current[index] ?? 0))
    }
    current = next
    if (difference < 1e-12) break
  }
  const total = current.reduce((sum, value) => sum + value, 0)
  return current.map((value) => value / Math.max(1e-12, total))
}

/** 三状态市场占有率的示例：A、B、C 三种产品的顾客流动 */
export const sampleTransition: TransitionMatrix = [
  [0.7, 0.2, 0.1],
  [0.3, 0.5, 0.2],
  [0.2, 0.3, 0.5],
]

export const markovStates = ['A 型', 'B 型', 'C 型']
