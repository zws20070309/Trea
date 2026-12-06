import type { ForecastPredictor } from '@/core/types'

/** 随机游走 + 漂移：y_T + (y_T − y_1)/(T−1) */
export function fitDrift(y: number[]): ForecastPredictor {
  const n = y.length
  const first = y[0] ?? 0
  const last = y[n - 1] ?? 0
  const slope = n > 1 ? (last - first) / (n - 1) : 0
  return { predict: () => last + slope }
}
