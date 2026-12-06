import type { Point } from './tsp'

export type Linkage = 'single' | 'average' | 'complete'

export interface Merge {
  left: number
  right: number
  height: number
  members: number[]
}

export interface HierarchicalResult {
  merges: Merge[]
  order: number[]
}

function clusterDistance(
  a: number[],
  b: number[],
  points: Point[],
  linkage: Linkage,
): number {
  const values: number[] = []
  for (const i of a) {
    for (const j of b) {
      values.push(Math.hypot(points[i]!.x - points[j]!.x, points[i]!.y - points[j]!.y))
    }
  }
  if (linkage === 'single') return Math.min(...values)
  if (linkage === 'complete') return Math.max(...values)
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
}

/** 自底向上凝聚聚类，返回 n−1 次合并；节点 id：叶子 0…n−1，内部节点 n… */
export function hierarchicalMerge(points: Point[], linkage: Linkage): HierarchicalResult {
  const n = points.length
  const clusters = points.map((_, index) => ({
    id: index,
    members: [index],
  }))
  const merges: Merge[] = []
  let nextId = n

  while (clusters.length > 1) {
    let bestI = 0
    let bestJ = 1
    let bestDistance = Infinity
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const distance = clusterDistance(
          clusters[i]!.members,
          clusters[j]!.members,
          points,
          linkage,
        )
        if (distance < bestDistance) {
          bestDistance = distance
          bestI = i
          bestJ = j
        }
      }
    }
    const left = clusters[bestI]!
    const right = clusters[bestJ]!
    const members = [...left.members, ...right.members]
    merges.push({
      left: left.id,
      right: right.id,
      height: bestDistance,
      members,
    })
    clusters.splice(bestJ, 1)
    clusters.splice(bestI, 1)
    clusters.push({ id: nextId++, members })
  }

  return { merges, order: points.map((_, index) => index) }
}

/** 在给定合并次数下，每个样本的簇标签 */
export function labelsAfterMerges(pointCount: number, merges: Merge[], count: number): number[] {
  const parent = Array.from({ length: pointCount }, (_, index) => index)
  const find = (value: number): number => {
    while (parent[value] !== value) {
      parent[value] = parent[parent[value]!]!
      value = parent[value]!
    }
    return value
  }
  for (let index = 0; index < Math.min(count, merges.length); index++) {
    const merge = merges[index]!
    const left = merge.members[0]!
    const right = merge.members.find((member) => find(member) !== find(left)) ?? merge.members[0]!
    const a = find(left)
    const b = find(right)
    if (a !== b) parent[b] = a
  }
  return Array.from({ length: pointCount }, (_, index) => {
    const root = find(index)
    let label = 0
    for (let candidate = 0; candidate < pointCount; candidate++) {
      if (find(candidate) === root) {
        label = candidate
        break
      }
    }
    return label
  })
}
