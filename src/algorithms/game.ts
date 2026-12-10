export interface SaddlePoint {
  row: number
  column: number
}

export interface MatrixGameResult {
  /** 每一行的最小值（局中人甲的最坏结果） */
  rowMin: number[]
  /** 每一列的最大值（局中人乙的最坏结果） */
  columnMax: number[]
  maximin: number
  minimax: number
  saddle: SaddlePoint | null
  value: number
}

/** 二人有限零和对策：行玩家求最大最小，列玩家求最小最大 */
export function analyzeMatrixGame(matrix: number[][]): MatrixGameResult {
  const rows = matrix.length
  const columns = matrix[0]?.length ?? 0
  const rowMin = matrix.map((row) => Math.min(...row))
  const columnMax = Array.from({ length: columns }, (_, column) =>
    Math.max(...matrix.map((row) => row[column] ?? Number.NEGATIVE_INFINITY)),
  )
  const maximin = rowMin.length ? Math.max(...rowMin) : 0
  const minimax = columnMax.length ? Math.min(...columnMax) : 0

  let saddle: SaddlePoint | null = null
  if (Math.abs(maximin - minimax) < 1e-9) {
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const value = matrix[row]![column]!
        // 鞍点必须同时是该行最小、该列最大，不能只值等于 maximin
        if (
          Math.abs(value - rowMin[row]!) < 1e-9 &&
          Math.abs(value - columnMax[column]!) < 1e-9
        ) {
          saddle = { row, column }
          break
        }
      }
      if (saddle) break
    }
  }

  return {
    rowMin,
    columnMax,
    maximin,
    minimax,
    saddle,
    value: maximin,
  }
}

/** 带鞍点的支付矩阵：行玩家选第 3 行、列玩家选第 2 列 */
export const saddleGameMatrix: number[][] = [
  [3, 2, 5],
  [2, 1, 3],
  [4, 3, 6],
]

/** 无鞍点的「猜硬币」：纯策略下只有混合策略解 */
export const noSaddleGameMatrix: number[][] = [
  [1, -1],
  [-1, 1],
]
