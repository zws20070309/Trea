import { mulberry32 } from '@/core/math/prng'

export interface Mm1Metrics {
  rho: number
  p0: number
  L: number
  Lq: number
  W: number
  Wq: number
  stable: boolean
}

/** M/M/1 稳态指标：到达率 λ、服务率 μ，要求 ρ = λ/μ < 1 */
export function mm1Metrics(lambda: number, mu: number): Mm1Metrics {
  const rho = lambda / Math.max(1e-9, mu)
  const stable = rho < 1
  if (!stable) {
    return { rho, p0: 0, L: Infinity, Lq: Infinity, W: Infinity, Wq: Infinity, stable }
  }
  return {
    rho,
    p0: 1 - rho,
    L: rho / (1 - rho),
    Lq: (rho * rho) / (1 - rho),
    W: 1 / Math.max(1e-9, mu - lambda),
    Wq: rho / Math.max(1e-9, mu - lambda),
    stable,
  }
}

export interface QueueEvent {
  id: number
  arrival: number
  start: number
  end: number
  wait: number
}

export interface QueueSimulation {
  events: QueueEvent[]
  horizon: number
  averageWait: number
  maxQueue: number
}

/** 单服务台先到先服务模拟：到达间隔 ~ Exp(λ)，服务时间 ~ Exp(μ) */
export function simulateMm1(
  lambda: number,
  mu: number,
  count = 26,
  seed = 20261215,
): QueueSimulation {
  const random = mulberry32(seed)
  const exponential = (rate: number): number => -Math.log(1 - random()) / Math.max(1e-9, rate)
  const events: QueueEvent[] = []
  let arrival = 0
  let serverFree = 0
  let maxQueue = 0

  for (let id = 0; id < count; id++) {
    arrival += exponential(lambda)
    const service = exponential(mu)
    const start = Math.max(arrival, serverFree)
    const end = start + service
    serverFree = end
    events.push({ id, arrival, start, end, wait: start - arrival })
    const queued = events.filter((event) => event.arrival <= arrival && event.end > arrival).length - 1
    maxQueue = Math.max(maxQueue, Math.max(0, queued))
  }

  const horizon = events[events.length - 1]?.end ?? 0
  const averageWait =
    events.reduce((sum, event) => sum + event.wait, 0) / Math.max(1, events.length)

  return { events, horizon, averageWait, maxQueue }
}

export interface QueueSnapshot {
  /** 系统中人数（排队 + 正在服务） */
  system: number
  /** 正在等待的人数 */
  waiting: number
  /** 正在服务的人数（0 或 1） */
  inService: number
}

/** 时刻 t 的瞬时队长；它与稳态理论 L 不是同一个量 */
export function queueAt(simulation: QueueSimulation, time: number): QueueSnapshot {
  let system = 0
  let waiting = 0
  for (const event of simulation.events) {
    if (event.arrival <= time && event.end > time) {
      system++
      if (event.start > time) waiting++
    }
  }
  return { system, waiting, inService: system - waiting }
}

/**
 * 时间平均队长：对 L(t) 在 [0, horizon] 上积分再除以 horizon。
 * 每个顾客贡献的占用时长为 end − arrival，求和即为积分。
 */
export function timeAverageQueue(simulation: QueueSimulation): number {
  const integral = simulation.events.reduce(
    (sum, event) =>
      sum + Math.max(0, Math.min(event.end, simulation.horizon) - event.arrival),
    0,
  )
  return simulation.horizon > 0 ? integral / simulation.horizon : 0
}
