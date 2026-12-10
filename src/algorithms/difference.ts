export interface CobwebSegment {
  x1: number
  y1: number
  x2: number
  y2: number
}

/** 离散虫口模型：x_{n+1} = r x_n (1 − x_n) */
export function logisticMap(r: number, x: number): number {
  return r * x * (1 - x)
}

export function logisticOrbit(r: number, start: number, steps: number): number[] {
  const values = [start]
  let current = start
  for (let index = 0; index < steps; index++) {
    current = logisticMap(r, current)
    values.push(current)
  }
  return values
}

/** 平衡点：0 与 1 − 1/r（r > 1 时后者落在 (0,1) 内） */
export function logisticFixedPoints(r: number): number[] {
  const points = [0]
  if (r > 1) points.push(1 - 1 / r)
  return points.filter((point) => point >= 0 && point <= 1)
}

export interface FixedPointStability {
  point: number
  derivative: number
  stable: boolean
}

/** 一阶差分方程的稳定性：|f′(x*)| < 1 时稳定 */
export function logisticStability(r: number): FixedPointStability[] {
  return logisticFixedPoints(r).map((point) => {
    const derivative = r * (1 - 2 * point)
    return { point, derivative, stable: Math.abs(derivative) < 1 }
  })
}

/** 蛛网图：在 y=x 与 y=f(x) 之间交替折线的线段集合 */
export function cobwebSegments(r: number, start: number, steps: number): CobwebSegment[] {
  const segments: CobwebSegment[] = []
  let x = start
  for (let index = 0; index < steps; index++) {
    const y = logisticMap(r, x)
    segments.push({ x1: x, y1: x, x2: x, y2: y })
    segments.push({ x1: x, y1: y, x2: y, y2: y })
    x = y
  }
  return segments
}
