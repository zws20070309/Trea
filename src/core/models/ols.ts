import { lstsq } from '@/core/math/matrix'
import type { Predictor } from '@/core/types'

export function fitOls(x: number[][], y: number[]): Predictor {
  const design = x.map((row) => [1, ...row])
  const beta = lstsq(design, y)
  if (!beta) {
    throw new Error('设计矩阵秩亏：存在完全共线的特征列，OLS 无法给出唯一解')
  }

  return {
    predict: (row) => {
      let value = beta[0]!
      for (let j = 0; j < row.length; j++) value += beta[j + 1]! * (row[j] ?? 0)
      return value
    },
  }
}
