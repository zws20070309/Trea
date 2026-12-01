import { mulberry32 } from '@/core/math/prng'
import type { Point } from './tsp'

export type LandscapeId =
  | 'rastrigin'
  | 'ackley'
  | 'sphere'
  | 'rosenbrock'
  | 'himmelblau'
  | 'griewank'

export interface Landscape {
  id: LandscapeId
  label: string
  description: string
  domain: number
  evaluate: (x: number, y: number) => number
}

export const landscapes: Landscape[] = [
  {
    id: 'rastrigin',
    label: 'Rastrigin 多峰地形',
    description: '大量规则分布的局部极小值，用来观察退火如何跳出局部最优。',
    domain: 3,
    evaluate: (x, y) =>
      20 + x * x + y * y - 10 * (Math.cos(2 * Math.PI * x) + Math.cos(2 * Math.PI * y)),
  },
  {
    id: 'ackley',
    label: 'Ackley 平坦外围',
    description: '外围接近平坦、中心陡峭，用来观察高温探索与低温收敛的差别。',
    domain: 4,
    evaluate: (x, y) => {
      const a = -20 * Math.exp(-0.2 * Math.sqrt(0.5 * (x * x + y * y)))
      const b = -Math.exp(0.5 * (Math.cos(2 * Math.PI * x) + Math.cos(2 * Math.PI * y)))
      return a + b + Math.E + 20
    },
  },
  {
    id: 'sphere',
    label: 'Sphere 光滑碗形',
    description: '只有一个全局最优的光滑凸函数；用来对照“没有局部陷阱时”粒子收敛有多快。',
    domain: 5,
    evaluate: (x, y) => x * x + y * y,
  },
  {
    id: 'rosenbrock',
    label: 'Rosenbrock 香蕉谷',
    description: '最优点藏在一条弯曲的窄谷里；梯度方向并不直指谷底，适合观察粒子沿谷底爬行。',
    domain: 2.5,
    evaluate: (x, y) => (1 - x) ** 2 + 100 * (y - x * x) ** 2,
  },
  {
    id: 'himmelblau',
    label: 'Himmelblau 四谷',
    description: '四个等值局部最优，分别落在四个象限；用来观察群体是否只挤进其中一个谷。',
    domain: 5,
    evaluate: (x, y) => (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2,
  },
  {
    id: 'griewank',
    label: 'Griewank 涟漪',
    description: '宽阔盆地叠着许多小幅涟漪，局部最优密集但彼此很浅；用来观察惯性权重的影响。',
    domain: 8,
    evaluate: (x, y) =>
      1 + (x * x + y * y) / 4000 - Math.cos(x) * Math.cos(y / Math.SQRT2),
  },
]

export interface SaOptions {
  temperature: number
  cooling: number
  stepSize: number
  seed: number
  domain: number
  start?: Point
}

export interface SaStepResult {
  iteration: number
  candidate: Point
  current: Point
  best: Point
  bestEnergy: number
  currentEnergy: number
  temperature: number
  delta: number
  accepted: boolean
  probability: number
}

export class SimulatedAnnealing {
  readonly evaluate: (x: number, y: number) => number
  readonly options: SaOptions
  current: Point
  currentEnergy: number
  best: Point
  bestEnergy: number
  temperature: number
  iteration = 0
  accepted = 0

  private random: () => number

  constructor(
    evaluate: (x: number, y: number) => number,
    options: SaOptions,
  ) {
    this.evaluate = evaluate
    this.options = options
    this.random = mulberry32(options.seed)
    const start = options.start ?? {
      x: (this.random() * 2 - 1) * options.domain * 0.85,
      y: (this.random() * 2 - 1) * options.domain * 0.85,
    }
    this.current = start
    this.currentEnergy = evaluate(start.x, start.y)
    this.best = { ...start }
    this.bestEnergy = this.currentEnergy
    this.temperature = options.temperature
  }

  private gaussian(): number {
    const u = Math.max(1e-9, this.random())
    const v = this.random()
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
  }

  step(): SaStepResult {
    const domain = this.options.domain
    const candidate = {
      x: Math.max(-domain, Math.min(domain, this.current.x + this.gaussian() * this.options.stepSize)),
      y: Math.max(-domain, Math.min(domain, this.current.y + this.gaussian() * this.options.stepSize)),
    }
    const energy = this.evaluate(candidate.x, candidate.y)
    const delta = energy - this.currentEnergy
    const probability =
      delta <= 0 ? 1 : Math.exp(-delta / Math.max(1e-9, this.temperature))
    const accepted = delta <= 0 || this.random() < probability

    if (accepted) {
      this.current = candidate
      this.currentEnergy = energy
      this.accepted++
    }
    if (energy < this.bestEnergy) {
      this.best = candidate
      this.bestEnergy = energy
    }
    this.temperature *= this.options.cooling
    this.iteration++

    return {
      iteration: this.iteration,
      candidate,
      current: { ...this.current },
      best: { ...this.best },
      bestEnergy: this.bestEnergy,
      currentEnergy: this.currentEnergy,
      temperature: this.temperature,
      delta,
      accepted,
      probability,
    }
  }
}
