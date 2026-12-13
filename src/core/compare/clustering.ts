import { dbscan } from '@/algorithms/dbscan'
import { hierarchicalMerge, labelsAfterMerges } from '@/algorithms/hierarchical'
import { kmeansPlusPlus, kmeansStep } from '@/algorithms/kmeans'
import type { Point } from '@/algorithms/tsp'
import type { BenchmarkDataset, ClusterPayload } from '@/data/benchmarks'
import type { CompareOutcome, CompareRow } from './types'
import { ROW_COLORS } from './optimization'

interface ClusterRun {
  id: string
  name: string
  labels: number[]
  clusters: number
  noise: number
  /** null = 轮廓系数不适用（有效簇不足两个或全部为噪声） */
  silhouette: number | null
  /** 每个样本的轮廓系数；噪声点与单点簇没有定义，记 NaN，画图时在该处断开 */
  profile: number[]
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/**
 * 逐样本轮廓系数：只统计非噪声点，簇内越紧、簇间越远越接近 1。
 * 噪声点与单点簇没有定义的分数，profile 里保留 NaN（横坐标不删），
 * 平均值与 silhouetteScore 完全一致；有效簇不足两个时平均值为 null。
 */
function silhouetteProfile(
  points: Point[],
  labels: number[],
): { profile: number[]; average: number | null } {
  const profile = new Array<number>(labels.length).fill(Number.NaN)
  const valid = labels.map((label, index) => (label >= 0 ? index : -1)).filter((index) => index >= 0)
  if (valid.length < 3) return { profile, average: null }
  const groups = new Map<number, number[]>()
  for (const index of valid) {
    const label = labels[index]!
    const list = groups.get(label) ?? []
    list.push(index)
    groups.set(label, list)
  }
  if (groups.size < 2) return { profile, average: null }

  let total = 0
  for (const index of valid) {
    const own = groups.get(labels[index]!)!
    if (own.length < 2) continue
    let inside = 0
    for (const other of own) {
      if (other !== index) inside += distance(points[index]!, points[other]!)
    }
    const a = inside / (own.length - 1)
    let b = Infinity
    for (const [label, members] of groups) {
      if (label === labels[index]) continue
      let sum = 0
      for (const other of members) sum += distance(points[index]!, points[other]!)
      b = Math.min(b, sum / members.length)
    }
    const score = (b - a) / Math.max(a, b, 1e-9)
    profile[index] = score
    total += score
  }
  return { profile, average: total / valid.length }
}

/**
 * 轮廓系数：只统计非噪声点，簇内越紧、簇间越远越接近 1。
 * 有效簇不足两个（含全部为噪声）时返回 null：这种情况没有可比较的簇间距离，
 * 记作 0 会被误读成「聚类质量差」，因此调用方必须显示「轮廓系数不适用」。
 */
export function silhouetteScore(points: Point[], labels: number[]): number | null {
  return silhouetteProfile(points, labels).average
}

function summarize(labels: number[]): { clusters: number; noise: number } {
  const set = new Set<number>()
  let noise = 0
  for (const label of labels) {
    if (label < 0) noise += 1
    else set.add(label)
  }
  return { clusters: set.size, noise }
}

/** 参考算法的簇编号 → 身份编号（按簇编号升序，0 起）；噪声 -1 不参与 */
export function referenceIdentities(labels: number[]): Map<number, number> {
  const unique = [...new Set(labels.filter((label) => label >= 0))].sort((a, b) => a - b)
  return new Map(unique.map((label, index) => [label, index]))
}

export interface ClusterMatch {
  /** 本算法的簇编号 → 身份编号；噪声 -1 → -1 */
  identityByLabel: Map<number, number>
  /** 每个样本的身份编号，-1 表示噪声 */
  identities: number[]
  /** 与参考算法共享身份的簇数 */
  matched: number
  /** 参考算法里没有对应簇、需要新标识的簇数 */
  unaligned: number
}

/**
 * 跨算法的簇编号没有固定含义：按「最大重叠」把本算法的簇逐个匹配到参考算法的簇。
 * 每次取重叠样本最多的（参考簇, 本簇）组合，两边都未被占用时才建立对应关系；
 * 剩余簇沿用新的身份编号（不会与参考算法的身份撞色），噪声统一保持 -1。
 */
export function matchClusterIdentities(
  referenceLabels: number[],
  labels: number[],
): ClusterMatch {
  const reference = referenceIdentities(referenceLabels)
  const overlap = new Map<number, Map<number, number>>()
  for (let index = 0; index < labels.length; index++) {
    const label = labels[index]!
    const refLabel = referenceLabels[index]
    if (label < 0 || refLabel === undefined || refLabel < 0) continue
    const refIdentity = reference.get(refLabel)
    if (refIdentity === undefined) continue
    const row = overlap.get(label) ?? new Map<number, number>()
    row.set(refIdentity, (row.get(refIdentity) ?? 0) + 1)
    overlap.set(label, row)
  }

  const pairs: { label: number; refIdentity: number; count: number }[] = []
  for (const [label, row] of overlap) {
    for (const [refIdentity, count] of row) pairs.push({ label, refIdentity, count })
  }
  pairs.sort((a, b) => b.count - a.count || a.refIdentity - b.refIdentity || a.label - b.label)

  const identityByLabel = new Map<number, number>()
  const taken = new Set<number>()
  for (const pair of pairs) {
    if (identityByLabel.has(pair.label) || taken.has(pair.refIdentity)) continue
    identityByLabel.set(pair.label, pair.refIdentity)
    taken.add(pair.refIdentity)
  }

  let nextIdentity = reference.size
  const ownLabels = [...new Set(labels.filter((label) => label >= 0))].sort((a, b) => a - b)
  for (const label of ownLabels) {
    if (identityByLabel.has(label)) continue
    identityByLabel.set(label, nextIdentity)
    nextIdentity += 1
  }

  return {
    identityByLabel,
    identities: labels.map((label) => (label >= 0 ? identityByLabel.get(label)! : -1)),
    matched: taken.size,
    unaligned: nextIdentity - reference.size,
  }
}

export interface OverlapGroup {
  /** 坐标键：完全相同的坐标归为同一组 */
  key: string
  x: number
  y: number
  /** 该坐标上的样本序号（0 起） */
  members: number[]
}

/**
 * 完全相同的坐标合并成一组，用于画外圈与数量标注。
 * 分组只读原始坐标，不改动坐标本身，也不参与任何指标计算。
 */
export function groupOverlappingPoints(points: Point[]): OverlapGroup[] {
  const groups = new Map<string, OverlapGroup>()
  points.forEach((point, index) => {
    const key = `${point.x}|${point.y}`
    const group = groups.get(key)
    if (group) group.members.push(index)
    else groups.set(key, { key, x: point.x, y: point.y, members: [index] })
  })
  return [...groups.values()]
}

function runKmeans(points: Point[], seed: number): ClusterRun {
  let centroids = kmeansPlusPlus(points, 3, seed)
  let labels: number[] = []
  for (let i = 0; i < 60; i++) {
    const result = kmeansStep(points, centroids)
    labels = result.labels
    centroids = result.centroids
    if (result.moved < 1e-6) break
  }
  const info = summarize(labels)
  const shape = silhouetteProfile(points, labels)
  return {
    id: 'kmeans',
    name: 'K-means',
    labels,
    clusters: info.clusters,
    noise: 0,
    silhouette: shape.average,
    profile: shape.profile,
  }
}

function runDbscan(points: Point[]): ClusterRun {
  const result = dbscan(points, 0.07, 4)
  const info = summarize(result.labels)
  const shape = silhouetteProfile(points, result.labels)
  return {
    id: 'dbscan',
    name: 'DBSCAN',
    labels: result.labels,
    clusters: info.clusters,
    noise: info.noise,
    silhouette: shape.average,
    profile: shape.profile,
  }
}

function runHierarchical(points: Point[]): ClusterRun {
  const { merges } = hierarchicalMerge(points, 'average')
  const target = Math.max(2, points.length - 3)
  const labels = labelsAfterMerges(points.length, merges, target)
  const info = summarize(labels)
  const shape = silhouetteProfile(points, labels)
  return {
    id: 'hierarchical',
    name: '层次聚类',
    labels,
    clusters: info.clusters,
    noise: 0,
    silhouette: shape.average,
    profile: shape.profile,
  }
}

export function runClustering(
  dataset: BenchmarkDataset,
  algorithmIds: string[],
  seed: number,
): CompareOutcome {
  const payload = dataset.payload as ClusterPayload
  const points = payload.points
  const runs: ClusterRun[] = []
  for (const id of algorithmIds) {
    if (id === 'kmeans') runs.push(runKmeans(points, seed))
    else if (id === 'dbscan') runs.push(runDbscan(points))
    else if (id === 'hierarchical') runs.push(runHierarchical(points))
  }

  /** 不适用（null）的排在最后：没有分数就不参与「最高」的比较 */
  const sorted = [...runs].sort((a, b) => (b.silhouette ?? -Infinity) - (a.silhouette ?? -Infinity))
  const colorFor = (id: string): string => {
    const index = dataset.algorithms.findIndex((algorithm) => algorithm.id === id)
    return ROW_COLORS[Math.max(0, index) % ROW_COLORS.length]!
  }
  const rows: CompareRow[] = sorted.map((run, index) => ({
    id: run.id,
    name: run.name,
    // 不适用就没有名次：不能把「算不出来」当成一个分数去排队
    rank: run.silhouette === null ? undefined : index + 1,
    colorVar: colorFor(run.id),
    // 0 是合法分数，不能拿来代替「算不出来」
    cells: [
      run.silhouette === null ? '轮廓系数不适用' : run.silhouette.toFixed(3),
      String(run.clusters),
      String(run.noise),
    ],
  }))

  const best = sorted.find((run) => run.silhouette !== null)
  const dbscanRun = runs.find((run) => run.id === 'dbscan')
  const summary = best
    ? `在 Iris 的 150 个花瓣样本上，${best.name} 的轮廓系数最高（${best.silhouette!.toFixed(3)}）。${
        dbscanRun
          ? `本次选中的 DBSCAN 识别出 ${dbscanRun.clusters} 个簇、${dbscanRun.noise} 个噪声点。`
          : ''
      }`
    : runs.length > 0
      ? '本次选中的算法都没有两个以上有效簇（或全部为噪声），轮廓系数不适用，无法按轮廓系数排名。'
      : '请选择至少两个聚类算法。'

  const notes = [
    '轮廓系数在全部非噪声点上取平均，越接近 1 说明簇内越紧、簇间越远；噪声点不参与计算。',
    '有效簇不足两个或全部为噪声时没有簇间距离可比，轮廓系数不适用（表格显示「轮廓系数不适用」），不记作 0。',
    'K-means 必须把所有点归入某一簇；DBSCAN 允许把低密度点标为噪声；层次聚类不依赖随机初始化。',
    '各算法的簇编号由算法自身生成，跨算法没有固定含义；散点图按「与参考算法的最大重叠」把簇对齐到同一颜色与标记。',
    '数据为 UCI Iris 的花瓣长/宽两维，versicolor 与 virginica 本身就有重叠，任何方法都无法完全分开。',
  ]
  if (dbscanRun && dbscanRun.clusters < 2) {
    notes.push('DBSCAN 在本次参数下只有 0 或 1 个簇：轮廓系数不适用，这不代表聚类有效。')
  }

  /** 聚类没有自然顺序：横坐标只是样本在数据集里的原始序号，缺测样本保留自己的序号 */
  const sampleXs = points.map((_, index) => index + 1)
  const series = runs.map((run) => ({
    name: run.name,
    points: run.profile,
    colorVar: colorFor(run.id),
    x: sampleXs,
  }))
  if (series.length > 0) {
    notes.push(
      '折线图按样本序号给出逐样本轮廓系数：噪声点与单点簇没有定义，曲线在该处断开；图例名次按各曲线的最小记录值排序，用于定位最差样本，簇间质量仍以表格的平均轮廓系数为准。',
    )
  }

  return {
    summary,
    columns: ['轮廓系数', '簇数', '噪声点'],
    rows,
    chart:
      series.length > 0
        ? { xLabel: '样本序号', yLabel: '样本轮廓系数', series }
        : undefined,
    scatter: {
      points,
      panels: runs.map((run) => ({
        name: run.name,
        labels: run.labels,
        colorVar: colorFor(run.id),
      })),
    },
    notes,
  }
}
