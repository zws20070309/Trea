import { mulberry32 } from '@/core/math/prng'

export interface Point {
  x: number
  y: number
}

export function distanceMatrix(cities: Point[]): number[][] {
  return cities.map((a) =>
    cities.map((b) => Math.hypot(a.x - b.x, a.y - b.y)),
  )
}

export function tourLength(tour: number[], dist: number[][]): number {
  if (tour.length <= 1) return 0
  let total = 0
  for (let i = 0; i < tour.length; i++) {
    const from = tour[i]!
    const to = tour[(i + 1) % tour.length]!
    total += dist[from]![to]!
  }
  return total
}

export function nearestNeighborTour(dist: number[][], start = 0): number[] {
  const n = dist.length
  const visited = new Array<boolean>(n).fill(false)
  const tour = [start]
  visited[start] = true
  let current = start
  for (let step = 1; step < n; step++) {
    let best = -1
    let bestDistance = Infinity
    for (let next = 0; next < n; next++) {
      if (visited[next]) continue
      const value = dist[current]![next]!
      if (value < bestDistance) {
        bestDistance = value
        best = next
      }
    }
    if (best < 0) break
    visited[best] = true
    tour.push(best)
    current = best
  }
  return tour
}

/** 生成一组确定性的城市坐标，范围在 0…1 的归一化平面内 */
export function makeCities(count: number, seed: number): Point[] {
  const random = mulberry32(seed)
  const cities: Point[] = []
  let guard = 0
  while (cities.length < count && guard < count * 200) {
    guard++
    const point = { x: 0.08 + random() * 0.84, y: 0.1 + random() * 0.8 }
    const tooClose = cities.some((city) => Math.hypot(city.x - point.x, city.y - point.y) < 0.075)
    if (!tooClose) cities.push(point)
  }
  return cities
}

export function twoOpt(tour: number[], dist: number[][], maxPasses = 40): number[] {
  const result = [...tour]
  const n = result.length
  let improved = true
  let passes = 0
  while (improved && passes < maxPasses) {
    improved = false
    passes++
    for (let i = 0; i < n - 2; i++) {
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue
        const a = result[i]!
        const b = result[(i + 1) % n]!
        const c = result[j]!
        const d = result[(j + 1) % n]!
        const before = dist[a]![b]! + dist[c]![d]!
        const after = dist[a]![c]! + dist[b]![d]!
        if (after + 1e-12 < before) {
          const segment = result.slice(i + 1, j + 1).reverse()
          result.splice(i + 1, segment.length, ...segment)
          improved = true
        }
      }
    }
  }
  return result
}
