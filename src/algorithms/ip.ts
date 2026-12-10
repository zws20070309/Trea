import type { Point } from './tsp'
import { solveTwoVariableLp, type LinearConstraint } from './lp'

export interface IntegerPoint extends Point {
  value: number
}

export interface IpModel {
  objective: { c1: number; c2: number }
  constraints: LinearConstraint[]
  maxValue: number
}

export interface IpSolution {
  /** 去掉整数约束后的线性规划松弛 */
  lp: ReturnType<typeof solveTwoVariableLp>
  /** 可行域内的全部整数格点 */
  integerPoints: IntegerPoint[]
  best: IntegerPoint | null
}

/** 教材里常见的两变量整数规划小例子：松弛解是分数，取整会错过最优整数解 */
export const sampleIpModel: IpModel = {
  objective: { c1: 3, c2: 2 },
  constraints: [
    { a: 1, b: 2, c: 7 },
    { a: 2, b: 1, c: 7 },
  ],
  maxValue: 7,
}

export function solveIntegerLp(model: IpModel): IpSolution {
  const { objective, constraints, maxValue } = model
  const integerPoints: IntegerPoint[] = []
  for (let x = 0; x <= maxValue; x++) {
    for (let y = 0; y <= maxValue; y++) {
      const feasible = constraints.every(
        (constraint) => constraint.a * x + constraint.b * y <= constraint.c + 1e-9,
      )
      if (feasible) {
        integerPoints.push({ x, y, value: objective.c1 * x + objective.c2 * y })
      }
    }
  }

  let best: IntegerPoint | null = null
  for (const point of integerPoints) {
    if (!best || point.value > best.value) best = point
  }

  return {
    lp: solveTwoVariableLp(objective, constraints),
    integerPoints,
    best,
  }
}
