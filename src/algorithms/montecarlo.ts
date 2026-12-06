import { mulberry32 } from '@/core/math/prng'

export interface SamplePoint {
  x: number
  y: number
  inside: boolean
}

export function monteCarloPi(total: number, seed: number): { points: SamplePoint[]; estimate: number } {
  const random = mulberry32(seed)
  const points: SamplePoint[] = []
  let inside = 0
  for (let index = 0; index < total; index++) {
    const x = random()
    const y = random()
    const isInside = x * x + y * y <= 1
    if (isInside) inside++
    points.push({ x, y, inside: isInside })
  }
  return { points, estimate: (4 * inside) / Math.max(1, total) }
}
