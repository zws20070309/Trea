export interface SamplePoint {
  x: number
  y: number
}

export function rungePoints(count: number): SamplePoint[] {
  return Array.from({ length: count }, (_, index) => {
    const x = -1 + (2 * index) / Math.max(1, count - 1)
    return { x, y: 1 / (1 + 25 * x * x) }
  })
}

export function linearInterpolate(points: SamplePoint[], x: number): number {
  if (points.length === 0) return 0
  if (x <= points[0]!.x) return points[0]!.y
  if (x >= points[points.length - 1]!.x) return points[points.length - 1]!.y
  for (let index = 1; index < points.length; index++) {
    const left = points[index - 1]!
    const right = points[index]!
    if (x <= right.x) {
      const ratio = (x - left.x) / Math.max(1e-12, right.x - left.x)
      return left.y + (right.y - left.y) * ratio
    }
  }
  return points[points.length - 1]!.y
}

export function lagrange(points: SamplePoint[], x: number): number {
  let total = 0
  for (let i = 0; i < points.length; i++) {
    let term = points[i]!.y
    for (let j = 0; j < points.length; j++) {
      if (i === j) continue
      const delta = points[i]!.x - points[j]!.x
      term *= (x - points[j]!.x) / (Math.abs(delta) < 1e-12 ? 1e-12 : delta)
    }
    total += term
  }
  return total
}
