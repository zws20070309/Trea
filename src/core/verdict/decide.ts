import { mean, sd } from '@/core/math/stats'
import { mae, rmse } from '@/core/metrics/regression'
import { dieboldMariano } from '@/core/tests/dm'
import { holm } from '@/core/tests/holm'
import { correctedResampledT } from '@/core/tests/resampledT'
import type { RunResult } from '@/core/validation/run'
import { ALPHA, DELTA } from './thresholds'

export type VerdictState = 'win' | 'equivalent' | 'unclear'

export interface PairwiseVsBest {
  familyId: string
  familyLabel: string
  pRaw: number
  pAdjusted: number
  statistic: number
  meanDiff: number
  degenerate: boolean
  significant: boolean
}

export interface Verdict {
  state: VerdictState
  label: string
  headline: string
  bestFamilyId: string
  bestLabel: string
  credibleIds: string[]
  excludedIds: string[]
  pairwise: PairwiseVsBest[]
  alpha: number
  delta: number
  effect: number
  bestLoss: number
  secondLoss: number
  consistency: number
  nextSteps: string[]
}

function fallbackVerdict(message: string): Verdict {
  return {
    state: 'unclear',
    label: '无法区分',
    headline: message,
    bestFamilyId: '',
    bestLabel: '',
    credibleIds: [],
    excludedIds: [],
    pairwise: [],
    alpha: ALPHA,
    delta: DELTA,
    effect: 0,
    bestLoss: Number.NaN,
    secondLoss: Number.NaN,
    consistency: 0,
    nextSteps: ['至少需要两个可用模型才能比较。'],
  }
}

export function decide(result: RunResult, alpha = ALPHA, delta = DELTA): Verdict {
  const sorted = result.models
    .filter((model) => Number.isFinite(model.loss))
    .sort((a, b) => a.loss - b.loss)

  if (sorted.length === 0) return fallbackVerdict('没有模型成功完成验证。')
  if (sorted.length === 1) return fallbackVerdict('只有一个模型完成验证，无法比较。')

  const best = sorted[0]!
  const second = sorted[1]!
  const bestSeries = result.lossSeries[best.familyId] ?? []

  const raw = sorted.slice(1).map((model) => {
    const series = result.lossSeries[model.familyId] ?? []
    let pRaw = 1
    let statistic = 0
    let meanDiff = 0
    let degenerate = false

    if (result.mode === 'regression') {
      const test = correctedResampledT(series, bestSeries, result.testTrainRatio, 1)
      if (test) {
        pRaw = test.p
        statistic = test.statistic
        meanDiff = test.meanDiff
      } else {
        degenerate = true
      }
    } else {
      const test = dieboldMariano(series, bestSeries)
      if (test) {
        pRaw = test.p
        statistic = test.statistic
        meanDiff = test.meanDiff
        degenerate = test.degenerate
      } else {
        degenerate = true
      }
    }

    return {
      familyId: model.familyId,
      familyLabel: model.familyLabel,
      pRaw,
      statistic,
      meanDiff,
      degenerate,
    }
  })

  const adjusted = holm(
    raw.map((item) => item.pRaw),
    alpha,
  )
  const pairwise: PairwiseVsBest[] = raw.map((item, index) => ({
    ...item,
    pAdjusted: adjusted.adjusted[index] ?? 1,
    significant: adjusted.rejected[index] ?? false,
  }))

  const credibleIds = [
    best.familyId,
    ...pairwise.filter((item) => item.pAdjusted >= alpha).map((item) => item.familyId),
  ]
  const excludedIds = pairwise
    .filter((item) => item.pAdjusted < alpha)
    .map((item) => item.familyId)

  const effect = second.loss > 0 ? (second.loss - best.loss) / second.loss : 0

  const repeats = best.perRepeat.length
  let bestWins = 0
  for (let repeat = 0; repeat < repeats; repeat++) {
    let minimum = Number.POSITIVE_INFINITY
    let winner = ''
    for (const model of sorted) {
      const value = model.perRepeat[repeat]
      if (value !== undefined && Number.isFinite(value) && value < minimum) {
        minimum = value
        winner = model.familyId
      }
    }
    if (winner === best.familyId) bestWins++
  }
  const consistency = repeats > 0 ? bestWins / repeats : 0

  const credibleLabels = sorted
    .filter((model) => credibleIds.includes(model.familyId))
    .map((model) => model.familyLabel)
  const excludedLabels = sorted
    .filter((model) => excludedIds.includes(model.familyId))
    .map((model) => model.familyLabel)

  let state: VerdictState
  let label: string
  let headline: string

  if (credibleIds.length > 1) {
    state = 'unclear'
    label = '无法区分'
    headline =
      excludedLabels.length === 0
        ? `以当前样本量，${credibleLabels.join('、')} 之间无法区分。`
        : `无法区分 ${credibleLabels.join('、')}；但可以排除 ${excludedLabels.join('、')}。`
  } else if (effect >= delta) {
    state = 'win'
    label = '明确胜出'
    headline = `${best.familyLabel} 显著优于其余候选，相对主指标改善 ${(effect * 100).toFixed(1)}%。`
  } else {
    state = 'equivalent'
    label = '实用等价'
    headline = `${best.familyLabel} 统计上最好，但与次优只差 ${(effect * 100).toFixed(1)}%，低于实用阈值 ${(delta * 100).toFixed(0)}%。`
  }

  const nextSteps: string[] = []
  if (state === 'unclear') {
    const differences = bestSeries.map((value, index) => value - (result.lossSeries[second.familyId]?.[index] ?? value))
    const sdDiff = sd(differences)
    const meanDiff = Math.abs(mean(differences))
    if (meanDiff > 1e-12 && sdDiff > 1e-12) {
      const needed = Math.ceil((2 * sdDiff ** 2 * (1.96 + 0.84) ** 2) / meanDiff ** 2)
      nextSteps.push(
        needed > 1_000_000
          ? '按当前效应量与折间波动，所需样本量远超这类数据的常见规模；更现实的做法是简化模型或改用组合预测。'
          : `按当前效应量与折间波动，约需 ${needed} 个样本才能分辨（当前 ${result.n} 个）。`,
      )
    } else {
      nextSteps.push('当前差距接近噪声，增加数据之前无法给出更明确的结论。')
    }

    nextSteps.push(
      '排行榜里的「等权组合」是参考行：它不保证更准，只是降低押错单一模型的风险，不参与判定。',
    )

    const credibleModels = sorted.filter((model) => credibleIds.includes(model.familyId))
    const simplest = credibleModels.reduce((current, model) =>
      model.params < current.params ? model : current,
    )
    nextSteps.push(
      `若必须选，可信集合里最简的是「${simplest.familyLabel}」（参数规模 ${simplest.params}），过拟合风险最低。`,
    )
  }

  return {
    state,
    label,
    headline,
    bestFamilyId: best.familyId,
    bestLabel: best.familyLabel,
    credibleIds,
    excludedIds,
    pairwise,
    alpha,
    delta,
    effect,
    bestLoss: best.loss,
    secondLoss: second.loss,
    consistency,
    nextSteps,
  }
}

export interface CombinationReference {
  rmse: number
  mae: number
  loss: number
}

/** 等权组合的参考分数；基于每样本跨折平均预测，仅作参考，不参与判定 */
export function combinationReference(result: RunResult): CombinationReference | null {
  const samples = result.samplePredictions
  if (samples.length === 0 || result.models.length < 2) return null

  const ids = result.models.map((model) => model.familyId)
  const truth: number[] = []
  const predicted: number[] = []

  for (const sample of samples) {
    if (!Number.isFinite(sample.yTrue)) continue
    let sum = 0
    let count = 0
    for (const id of ids) {
      const value = sample.predictions[id]
      if (value !== undefined && Number.isFinite(value)) {
        sum += value
        count++
      }
    }
    if (count === 0) continue
    truth.push(sample.yTrue)
    predicted.push(sum / count)
  }

  if (truth.length === 0) return null
  const rmseValue = rmse(truth, predicted)
  const maeValue = mae(truth, predicted)
  return { rmse: rmseValue, mae: maeValue, loss: result.mainMetric === 'rmse' ? rmseValue : maeValue }
}
