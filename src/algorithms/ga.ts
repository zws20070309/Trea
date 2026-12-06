import { mulberry32 } from '@/core/math/prng'
import type { Point } from './tsp'
import { distanceMatrix, tourLength } from './tsp'

export interface GaOptions {
  population: number
  mutation: number
  seed: number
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

/** 顺序交叉：保留父代 A 的一段，其余按父代 B 的顺序补齐 */
export function orderCrossover(a: number[], b: number[], random: () => number = Math.random): number[] {
  const size = a.length
  const left = Math.floor(random() * size)
  const right = Math.floor(random() * size)
  const start = Math.min(left, right)
  const end = Math.max(left, right)
  const child = new Array<number>(size).fill(-1)
  for (let i = start; i <= end; i++) child[i] = a[i]!
  const used = new Set(child.filter((value) => value >= 0))
  let cursor = (end + 1) % size
  for (let i = 0; i < size; i++) {
    const value = b[(end + 1 + i) % size]!
    if (used.has(value)) continue
    child[cursor] = value
    used.add(value)
    cursor = (cursor + 1) % size
  }
  return child
}

export function swapMutation(tour: number[], random: () => number): number[] {
  const result = [...tour]
  const i = Math.floor(random() * result.length)
  let j = Math.floor(random() * result.length)
  if (j === i) j = (j + 1) % result.length
  const tmp = result[i]!
  result[i] = result[j]!
  result[j] = tmp
  return result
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

  private tournament(): number[] {
    let best = this.population[Math.floor(this.random() * this.population.length)]!
    let bestScore = this.scoreOf(best)
    for (let i = 0; i < 2; i++) {
      const candidate = this.population[Math.floor(this.random() * this.population.length)]!
      const score = this.scoreOf(candidate)
      if (score < bestScore) {
        best = candidate
        bestScore = score
      }
    }
    return best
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
    let parentA = scored[0]!.tour
    let parentB = scored[1]?.tour ?? scored[0]!.tour
    let child = parentA
    let childLength = 0

    while (next.length < this.options.population) {
      parentA = this.tournament()
      parentB = this.tournament()
      child = orderCrossover(parentA, parentB, this.random)
      if (this.random() < this.options.mutation) child = swapMutation(child, this.random)
      childLength = this.scoreOf(child)
      next.push(child)
    }

    this.population = next
    this.generation++
    const lengths = next.map((tour) => this.scoreOf(tour))
    const average = lengths.reduce((sum, value) => sum + value, 0) / lengths.length
    const variance =
      lengths.reduce((sum, value) => sum + (value - average) ** 2, 0) / lengths.length
    const previousBest = this.bestLength
    this.refreshBest()

    return {
      generation: this.generation,
      bestTour: [...this.bestTour],
      bestLength: this.bestLength,
      averageLength: average,
      deviation: Math.sqrt(variance),
      parentA: [...parentA],
      parentB: [...parentB],
      child: [...child],
      childLength,
      improved: this.bestLength < previousBest - 1e-12,
    }
  }
}
