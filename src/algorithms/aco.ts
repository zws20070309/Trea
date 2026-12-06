import { mulberry32 } from '@/core/math/prng'
import type { Point } from './tsp'
import { distanceMatrix, nearestNeighborTour, tourLength } from './tsp'

export interface AcoOptions {
  ants: number
  alpha: number
  beta: number
  rho: number
  q: number
  seed: number
}

export interface AcoIteration {
  iteration: number
  tours: number[][]
  lengths: number[]
  bestTour: number[]
  bestLength: number
  improved: boolean
}

export class AcoSolver {
  readonly cities: Point[]
  readonly dist: number[][]
  readonly options: AcoOptions
  pheromone: number[][]
  bestTour: number[] = []
  bestLength = Infinity
  iteration = 0
  last: AcoIteration | null = null

  private random: () => number
  private n: number

  constructor(cities: Point[], options: AcoOptions) {
    this.cities = cities
    this.dist = distanceMatrix(cities)
    this.n = cities.length
    this.options = options
    this.random = mulberry32(options.seed)

    const initial = nearestNeighborTour(this.dist, 0)
    this.bestTour = initial
    this.bestLength = tourLength(initial, this.dist)

    const tau = 1 / Math.max(1e-9, this.n * this.bestLength)
    this.pheromone = Array.from({ length: this.n }, () => new Array<number>(this.n).fill(tau))
  }

  private chooseNext(current: number, visited: boolean[]): number {
    const { alpha, beta } = this.options
    const weights: number[] = new Array(this.n).fill(0)
    let total = 0
    for (let next = 0; next < this.n; next++) {
      if (visited[next]) continue
      const tau = this.pheromone[current]![next]! ** alpha
      const eta = (1 / Math.max(1e-9, this.dist[current]![next]!)) ** beta
      const weight = tau * eta
      weights[next] = weight
      total += weight
    }
    if (total <= 0) {
      for (let next = 0; next < this.n; next++) {
        if (!visited[next]) return next
      }
      return -1
    }
    let target = this.random() * total
    for (let next = 0; next < this.n; next++) {
      if (visited[next]) continue
      target -= weights[next]!
      if (target <= 0) return next
    }
    for (let next = this.n - 1; next >= 0; next--) {
      if (!visited[next]) return next
    }
    return -1
  }

  private constructTour(start: number): number[] {
    const visited = new Array<boolean>(this.n).fill(false)
    const tour = [start]
    visited[start] = true
    while (tour.length < this.n) {
      const next = this.chooseNext(tour[tour.length - 1]!, visited)
      if (next < 0) break
      visited[next] = true
      tour.push(next)
    }
    return tour
  }

  step(): AcoIteration {
    const { ants, rho, q } = this.options
    const tours: number[][] = []
    const lengths: number[] = []

    for (let ant = 0; ant < ants; ant++) {
      const start = Math.floor(this.random() * this.n)
      const tour = this.constructTour(start)
      tours.push(tour)
      lengths.push(tourLength(tour, this.dist))
    }

    let improved = false
    let iterationBest = this.bestTour
    let iterationBestLength = this.bestLength
    for (let i = 0; i < tours.length; i++) {
      if (lengths[i]! < iterationBestLength) {
        iterationBestLength = lengths[i]!
        iterationBest = tours[i]!
        improved = true
      }
    }

    for (let i = 0; i < this.n; i++) {
      for (let j = 0; j < this.n; j++) {
        this.pheromone[i]![j]! *= 1 - rho
      }
    }
    for (let i = 0; i < tours.length; i++) {
      const tour = tours[i]!
      const deposit = q / Math.max(1e-9, lengths[i]!)
      for (let k = 0; k < tour.length; k++) {
        const from = tour[k]!
        const to = tour[(k + 1) % tour.length]!
        this.pheromone[from]![to]! += deposit
        this.pheromone[to]![from]! += deposit
      }
    }

    if (improved) {
      this.bestTour = [...iterationBest]
      this.bestLength = iterationBestLength
    }

    this.iteration++
    const record: AcoIteration = {
      iteration: this.iteration,
      tours,
      lengths,
      bestTour: [...this.bestTour],
      bestLength: this.bestLength,
      improved,
    }
    this.last = record
    return record
  }
}
