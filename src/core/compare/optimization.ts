import { AcoSolver } from '@/algorithms/aco'
import { GeneticTsp } from '@/algorithms/ga'
import {
  distanceMatrix,
  nearestNeighborTour,
  tourLength,
  twoOpt,
  type Point,
} from '@/algorithms/tsp'
import { mulberry32 } from '@/core/math/prng'
import type { BenchmarkDataset, TspPayload } from '@/data/benchmarks'
import type { CompareOutcome, CompareRow } from './types'

export const ROW_COLORS = [
  '--color-s1',
  '--color-s2',
  '--color-s3',
  '--color-s4',
  '--color-s5',
  '--color-s6',
]

interface OptRun {
  id: string
  name: string
  length: number
  history: number[]
  /** 与 history 等长的累计候选解评估次数；不同算法的长度与终点天然不同 */
  xs: number[]
  ms: number
}

/** 各算法的预算：横坐标按“代 × 每代候选解数”或“步数”还原成真实的评估次数 */
const ACO_ANTS = 24
const ACO_GENERATIONS = 90
const GA_POPULATION = 60
const GA_GENERATIONS = 90
const SA_STEPS = 6000
const SA_SAMPLE_EVERY = 150

function runAco(cities: Point[], seed: number): OptRun {
  const started = performance.now()
  const solver = new AcoSolver(cities, {
    ants: ACO_ANTS,
    alpha: 1,
    beta: 3,
    rho: 0.35,
    q: 1,
    seed,
  })
  const history = [solver.bestLength]
  for (let i = 0; i < ACO_GENERATIONS; i++) {
    solver.step()
    history.push(solver.bestLength)
  }
  return {
    id: 'aco',
    name: '蚁群算法',
    length: solver.bestLength,
    history,
    // 每代 24 只蚂蚁各评估一条巡回
    xs: history.map((_, index) => index * ACO_ANTS),
    ms: performance.now() - started,
  }
}

function runGa(cities: Point[], seed: number): OptRun {
  const started = performance.now()
  const ga = new GeneticTsp(cities, { population: GA_POPULATION, mutation: 0.25, seed })
  const history = [ga.bestLength]
  for (let i = 0; i < GA_GENERATIONS; i++) {
    ga.step()
    history.push(ga.bestLength)
  }
  return {
    id: 'ga',
    name: '遗传算法',
    length: ga.bestLength,
    history,
    // 每代评估 60 个个体的巡回
    xs: history.map((_, index) => index * GA_POPULATION),
    ms: performance.now() - started,
  }
}

/** TSP 的离散模拟退火：随机反转一段路径，按 Metropolis 准则接受 */
function runSa(dist: number[][], seed: number): OptRun {
  const started = performance.now()
  const random = mulberry32(seed + 11)
  let tour = nearestNeighborTour(dist)
  let current = tourLength(tour, dist)
  let best = current
  const startTemp = 0.6
  const endTemp = 0.002
  const cooling = Math.exp(Math.log(endTemp / startTemp) / SA_STEPS)
  let temperature = startTemp
  const history = [best]
  const xs = [0]

  for (let step = 0; step < SA_STEPS; step++) {
    const first = 1 + Math.floor(random() * (tour.length - 1))
    const second = 1 + Math.floor(random() * (tour.length - 1))
    const left = Math.min(first, second)
    const right = Math.max(first, second)
    if (right - left >= 2) {
      const candidate = tour.slice()
      const segment = tour.slice(left, right + 1).reverse()
      candidate.splice(left, right - left + 1, ...segment)
      const length = tourLength(candidate, dist)
      const delta = length - current
      if (delta <= 0 || random() < Math.exp(-delta / temperature)) {
        tour = candidate
        current = length
        if (current < best) best = current
      }
    }
    temperature *= cooling
    if (step % SA_SAMPLE_EVERY === 0) {
      history.push(best)
      // 每步评估 1 个候选解，步数即累计评估次数
      xs.push(step + 1)
    }
  }
  history.push(best)
  xs.push(SA_STEPS)

  return {
    id: 'sa',
    name: '模拟退火',
    length: best,
    history,
    xs,
    ms: performance.now() - started,
  }
}

function runBaseline(dist: number[][]): OptRun {
  const started = performance.now()
  const greedy = nearestNeighborTour(dist)
  const improved = twoOpt(greedy, dist)
  const length = tourLength(improved, dist)
  return {
    id: 'baseline',
    name: '最近邻 + 2-opt',
    length,
    history: [],
    xs: [],
    ms: performance.now() - started,
  }
}

export function runOptimization(
  dataset: BenchmarkDataset,
  algorithmIds: string[],
  seed: number,
): CompareOutcome {
  const payload = dataset.payload as TspPayload
  const cities = payload.cities
  const dist = distanceMatrix(cities)

  const baseline = runBaseline(dist)
  const runs: OptRun[] = []
  for (const id of algorithmIds) {
    if (id === 'aco') runs.push(runAco(cities, seed))
    else if (id === 'ga') runs.push(runGa(cities, seed))
    else if (id === 'sa') runs.push(runSa(dist, seed))
    else if (id === 'baseline') runs.push(baseline)
  }

  const sorted = [...runs].sort((a, b) => a.length - b.length)
  /** 并列名次：长度相同（容差 1e-9）的算法共享同一名次，下一名跳号 */
  const rankAt = (index: number): number => {
    let rank = 1
    for (let i = 0; i < index; i++) {
      if (sorted[i]!.length < sorted[index]!.length - 1e-9) rank++
    }
    return rank
  }
  const colorFor = (id: string): string => {
    const index = dataset.algorithms.findIndex((algorithm) => algorithm.id === id)
    return ROW_COLORS[Math.max(0, index) % ROW_COLORS.length]!
  }

  const rows: CompareRow[] = sorted.map((run, index) => {
    const gap = ((baseline.length - run.length) / baseline.length) * 100
    return {
      id: run.id,
      name: run.name,
      rank: rankAt(index),
      colorVar: colorFor(run.id),
      cells: [
        run.length.toFixed(3),
        run.id === 'baseline' ? '基线' : `${gap >= 0 ? '−' : '+'}${Math.abs(gap).toFixed(1)}%`,
        `${run.ms < 1 ? '<1' : Math.round(run.ms)} ms`,
      ],
    }
  })

  const best = sorted[0]
  const improvement = best ? ((baseline.length - best.length) / baseline.length) * 100 : 0
  const bestRuns = best
    ? sorted.filter((run) => Math.abs(run.length - best.length) <= 1e-9)
    : []
  const summary = best
    ? bestRuns.length > 1
      ? `在同一张 14 点地图上，${bestRuns.map((run) => run.name).join('、')} 并列最短巡回 ${best.length.toFixed(3)}（长度相同按并列名次显示），比最近邻 + 2-opt 基线短 ${improvement.toFixed(1)}%。`
      : `在同一张 14 点地图上，${best.name} 找到最短巡回 ${best.length.toFixed(3)}，比最近邻 + 2-opt 基线短 ${improvement.toFixed(1)}%。`
    : '请选择至少两个算法。'

  const series = runs
    .filter((run) => run.history.length > 1)
    .map((run) => ({
      name: run.name,
      points: run.history,
      colorVar: colorFor(run.id),
      x: run.xs,
    }))

  return {
    summary,
    columns: ['巡回长度', '相对基线', '耗时'],
    rows,
    chart: series.length
      ? { xLabel: '累计评估次数', xUnit: '次', yLabel: '当前最短巡回长度', series }
      : undefined,
    notes: [
      '巡回长度为 14 个配送点归一化坐标下的闭合路径长度，越小越好；点数较少，绝对数值不代表真实里程。',
      '横坐标是累计候选解评估次数：ACO 每代 24 只蚂蚁、GA 每代 60 个体、SA 每步 1 次，因此三条曲线的长度、终点与采样间距可能不同，不能按数组长度逐点对齐。',
      '所有随机算法使用同一个固定种子，刷新页面结果可复现。',
    ],
  }
}
