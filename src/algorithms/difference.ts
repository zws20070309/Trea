export interface CobwebSegment {
  x1: number
  y1: number
  x2: number
  y2: number
}

/** 离散虫口模型：x_{n+1} = r x_n (1 − x_n) */
export function logisticMap(r: number, x: number): number {
  return r * x * (1 - x)
}

export function logisticOrbit(r: number, start: number, steps: number): number[] {
  const values = [start]
  let current = start
  for (let index = 0; index < steps; index++) {
    current = logisticMap(r, current)
    values.push(current)
  }
  return values
}

/** 平衡点：0 与 1 − 1/r（r > 1 时后者落在 (0,1) 内） */
export function logisticFixedPoints(r: number): number[] {
  const points = [0]
  if (r > 1) points.push(1 - 1 / r)
  return points.filter((point) => point >= 0 && point <= 1)
}

export interface FixedPointStability {
  point: number
  derivative: number
  stable: boolean
}

/** 一阶差分方程的稳定性：|f′(x*)| < 1 时稳定 */
export function logisticStability(r: number): FixedPointStability[] {
  return logisticFixedPoints(r).map((point) => {
    const derivative = r * (1 - 2 * point)
    return { point, derivative, stable: Math.abs(derivative) < 1 }
  })
}

/** 蛛网图：在 y=x 与 y=f(x) 之间交替折线的线段集合 */
export function cobwebSegments(r: number, start: number, steps: number): CobwebSegment[] {
  const segments: CobwebSegment[] = []
  let x = start
  for (let index = 0; index < steps; index++) {
    const y = logisticMap(r, x)
    segments.push({ x1: x, y1: x, x2: x, y2: y })
    segments.push({ x1: x, y1: y, x2: y, y2: y })
    x = y
  }
  return segments
}

export interface PeriodDetection {
  /** 长轨道上检测到的最小重复周期；窗口内认不出短周期时为 null，不能据此断言混沌 */
  period: number | null
  /** 计算所用的总代数 */
  steps: number
  /** 丢弃的过渡段代数 */
  transient: number
  /** 判定两个值「相同」的绝对容差 */
  tolerance: number
  /** 长轨道末段，画图时用来核对重复位置 */
  recent: number[]
}

/**
 * 周期检测：先丢弃过渡段，再在长轨道上按容差寻找最小重复周期。
 * 找不到短周期只说明「这个窗口没有认出规律」，不等于混沌。
 */
export function detectPeriod(
  r: number,
  start = 0.2,
  options: { steps?: number; transient?: number; tolerance?: number; maxPeriod?: number } = {},
): PeriodDetection {
  const steps = options.steps ?? 2048
  const transient = options.transient ?? 512
  const tolerance = options.tolerance ?? 1e-9
  const maxPeriod = options.maxPeriod ?? 64
  const orbit = logisticOrbit(r, start, steps)
  const tail = orbit.slice(Math.min(transient, Math.max(0, orbit.length - 1)))
  let period: number | null = null
  for (let candidate = 1; candidate <= maxPeriod && period === null; candidate++) {
    let repeated = true
    for (let index = candidate; index < tail.length; index++) {
      if (Math.abs(tail[index]! - tail[index - candidate]!) > tolerance) {
        repeated = false
        break
      }
    }
    if (repeated) period = candidate
  }
  return { period, steps, transient, tolerance, recent: orbit.slice(-48) }
}
