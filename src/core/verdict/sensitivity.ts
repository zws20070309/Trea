import { mean, sd } from '@/core/math/stats'
import { runComparison, type MainMetric } from '@/core/validation/run'
import { decide, type VerdictState } from './decide'

export interface SensitivityCell {
  dropOutliers: boolean
  metric: MainMetric
  bestLabel: string
  state: VerdictState | null
  loss: number
  dropped: number
}

function filterOutliers(
  x: number[][],
  y: number[],
): { x: number[][]; y: number[]; dropped: number } {
  const n = y.length
  const keep = new Array<boolean>(n).fill(true)
  const featureCount = x[0]?.length ?? 0

  const markOutliers = (values: number[]): void => {
    const average = mean(values)
    const deviation = sd(values)
    if (deviation <= 1e-12) return
    for (let i = 0; i < n; i++) {
      if (Math.abs((values[i]! - average) / deviation) > 3) keep[i] = false
    }
  }

  for (let j = 0; j < featureCount; j++) {
    markOutliers(x.map((row) => row[j] ?? 0))
  }
  markOutliers(y)

  const keptX: number[][] = []
  const keptY: number[] = []
  for (let i = 0; i < n; i++) {
    if (!keep[i]) continue
    keptX.push(x[i]!)
    keptY.push(y[i]!)
  }

  return { x: keptX, y: keptY, dropped: n - keptY.length }
}

/**
 * 2×2 假设灵敏度：是否剔除 |z|>3 的离群点 × 主指标 RMSE / MAE。
 * 使用简化协议（单次 5 折），只用于判断结论方向，不用于精确 p 值。
 */
export function runSensitivity(input: {
  mode: 'regression' | 'forecast'
  x: number[][]
  y: number[]
  familyIds: string[]
  seed: number
  alpha: number
  delta: number
}): SensitivityCell[] {
  const cells: SensitivityCell[] = []

  for (const dropOutliers of [false, true]) {
    const data = dropOutliers
      ? filterOutliers(input.x, input.y)
      : { x: input.x, y: input.y, dropped: 0 }
    if (data.y.length < 12) continue

    for (const metric of ['rmse', 'mae'] as MainMetric[]) {
      const result = runComparison({
        mode: input.mode,
        x: data.x,
        y: data.y,
        familyIds: input.familyIds,
        repetitions: 1,
        folds: 5,
        seed: input.seed,
        mainMetric: metric,
      })
      const verdict = decide(result, input.alpha, input.delta)
      cells.push({
        dropOutliers,
        metric,
        bestLabel: verdict.bestLabel || '—',
        state: verdict.bestLabel ? verdict.state : null,
        loss: verdict.bestLoss,
        dropped: data.dropped,
      })
    }
  }

  return cells
}
