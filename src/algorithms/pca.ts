import { mulberry32 } from '@/core/math/prng'

export interface PcaPoint {
  x: number
  y: number
}

export interface PcaResult {
  mean: PcaPoint
  axis1: PcaPoint
  axis2: PcaPoint
  eigenvalues: [number, number]
  explained: number
  projected: number[]
}

export function pca2d(points: PcaPoint[]): PcaResult {
  const n = Math.max(1, points.length)
  const mean = {
    x: points.reduce((sum, point) => sum + point.x, 0) / n,
    y: points.reduce((sum, point) => sum + point.y, 0) / n,
  }
  let covXX = 0
  let covYY = 0
  let covXY = 0
  for (const point of points) {
    const dx = point.x - mean.x
    const dy = point.y - mean.y
    covXX += dx * dx
    covYY += dy * dy
    covXY += dx * dy
  }
  covXX /= n
  covYY /= n
  covXY /= n

  const trace = covXX + covYY
  const determinant = covXX * covYY - covXY * covXY
  const discriminant = Math.sqrt(Math.max(0, (trace * trace) / 4 - determinant))
  const lambda1 = trace / 2 + discriminant
  const lambda2 = trace / 2 - discriminant

  let axis1 = { x: 1, y: 0 }
  if (Math.abs(covXY) > 1e-12 || Math.abs(lambda1 - covXX) > 1e-12) {
    const vx = covXY
    const vy = lambda1 - covXX
    const norm = Math.hypot(vx, vy)
    if (norm > 1e-12) axis1 = { x: vx / norm, y: vy / norm }
  }
  if (axis1.x < 0) {
    axis1 = { x: -axis1.x, y: -axis1.y }
  }
  const axis2 = { x: -axis1.y, y: axis1.x }
  const explained = lambda1 / Math.max(1e-12, lambda1 + lambda2)
  const projected = points.map(
    (point) => (point.x - mean.x) * axis1.x + (point.y - mean.y) * axis1.y,
  )

  return { mean, axis1, axis2, eigenvalues: [lambda1, lambda2], explained, projected }
}

/** 生成带指定相关系数的二维点云 */
export function makePcaPoints(correlation: number, count = 120, seed = 20261213): PcaPoint[] {
  const random = mulberry32(seed)
  const points: PcaPoint[] = []
  for (let index = 0; index < count; index++) {
    const u = random() * 2 - 1
    const v = random() * 2 - 1
    const x = 0.5 + u * 0.24
    const y = 0.5 + u * 0.2 * correlation + v * 0.16 * Math.sqrt(Math.max(0, 1 - correlation * correlation))
    points.push({
      x: Math.max(0.02, Math.min(0.98, x)),
      y: Math.max(0.02, Math.min(0.98, y)),
    })
  }
  return points
}
