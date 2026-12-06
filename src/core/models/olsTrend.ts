import { mean } from '@/core/math/stats'
import type { ForecastPredictor } from '@/core/types'

/** 对时间序号做最小二乘直线，外推一步 */
export function fitOlsTrend(y: number[]): ForecastPredictor {
  const n = y.length
  if (n === 0) return { predict: () => 0 }

  const tMean = (n - 1) / 2
  const yMean = mean(y)
  let numerator = 0
  let denominator = 0

  for (let t = 0; t < n; t++) {
    numerator += (t - tMean) * (y[t]! - yMean)
    denominator += (t - tMean) ** 2
  }

  const slope = denominator > 1e-12 ? numerator / denominator : 0
  const intercept = yMean - slope * tMean

  return { predict: () => intercept + slope * n }
}
