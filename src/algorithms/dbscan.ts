import type { Point } from './tsp'

export type DbscanEventType = 'core' | 'border' | 'noise' | 'merge'

export interface DbscanEvent {
  point: number
  label: number
  type: DbscanEventType
}

export interface DbscanResult {
  labels: number[]
  core: boolean[]
  events: DbscanEvent[]
  clusters: number
}

export function dbscan(points: Point[], eps: number, minPts: number): DbscanResult {
  const labels = new Array<number>(points.length).fill(-2) // -2 未访问，-1 噪声
  const core = new Array<boolean>(points.length).fill(false)
  const events: DbscanEvent[] = []
  let cluster = 0

  const neighborsOf = (index: number): number[] => {
    const result: number[] = []
    points.forEach((point, other) => {
      const distance = Math.hypot(point.x - points[index]!.x, point.y - points[index]!.y)
      if (distance <= eps) result.push(other)
    })
    return result
  }

  for (let start = 0; start < points.length; start++) {
    if (labels[start] !== -2) continue
    const neighbors = neighborsOf(start)
    if (neighbors.length < minPts) {
      labels[start] = -1
      events.push({ point: start, label: -1, type: 'noise' })
      continue
    }

    core[start] = true
    labels[start] = cluster
    events.push({ point: start, label: cluster, type: 'core' })
    const queue = [...neighbors]

    for (let cursor = 0; cursor < queue.length; cursor++) {
      const index = queue[cursor]!
      if (labels[index] === -1) {
        labels[index] = cluster
        events.push({ point: index, label: cluster, type: 'merge' })
        continue
      }
      if (labels[index] !== -2) continue
      const local = neighborsOf(index)
      labels[index] = cluster
      if (local.length >= minPts) {
        core[index] = true
        events.push({ point: index, label: cluster, type: 'core' })
        for (const neighbor of local) {
          if (labels[neighbor] === -2 || labels[neighbor] === -1) queue.push(neighbor)
        }
      } else {
        events.push({ point: index, label: cluster, type: 'border' })
      }
    }
    cluster++
  }

  return { labels, core, events, clusters: cluster }
}
