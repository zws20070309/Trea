import { lstsq } from '@/core/math/matrix'
import { r2 } from '@/core/metrics/regression'

/**
 * 方差膨胀因子：对每个特征用其余特征做回归，VIF = 1/(1−R²)。
 * 当某特征可被其余特征完全解释时返回 Infinity。
 */
export function vif(x: number[][]): number[] {
  const featureCount = x[0]?.length ?? 0
  const values: number[] = []

  for (let target = 0; target < featureCount; target++) {
    const design = x.map((row) => {
      const features = [1]
      for (let j = 0; j < featureCount; j++) {
        if (j !== target) features.push(row[j] ?? 0)
      }
      return features
    })
    const truth = x.map((row) => row[target] ?? 0)
    const beta = lstsq(design, truth)

    if (!beta) {
      values.push(Number.POSITIVE_INFINITY)
      continue
    }

    const predicted = design.map((row) => row.reduce((sum, value, i) => sum + value * beta[i]!, 0))
    const score = r2(truth, predicted)
    values.push(score >= 1 - 1e-12 ? Number.POSITIVE_INFINITY : 1 / (1 - score))
  }

  return values
}
