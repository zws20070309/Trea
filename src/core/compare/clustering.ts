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
  silhouette: number
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** 轮廓系数：只统计非噪声点，簇内越紧、簇间越远越接近 1 */
function silhouette(points: Point[], labels: number[]): number {
  const valid = labels.map((label, index) => (label >= 0 ? index : -1)).filter((index) => index >= 0)
  if (valid.length < 3) return 0
  const groups = new Map<number, number[]>()
  for (const index of valid) {
    const label = labels[index]!
    const list = groups.get(label) ?? []
    list.push(index)
    groups.set(label, list)
  }
  if (groups.size < 2) return 0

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
    total += (b - a) / Math.max(a, b, 1e-9)
  }
  return total / valid.length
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
  return {
    id: 'kmeans',
    name: 'K-means',
    labels,
    clusters: info.clusters,
    noise: 0,
    silhouette: silhouette(points, labels),
  }
}

function runDbscan(points: Point[]): ClusterRun {
  const result = dbscan(points, 0.07, 4)
  const info = summarize(result.labels)
  return {
    id: 'dbscan',
    name: 'DBSCAN',
    labels: result.labels,
    clusters: info.clusters,
    noise: info.noise,
    silhouette: silhouette(points, result.labels),
  }
}

function runHierarchical(points: Point[]): ClusterRun {
  const { merges } = hierarchicalMerge(points, 'average')
  const target = Math.max(2, points.length - 3)
  const labels = labelsAfterMerges(points.length, merges, target)
  const info = summarize(labels)
  return {
    id: 'hierarchical',
    name: '层次聚类',
    labels,
    clusters: info.clusters,
    noise: 0,
    silhouette: silhouette(points, labels),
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

  const sorted = [...runs].sort((a, b) => b.silhouette - a.silhouette)
  const colorFor = (id: string): string => {
    const index = dataset.algorithms.findIndex((algorithm) => algorithm.id === id)
    return ROW_COLORS[Math.max(0, index) % ROW_COLORS.length]!
  }
  const rows: CompareRow[] = sorted.map((run, index) => ({
    id: run.id,
    name: run.name,
    rank: index + 1,
    colorVar: colorFor(run.id),
    cells: [run.silhouette.toFixed(3), String(run.clusters), String(run.noise)],
  }))

  const best = sorted[0]
  const dbscanRun = runs.find((run) => run.id === 'dbscan')
  const summary = best
    ? `在 Iris 的 150 个花瓣样本上，${best.name} 的轮廓系数最高（${best.silhouette.toFixed(3)}）。${
        dbscanRun
          ? `本次选中的 DBSCAN 识别出 ${dbscanRun.clusters} 个簇、${dbscanRun.noise} 个噪声点。`
          : ''
      }`
    : '请选择至少两个聚类算法。'

  const notes = [
    '轮廓系数在全部非噪声点上取平均，越接近 1 说明簇内越紧、簇间越远；噪声点不参与计算。',
    'K-means 必须把所有点归入某一簇；DBSCAN 允许把低密度点标为噪声；层次聚类不依赖随机初始化。',
    '数据为 UCI Iris 的花瓣长/宽两维，versicolor 与 virginica 本身就有重叠，任何方法都无法完全分开。',
  ]
  if (dbscanRun && dbscanRun.clusters < 2) {
    notes.push('DBSCAN 在本次参数下只有 0 或 1 个簇：轮廓系数记作 0，这不代表聚类有效。')
  }

  return {
    summary,
    columns: ['轮廓系数', '簇数', '噪声点'],
    rows,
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
