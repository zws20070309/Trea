import { mean } from '@/core/math/stats'
import type { ForecastPredictor } from '@/core/types'

export function fitMean(y: number[]): ForecastPredictor {
  const average = mean(y)
  return { predict: () => average }
}
