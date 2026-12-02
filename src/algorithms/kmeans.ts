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
