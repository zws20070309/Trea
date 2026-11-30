import type { ForecastPredictor } from '@/core/types'

export function fitNaive(y: number[]): ForecastPredictor {
  const last = y[y.length - 1] ?? 0
  return { predict: () => last }
}
