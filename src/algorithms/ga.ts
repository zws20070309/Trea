import { mulberry32 } from '@/core/math/prng'
import type { Point } from './tsp'
import { distanceMatrix, tourLength } from './tsp'

export interface GaOptions {
  population: number
  mutation: number
  seed: number
}

/** 一个交叉子代的可核对记录：双亲、保留片段、补全顺序、变异与下一代名次 */
export interface GaChildRecord {
  /** 在下一代种群中的下标（0 开始） */
  index: number
  /** 在下一代种群中按长度升序的名次（1 开始） */
  rank: number
  parentA: number[]
  parentB: number[]
  /** 双亲在上一代种群中的下标（0 开始） */
  parentAIndex: number
  parentBIndex: number
  child: number[]
  childLength: number
  /** 顺序交叉从父代 A 保留的闭区间 */
  keptStart: number
  keptEnd: number
  /** 从父代 B 依次扫描、真正补进子代的非重复城市（按补入顺序） */
  fillOrder: number[]
  /** 变异交换的两个位置；没有变异时为 null */
  mutation: { first: number; second: number } | null
}

export interface GaGeneration {
  generation: number
  bestTour: number[]
  bestLength: number
  averageLength: number
  deviation: number
  parentA: number[]
  parentB: number[]
  child: number[]
  childLength: number
  improved: boolean
  /** 本代每个交叉子代的完整记录，精英复制不在其中 */
  children: GaChildRecord[]
  eliteCount: number
}

function randomTour(size: number, random: () => number): number[] {
  const tour = Array.from({ length: size }, (_, index) => index)
  for (let i = tour.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const tmp = tour[i]!
    tour[i] = tour[j]!
    tour[j] = tmp
  }
  return tour
}

export interface CrossoverDetail {
  child: number[]
  start: number
  end: number
  /** 父代 B 中真正补入子代的城市，按补入顺序 */
  fillOrder: number[]
}

/** 顺序交叉：保留父代 A 的一段，其余按父代 B 的顺序补齐 */
export function orderCrossoverDetail(
  a: number[],
  b: number[],
  random: () => number = Math.random,
): CrossoverDetail {
  const size = a.length
  const left = Math.floor(random() * size)
  const right = Math.floor(random() * size)
  const start = Math.min(left, right)
  const end = Math.max(left, right)
  const child = new Array<number>(size).fill(-1)
  for (let i = start; i <= end; i++) child[i] = a[i]!
  const used = new Set(child.filter((value) => value >= 0))
  const fillOrder: number[] = []
  let cursor = (end + 1) % size
  for (let i = 0; i < size; i++) {
    const value = b[(end + 1 + i) % size]!
    if (used.has(value)) continue
    child[cursor] = value
    used.add(value)
    fillOrder.push(value)
    cursor = (cursor + 1) % size
  }
  return { child, start, end, fillOrder }
}

export function orderCrossover(a: number[], b: number[], random: () => number = Math.random): number[] {
  return orderCrossoverDetail(a, b, random).child
}

export interface SwapDetail {
  tour: number[]
  first: number
  second: number
}

export function swapMutationDetail(tour: number[], random: () => number): SwapDetail {
  const result = [...tour]
  const i = Math.floor(random() * result.length)
  let j = Math.floor(random() * result.length)
  if (j === i) j = (j + 1) % result.length
  const tmp = result[i]!
  result[i] = result[j]!
  result[j] = tmp
  return { tour: result, first: i, second: j }
}

export function swapMutation(tour: number[], random: () => number): number[] {
  return swapMutationDetail(tour, random).tour
}

export class GeneticTsp {
  readonly cities: Point[]
  readonly dist: number[][]
  readonly options: GaOptions
  population: number[][]
  generation = 0
  bestTour: number[] = []
  bestLength = Infinity

  private random: () => number

  constructor(cities: Point[], options: GaOptions) {
    this.cities = cities
    this.dist = distanceMatrix(cities)
    this.options = options
    this.random = mulberry32(options.seed)
    this.population = Array.from({ length: options.population }, () =>
      randomTour(cities.length, this.random),
    )
    this.refreshBest()
  }

  private scoreOf(tour: number[]): number {
    return tourLength(tour, this.dist)
  }

  private tournament(): { tour: number[]; index: number } {
    let bestIndex = Math.floor(this.random() * this.population.length)
    let best = this.population[bestIndex]!
    let bestScore = this.scoreOf(best)
    for (let i = 0; i < 2; i++) {
      const index = Math.floor(this.random() * this.population.length)
      const candidate = this.population[index]!
      const score = this.scoreOf(candidate)
      if (score < bestScore) {
        best = candidate
        bestIndex = index
        bestScore = score
      }
    }
    return { tour: best, index: bestIndex }
  }

  private refreshBest(): void {
    for (const tour of this.population) {
      const length = this.scoreOf(tour)
      if (length < this.bestLength) {
        this.bestLength = length
        this.bestTour = [...tour]
      }
    }
  }

  step(): GaGeneration {
    const scored = this.population
      .map((tour) => ({ tour, length: this.scoreOf(tour) }))
      .sort((a, b) => a.length - b.length)

    const eliteCount = Math.max(1, Math.round(this.options.population * 0.1))
    const next: number[][] = scored.slice(0, eliteCount).map((item) => [...item.tour])
    const children: GaChildRecord[] = []

    while (next.length < this.options.population) {
      const first = this.tournament()
      const second = this.tournament()
      const crossover = orderCrossoverDetail(first.tour, second.tour, this.random)
      let child = crossover.child
      let mutation: GaChildRecord['mutation'] = null
      if (this.random() < this.options.mutation) {
        const swap = swapMutationDetail(child, this.random)
        child = swap.tour
        mutation = { first: swap.first, second: swap.second }
      }
      const childLength = this.scoreOf(child)
      const index = next.length
      next.push(child)
      children.push({
        index,
        rank: 0,
        parentA: [...first.tour],
        parentB: [...second.tour],
        parentAIndex: first.index,
        parentBIndex: second.index,
        child: [...child],
        childLength,
        keptStart: crossover.start,
        keptEnd: crossover.end,
        fillOrder: [...crossover.fillOrder],
        mutation,
      })
    }

    this.population = next
    this.generation++
    const lengths = next.map((tour) => this.scoreOf(tour))
    // 下一代名次按实际长度升序；长度相同时按种群下标稳定排序
    const order = lengths.map((_, index) => index).sort((a, b) => lengths[a]! - lengths[b]! || a - b)
    const rankOf = new Map<number, number>()
    order.forEach((index, position) => rankOf.set(index, position + 1))
    for (const record of children) record.rank = rankOf.get(record.index) ?? 0

    const average = lengths.reduce((sum, value) => sum + value, 0) / lengths.length
    const variance =
      lengths.reduce((sum, value) => sum + (value - average) ** 2, 0) / lengths.length
    const previousBest = this.bestLength
    this.refreshBest()
    const firstChild = children[0]

    return {
      generation: this.generation,
      bestTour: [...this.bestTour],
      bestLength: this.bestLength,
      averageLength: average,
      deviation: Math.sqrt(variance),
      parentA: firstChild ? [...firstChild.parentA] : [...scored[0]!.tour],
      parentB: firstChild ? [...firstChild.parentB] : [...scored[0]!.tour],
      child: firstChild ? [...firstChild.child] : [...scored[0]!.tour],
      childLength: firstChild?.childLength ?? 0,
      improved: this.bestLength < previousBest - 1e-12,
      children,
      eliteCount,
    }
  }
}
