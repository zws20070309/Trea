import { lstsq } from '@/core/math/matrix'
import { chi2UpperP } from '@/core/math/dist'
import { r2 } from '@/core/metrics/regression'

export interface BreuschPaganResult {
  statistic: number
  df: number
  p: number
}

/** Breusch-Pagan 异方差检验：残差平方对特征做辅助回归，LM = n·R² */
export function breuschPagan(
  x: number[][],
  residuals: number[],
): BreuschPaganResult | null {
  const n = x.length
  const featureCount = x[0]?.length ?? 0
  if (n < 10 || featureCount === 0) return null

  const design = x.map((row) => [1, ...row])
  const squared = residuals.map((value) => value * value)
  const beta = lstsq(design, squared)
  if (!beta) return null

  const predicted = design.map((row) => row.reduce((sum, value, i) => sum + value * beta[i]!, 0))
  const score = r2(squared, predicted)
  const statistic = n * score

  return { statistic, df: featureCount, p: chi2UpperP(statistic, featureCount) }
}
