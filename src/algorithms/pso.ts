import { mulberry32 } from '@/core/math/prng'

export interface PsoOptions {
  particles: number
  inertia: number
  cognitive: number
  social: number
  seed: number
  domain: number
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  bestX: number
  bestY: number
  bestValue: number
}

export interface PsoStep {
  iteration: number
  particles: Particle[]
  bestX: number
  bestY: number
  bestValue: number
  averageSpeed: number
}

/** 球面函数：最小值在原点，适合观察群体收敛 */
export function sphere(x: number, y: number): number {
  return x * x + y * y
}

export class PsoSolver {
  readonly evaluate: (x: number, y: number) => number
  readonly options: PsoOptions
  particles: Particle[] = []
  bestX = 0
  bestY = 0
  bestValue = Infinity
  iteration = 0

  private random: () => number
  private velocityLimit: number

  constructor(
    evaluate: (x: number, y: number) => number,
    options: PsoOptions,
  ) {
    this.evaluate = evaluate
    this.options = options
    this.random = mulberry32(options.seed)
    this.velocityLimit = options.domain * 0.5
    this.reset()
  }

  reset(): void {
    this.random = mulberry32(this.options.seed)
    this.iteration = 0
    this.bestValue = Infinity
    this.particles = []
    for (let index = 0; index < this.options.particles; index++) {
      const x = (this.random() * 2 - 1) * this.options.domain
      const y = (this.random() * 2 - 1) * this.options.domain
      const value = this.evaluate(x, y)
      this.particles.push({
        x,
        y,
        vx: (this.random() * 2 - 1) * this.options.domain * 0.1,
        vy: (this.random() * 2 - 1) * this.options.domain * 0.1,
        bestX: x,
        bestY: y,
        bestValue: value,
      })
      if (value < this.bestValue) {
        this.bestValue = value
        this.bestX = x
        this.bestY = y
      }
    }
  }

  step(): PsoStep {
    const { inertia, cognitive, social, domain } = this.options
    const limit = this.velocityLimit
    let speedSum = 0

    for (const particle of this.particles) {
      const r1 = this.random()
      const r2 = this.random()
      particle.vx =
        inertia * particle.vx +
        cognitive * r1 * (particle.bestX - particle.x) +
        social * r2 * (this.bestX - particle.x)
      particle.vy =
        inertia * particle.vy +
        cognitive * r1 * (particle.bestY - particle.y) +
        social * r2 * (this.bestY - particle.y)
      particle.vx = Math.max(-limit, Math.min(limit, particle.vx))
      particle.vy = Math.max(-limit, Math.min(limit, particle.vy))
      particle.x = Math.max(-domain, Math.min(domain, particle.x + particle.vx))
      particle.y = Math.max(-domain, Math.min(domain, particle.y + particle.vy))
      speedSum += Math.hypot(particle.vx, particle.vy)

      const value = this.evaluate(particle.x, particle.y)
      if (value < particle.bestValue) {
        particle.bestValue = value
        particle.bestX = particle.x
        particle.bestY = particle.y
      }
      if (value < this.bestValue) {
        this.bestValue = value
        this.bestX = particle.x
        this.bestY = particle.y
      }
    }

    this.iteration++
    return {
      iteration: this.iteration,
      particles: this.particles,
      bestX: this.bestX,
      bestY: this.bestY,
      bestValue: this.bestValue,
      averageSpeed: speedSum / Math.max(1, this.particles.length),
    }
  }
}
