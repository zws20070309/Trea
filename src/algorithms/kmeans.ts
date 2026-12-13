import { mulberry32 } from '@/core/math/prng'
import type { Point } from './tsp'

export interface KmeansResult {
  labels: number[]
  centroids: Point[]
  inertia: number
  moved: number
}

export function kmeansPlusPlus(points: Point[], k: number, seed: number): Point[] {
  const random = mulberry32(seed)
  if (points.length === 0) return []
  const centroids: Point[] = [{ ...points[Math.floor(random() * points.length)]! }]
  while (centroids.length < k) {
    const distances = points.map((point) =>
      Math.min(
        ...centroids.map((centroid) => (point.x - centroid.x) ** 2 + (point.y - centroid.y) ** 2),
      ),
    )
    const total = distances.reduce((sum, value) => sum + value, 0)
    if (total <= 0) {
      centroids.push({ ...points[Math.floor(random() * points.length)]! })
      continue
    }
    let target = random() * total
    let index = 0
    for (; index < distances.length; index++) {
      target -= distances[index]!
      if (target <= 0) break
    }
    centroids.push({ ...points[Math.min(index, points.length - 1)]! })
  }
  return centroids
}

export function assignPoints(
  points: Point[],
  centroids: Point[],
): { labels: number[]; inertia: number; counts: number[] } {
  const labels: number[] = []
  const counts = new Array<number>(centroids.length).fill(0)
  let inertia = 0
  for (const point of points) {
    let best = 0
    let bestDistance = Infinity
    centroids.forEach((centroid, index) => {
      const distance = (point.x - centroid.x) ** 2 + (point.y - centroid.y) ** 2
      if (distance < bestDistance) {
        bestDistance = distance
        best = index
      }
    })
    labels.push(best)
    counts[best]!++
    inertia += bestDistance
  }
  return { labels, inertia, counts }
}

export function moveCentroids(
  points: Point[],
  labels: number[],
  centroids: Point[],
): { centroids: Point[]; moved: number } {
  const sums = centroids.map(() => ({ x: 0, y: 0 }))
  const counts = new Array<number>(centroids.length).fill(0)
  points.forEach((point, index) => {
    const label = labels[index] ?? 0
    counts[label]!++
    sums[label]!.x += point.x
    sums[label]!.y += point.y
  })

  const next = centroids.map((centroid, index) => {
    const count = counts[index]!
    if (count === 0) return { ...centroid }
    return { x: sums[index]!.x / count, y: sums[index]!.y / count }
  })

  let moved = 0
  next.forEach((centroid, index) => {
    moved += Math.hypot(centroid.x - centroids[index]!.x, centroid.y - centroids[index]!.y)
  })
  return { centroids: next, moved }
}

export function kmeansStep(points: Point[], centroids: Point[]): KmeansResult {
  const assigned = assignPoints(points, centroids)
  const movedResult = moveCentroids(points, assigned.labels, centroids)
  return {
    labels: assigned.labels,
    centroids: movedResult.centroids,
    inertia: assigned.inertia,
    moved: movedResult.moved,
  }
}

export interface KmeansRun {
  centroids: Point[]
  labels: number[]
  inertia: number
  rounds: number
}

/**
 * 从给定的初始化种子出发，反复「归队—搬家」直到中心几乎不动。
 * 用来比较不同初始化最终停在哪个局部最优，不参与动画推进。
 */
export function runKmeans(
  points: Point[],
  k: number,
  seed: number,
  maxIterations = 60,
): KmeansRun {
  let centroids = kmeansPlusPlus(points, k, seed)
  let moved = Infinity
  let rounds = 0
  while (rounds < maxIterations && moved > 1e-6) {
    const assigned = assignPoints(points, centroids)
    const next = moveCentroids(points, assigned.labels, centroids)
    centroids = next.centroids
    moved = next.moved
    rounds++
  }
  const final = assignPoints(points, centroids)
  return {
    centroids,
    labels: final.labels,
    inertia: final.inertia,
    rounds,
  }
}

export function makeBlobs(
  centers: Point[],
  perCenter: number,
  spread: number,
  seed: number,
): Point[] {
  const random = mulberry32(seed)
  const points: Point[] = []
  for (const center of centers) {
    for (let index = 0; index < perCenter; index++) {
      const angle = random() * Math.PI * 2
      const radius = Math.sqrt(random()) * spread
      points.push({
        x: center.x + Math.cos(angle) * radius,
        y: center.y + Math.sin(angle) * radius,
      })
    }
  }
  return points
}
