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

export interface AcoChoice {
  /** 第几只蚂蚁（从 0 开始） */
  ant: number
  /** 该蚂蚁的第几次选边（从 0 开始） */
  step: number
  /** 当前所在城市 */
  from: number
  /** 本次抽样的 u ∈ [0, total) */
  u: number
  /** 候选城市（尚未访问） */
  candidates: number[]
  /** 与 candidates 对齐的权重 τ^α·η^β */
  weights: number[]
  /** 总权重 Σw */
  total: number
  /** 累积上界，第 k 项 = w₁+…+w_{k+1} */
  cumulative: number[]
  /** 命中的城市；没有候选时为 −1 */
  picked: number
}

export interface AcoIteration {
  iteration: number
  tours: number[][]
  lengths: number[]
  /** 每只蚂蚁真实走过的起点城市 */
  starts: number[]
  /** 本次迭代所有选边的抽样记录，画图时直接复用，不再抽一次 */
  choices: AcoChoice[]
  bestTour: number[]
  bestLength: number
  improved: boolean
  /** 本代更新后的信息素快照，供回放历史代时使用，而不是显示最新一代 */
  pheromone: number[][]
}

export class AcoSolver {
  readonly cities: Point[]
  readonly dist: number[][]
  readonly options: AcoOptions
  pheromone: number[][]
  /** 第 0 代的信息素：均匀初始化，回放第 0 代时不能拿最新一代的浓度冒充 */
  readonly initialPheromone: number[][]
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
    this.initialPheromone = Array.from({ length: this.n }, () =>
      new Array<number>(this.n).fill(tau),
    )
    this.pheromone = this.initialPheromone.map((row) => [...row])
  }

  private chooseNext(current: number, visited: boolean[], ant: number, step: number): AcoChoice {
    const { alpha, beta } = this.options
    const weights: number[] = new Array(this.n).fill(0)
    const candidates: number[] = []
    let total = 0
    for (let next = 0; next < this.n; next++) {
      if (visited[next]) continue
      const tau = this.pheromone[current]![next]! ** alpha
      const eta = (1 / Math.max(1e-9, this.dist[current]![next]!)) ** beta
      const weight = tau * eta
      weights[next] = weight
      candidates.push(next)
      total += weight
    }

    // 候选集为空时不消耗随机数；其余情况每次选边只抽一次 u
    const u = total > 0 && candidates.length > 0 ? this.random() * total : 0
    const cumulative: number[] = []
    let running = 0
    for (const next of candidates) {
      running += weights[next]!
      cumulative.push(running)
    }
    let picked = -1
    if (candidates.length > 0) {
      const hit = cumulative.findIndex((bound) => u <= bound)
      picked = candidates[hit >= 0 ? hit : candidates.length - 1]!
    }

    return {
      ant,
      step,
      from: current,
      u,
      candidates,
      weights: candidates.map((next) => weights[next]!),
      total,
      cumulative,
      picked,
    }
  }

  private constructTour(start: number, ant: number, choices: AcoChoice[]): number[] {
    const visited = new Array<boolean>(this.n).fill(false)
    const tour = [start]
    visited[start] = true
    while (tour.length < this.n) {
      const choice = this.chooseNext(tour[tour.length - 1]!, visited, ant, tour.length - 1)
      choices.push(choice)
      if (choice.picked < 0) break
      visited[choice.picked] = true
      tour.push(choice.picked)
    }
    return tour
  }

  step(): AcoIteration {
    const { ants, rho, q } = this.options
    const tours: number[][] = []
    const lengths: number[] = []
    const starts: number[] = []
    const choices: AcoChoice[] = []

    for (let ant = 0; ant < ants; ant++) {
      const start = Math.floor(this.random() * this.n)
      starts.push(start)
      const tour = this.constructTour(start, ant, choices)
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
      starts,
      choices,
      bestTour: [...this.bestTour],
      bestLength: this.bestLength,
      improved,
      pheromone: this.pheromone.map((row) => [...row]),
    }
    this.last = record
    return record
  }
}
