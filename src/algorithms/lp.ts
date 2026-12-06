import type { Point } from './tsp'

export interface LinearConstraint {
  a: number
  b: number
  c: number
}

function intersect(first: LinearConstraint, second: LinearConstraint): Point | null {
  const determinant = first.a * second.b - second.a * first.b
  if (Math.abs(determinant) < 1e-12) return null
  return {
    x: (first.c * second.b - second.c * first.b) / determinant,
    y: (first.a * second.c - second.a * first.c) / determinant,
  }
}

function feasible(point: Point, constraints: LinearConstraint[]): boolean {
  if (point.x < -1e-9 || point.y < -1e-9) return false
  return constraints.every(
    (constraint) => constraint.a * point.x + constraint.b * point.y <= constraint.c + 1e-9,
  )
}

export interface LpResult {
  vertices: Point[]
  best: Point | null
  bestValue: number
}

/** 两变量线性规划：枚举约束边界交点，筛选可行顶点，再代入目标函数 */
export function solveTwoVariableLp(
  objective: { c1: number; c2: number },
  constraints: LinearConstraint[],
): LpResult {
  const lines: LinearConstraint[] = [
    ...constraints,
    { a: 1, b: 0, c: 0 },
    { a: 0, b: 1, c: 0 },
  ]
  const vertices: Point[] = []
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const point = intersect(lines[i]!, lines[j]!)
      if (!point) continue
      if (!feasible(point, constraints)) continue
      if (
        vertices.some(
          (existing) => Math.abs(existing.x - point.x) < 1e-7 && Math.abs(existing.y - point.y) < 1e-7,
        )
      ) {
        continue
      }
      vertices.push(point)
    }
  }

  let best: Point | null = null
  let bestValue = -Infinity
  for (const vertex of vertices) {
    const value = objective.c1 * vertex.x + objective.c2 * vertex.y
    if (value > bestValue) {
      bestValue = value
      best = vertex
    }
  }
  return { vertices, best, bestValue }
}
