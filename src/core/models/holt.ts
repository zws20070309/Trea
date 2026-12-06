import type { ForecastPredictor } from '@/core/types'

/**
 * Holt 线性趋势。趋势初值取 0，使 α=1、β=0 时退化为 Naive（末值）。
 */
export function fitHolt(y: number[], alpha: number, beta: number): ForecastPredictor {
  let level = y[0] ?? 0
  let trend = 0

  for (let t = 1; t < y.length; t++) {
    const forecast = level + trend
    const value = y[t]!
    const nextLevel = alpha * value + (1 - alpha) * forecast
    const nextTrend = beta * (nextLevel - level) + (1 - beta) * trend
    level = nextLevel
    trend = nextTrend
  }

  return { predict: () => level + trend }
}

function holtSse(y: number[], alpha: number, beta: number): number {
  let level = y[0] ?? 0
  let trend = 0
  let sse = 0

  for (let t = 1; t < y.length; t++) {
    const forecast = level + trend
    const error = y[t]! - forecast
    sse += error * error
    const nextLevel = alpha * y[t]! + (1 - alpha) * forecast
    const nextTrend = beta * (nextLevel - level) + (1 - beta) * trend
    level = nextLevel
    trend = nextTrend
  }

  return sse
}

export interface HoltFit {
  predictor: ForecastPredictor
  alpha: number
  beta: number
}

/** 在训练窗口上以一步 SSE 选择 α、β（0.05–0.95，步长 0.05） */
export function fitHoltBest(y: number[]): HoltFit {
  let best = { sse: Number.POSITIVE_INFINITY, alpha: 0.3, beta: 0.1 }

  for (let a = 1; a <= 19; a++) {
    for (let b = 1; b <= 19; b++) {
      const alpha = a * 0.05
      const beta = b * 0.05
      const sse = holtSse(y, alpha, beta)
      if (sse < best.sse) best = { sse, alpha, beta }
    }
  }

  return {
    predictor: fitHolt(y, best.alpha, best.beta),
    alpha: best.alpha,
    beta: best.beta,
  }
}

/**
 * 滚动原点专用：只在初始训练窗口定参一次，之后固定超参。
 * 避免每个测试点重搜 19×19 网格，也符合方法段落「初始窗口定参后固定」的声明。
 */
export function fitHoltWithInitialSearch(
  initial: number[],
): (y: number[]) => ForecastPredictor {
  const { alpha, beta } = fitHoltBest(initial)
  return (y) => fitHolt(y, alpha, beta)
}
