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

/**
 * 一次速度更新的三个分量，只读记录，供可视化核对「三项相加 = 实际更新」。
 * 数值与 step() 内部使用的完全一致，不参与任何计算。
 */
export interface PsoVelocityParts {
  index: number
  /** 更新前的速度，用来在当前权重下重算惯性项 */
  previousVelocity: { x: number; y: number }
  /** 惯性项 ω·v（更新前的速度） */
  inertia: { x: number; y: number }
  /** 个体记忆项 c₁r₁(pbest − x) */
  cognitive: { x: number; y: number }
  /** 群体记忆项 c₂r₂(gbest − x) */
  social: { x: number; y: number }
  /** 本次实际使用的权重，用来判断面板里的“当前权重”是否与更新时一致 */
  weights: { inertia: number; cognitive: number; social: number }
  r1: number
  r2: number
  /** 三项之和，限幅前 */
  raw: { x: number; y: number }
  /** 限幅后真正写入的速度 */
  velocity: { x: number; y: number }
  /** 速度是否被 |v| ≤ v_max 截断 */
  clampedVelocity: boolean
  /** 位置是否被可行域边界截断 */
  clampedPosition: boolean
  from: { x: number; y: number }
  to: { x: number; y: number }
  /** 本次更新使用的个体最优 */
  pBest: { x: number; y: number }
  /** 本次更新使用的群体最优（同一次迭代中可能已被前面的粒子刷新） */
  gBest: { x: number; y: number }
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
  /** 最近一次 step() 里每颗粒子的速度分解，只读，不参与计算 */
  parts: PsoVelocityParts[] = []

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

  /** 拖动权重时只更新下一帧要用的系数，不重置粒子与历史最优 */
  setWeights(inertia: number, cognitive: number, social: number): void {
    this.options.inertia = inertia
    this.options.cognitive = cognitive
    this.options.social = social
  }

  step(): PsoStep {
    const { inertia, cognitive, social, domain } = this.options
    const limit = this.velocityLimit
    let speedSum = 0
    const parts: PsoVelocityParts[] = []

    for (let index = 0; index < this.particles.length; index++) {
      const particle = this.particles[index]!
      const r1 = this.random()
      const r2 = this.random()
      const from = { x: particle.x, y: particle.y }
      const previousVelocity = { x: particle.vx, y: particle.vy }
      const pBest = { x: particle.bestX, y: particle.bestY }
      const gBest = { x: this.bestX, y: this.bestY }
      const inertiaVx = inertia * previousVelocity.x
      const cognitiveVx = cognitive * r1 * (particle.bestX - particle.x)
      const socialVx = social * r2 * (this.bestX - particle.x)
      const rawVx = inertiaVx + cognitiveVx + socialVx
      const inertiaVy = inertia * previousVelocity.y
      const cognitiveVy = cognitive * r1 * (particle.bestY - particle.y)
      const socialVy = social * r2 * (this.bestY - particle.y)
      const rawVy = inertiaVy + cognitiveVy + socialVy
      particle.vx = Math.max(-limit, Math.min(limit, rawVx))
      particle.vy = Math.max(-limit, Math.min(limit, rawVy))
      const clampedVelocity =
        particle.vx !== rawVx || particle.vy !== rawVy
      const nextX = Math.max(-domain, Math.min(domain, particle.x + particle.vx))
      const nextY = Math.max(-domain, Math.min(domain, particle.y + particle.vy))
      const clampedPosition =
        nextX !== particle.x + particle.vx || nextY !== particle.y + particle.vy
      particle.x = nextX
      particle.y = nextY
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

      parts.push({
        index,
        previousVelocity,
        inertia: { x: inertiaVx, y: inertiaVy },
        cognitive: { x: cognitiveVx, y: cognitiveVy },
        social: { x: socialVx, y: socialVy },
        weights: { inertia, cognitive, social },
        r1,
        r2,
        raw: { x: rawVx, y: rawVy },
        velocity: { x: particle.vx, y: particle.vy },
        clampedVelocity,
        clampedPosition,
        from,
        to: { x: particle.x, y: particle.y },
        pBest,
        gBest,
      })
    }

    this.parts = parts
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
