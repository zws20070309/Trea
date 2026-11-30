import { mulberry32 } from '@/core/math/prng'
import { mae, r2, rmse } from '@/core/metrics/regression'
import { canUseMape, mape, mase } from '@/core/metrics/forecast'
import type { ForecastPredictor, Predictor } from '@/core/types'
import type { ForecastCandidate, ModelFamily, RegressionCandidate } from '@/core/models/registry'
import { familiesFor } from '@/core/models/registry'
import { fitHoltWithInitialSearch } from '@/core/models/holt'
import { makeRepeatedFolds } from './kfold'
import { rollingOrigins } from './rolling'

export type MainMetric = 'rmse' | 'mae'

export interface FoldMetrics {
  repeat: number
  fold: number
  rmse: number
  mae: number
  r2: number
  mase: number | null
  mape: number | null
}

export interface ModelRun {
  familyId: string
  familyLabel: string
  candidateId: string
  candidateLabel: string
  params: number
  /** 主指标的折均值，用于排序 */
  loss: number
  folds: FoldMetrics[]
  /** 每个重复的主指标均值，用于「重复间最优一致性」 */
  perRepeat: number[]
  summary: {
    rmse: number
    mae: number
    r2: number
    mase: number | null
    mape: number | null
  }
}

export interface SamplePrediction {
  index: number
  yTrue: number
  predictions: Record<string, number>
}

export interface ExportBlock {
  indices: number[]
  yTrue: number[]
  predictions: Record<string, number[]>
}

export interface RunConfig {
  mode: 'regression' | 'forecast'
  x: number[][]
  y: number[]
  familyIds: string[]
  repetitions: number
  folds: number
  seed: number
  mainMetric: MainMetric
  /** 内层超参搜索折数，默认 3 */
  innerFolds?: number
  onProgress?: (done: number, total: number) => void
}

export interface RunResult {
  mode: 'regression' | 'forecast'
  seed: number
  repetitions: number
  folds: number
  mainMetric: MainMetric
  /** 样本量，用于效应量与所需样本的换算 */
  n: number
  models: ModelRun[]
  samplePredictions: SamplePrediction[]
  exportBlock: ExportBlock | null
  /** 回归：逐折损失；时序：逐点损失。供 M4 做配对检验 */
  lossSeries: Record<string, number[]>
  /** 外层折的测试/训练规模比，供 Nadeau-Bengio 修正 */
  testTrainRatio: number
  elapsedMs: number
}

function pickCandidate(
  family: Extract<ModelFamily, { kind: 'regression' }>,
  xTrain: number[][],
  yTrain: number[],
  innerFolds: number,
  seed: number,
  mainMetric: MainMetric,
): RegressionCandidate {
  const candidates = family.candidates
  if (candidates.length === 1 || xTrain.length < innerFolds * 2) return candidates[0]!

  const inner = makeRepeatedFolds(xTrain.length, innerFolds, 1, seed)
  let best = candidates[0]!
  let bestScore = Number.POSITIVE_INFINITY

  for (const candidate of candidates) {
    let sum = 0
    let count = 0
    for (const fold of inner) {
      try {
        const model = candidate.fit(
          fold.train.map((index) => xTrain[index]!),
          fold.train.map((index) => yTrain[index]!),
        )
        const truth = fold.test.map((index) => yTrain[index]!)
        const predicted = fold.test.map((index) => model.predict(xTrain[index]!))
        const loss = mainMetric === 'rmse' ? rmse(truth, predicted) : mae(truth, predicted)
        if (Number.isFinite(loss)) {
          sum += loss
          count++
        }
      } catch {
        // 单个候选失败不影响同家族其他候选
      }
    }
    const score = count > 0 ? sum / count : Number.POSITIVE_INFINITY
    if (score < bestScore) {
      bestScore = score
      best = candidate
    }
  }

  return best
}

function meanOf(values: number[]): number {
  const finite = values.filter((value) => Number.isFinite(value))
  if (finite.length === 0) return Number.NaN
  return finite.reduce((sum, value) => sum + value, 0) / finite.length
}

export function runComparison(config: RunConfig): RunResult {
  const started = Date.now()
  const families = familiesFor(config.mode).filter((family) =>
    config.familyIds.includes(family.id),
  )

  const models: ModelRun[] = []
  const exportPredictions: Record<string, number[]> = {}
  let exportIndices: number[] = []
  let exportTruth: number[] = []
  const lossSeries: Record<string, number[]> = {}

  const sumMap = new Map<number, Record<string, number>>()
  const countMap = new Map<number, Record<string, number>>()

  function recordPrediction(index: number, familyId: string, value: number): void {
    const sums = sumMap.get(index) ?? {}
    sums[familyId] = (sums[familyId] ?? 0) + value
    sumMap.set(index, sums)
    const counts = countMap.get(index) ?? {}
    counts[familyId] = (counts[familyId] ?? 0) + 1
    countMap.set(index, counts)
  }

  const n = config.y.length
  const foldSeed = mulberry32(config.seed ^ 0x9e3779b9)

  if (config.mode === 'regression') {
    const folds = makeRepeatedFolds(n, config.folds, config.repetitions, config.seed)
    const total = folds.length * families.length
    let done = 0
    const innerFolds = Math.max(2, Math.min(config.innerFolds ?? 3, config.folds - 1))

    for (const family of families) {
      if (family.kind !== 'regression') continue

      const foldRows: FoldMetrics[] = []
      const perRepeat = new Map<number, number[]>()
      const foldLosses: number[] = []
      const candidateCounts = new Map<
        string,
        { id: string; label: string; count: number; params: number }
      >()
      let collected = false

      for (const fold of folds) {
        const seed = Math.floor(foldSeed() * 2 ** 31)
        try {
          const xTrain = fold.train.map((index) => config.x[index]!)
          const yTrain = fold.train.map((index) => config.y[index]!)
          const candidate = pickCandidate(family, xTrain, yTrain, innerFolds, seed, config.mainMetric)
          const model: Predictor = candidate.fit(xTrain, yTrain)

          const truth = fold.test.map((index) => config.y[index]!)
          const predicted = fold.test.map((index) => model.predict(config.x[index]!))

          const foldRmse = rmse(truth, predicted)
          const foldMae = mae(truth, predicted)
          const foldR2 = r2(truth, predicted)
          const primary = config.mainMetric === 'rmse' ? foldRmse : foldMae

          foldRows.push({
            repeat: fold.repeat,
            fold: fold.fold,
            rmse: foldRmse,
            mae: foldMae,
            r2: foldR2,
            mase: null,
            mape: null,
          })
          foldLosses.push(primary)

          const list = perRepeat.get(fold.repeat) ?? []
          list.push(primary)
          perRepeat.set(fold.repeat, list)

          for (let i = 0; i < fold.test.length; i++) {
            recordPrediction(fold.test[i]!, family.id, predicted[i]!)
          }

          if (fold.repeat === 0 && fold.fold === 0 && !collected) {
            collected = true
            exportIndices = fold.test.slice()
            exportTruth = truth.slice()
            exportPredictions[family.id] = predicted.slice()
          }

          candidateCounts.set(candidate.id, {
            id: candidate.id,
            label: candidate.label,
            count: (candidateCounts.get(candidate.id)?.count ?? 0) + 1,
            params: candidate.params(config.x[0]?.length ?? 0),
          })
        } catch {
          // 该折失败，跳过
        }

        done++
        config.onProgress?.(done, total)
      }

      const repeatMeans = [...perRepeat.keys()]
        .sort((a, b) => a - b)
        .map((key) => meanOf(perRepeat.get(key) ?? []))

      const chosen = [...candidateCounts.values()].sort((a, b) => b.count - a.count)[0]
      const candidateLabel =
        chosen && candidateCounts.size > 1
          ? `${chosen.label}（按折自选，最常见 ${chosen.count}/${foldRows.length} 折）`
          : (chosen?.label ?? '')

      models.push({
        familyId: family.id,
        familyLabel: family.label,
        candidateId: chosen?.id ?? '',
        candidateLabel,
        params: chosen?.params ?? 0,
        loss: meanOf(foldLosses),
        folds: foldRows,
        perRepeat: repeatMeans,
        summary: {
          rmse: meanOf(foldRows.map((row) => row.rmse)),
          mae: meanOf(foldRows.map((row) => row.mae)),
          r2: meanOf(foldRows.map((row) => row.r2)),
          mase: null,
          mape: null,
        },
      })
      lossSeries[family.id] = foldLosses
    }

    return {
      mode: 'regression',
      seed: config.seed,
      repetitions: config.repetitions,
      folds: config.folds,
      mainMetric: config.mainMetric,
      n,
      models,
      samplePredictions: buildSamples(sumMap, countMap, config.y),
      exportBlock:
        exportIndices.length > 0
          ? { indices: exportIndices, yTrue: exportTruth, predictions: exportPredictions }
          : null,
      lossSeries,
      testTrainRatio: 1 / (config.folds - 1),
      elapsedMs: Date.now() - started,
    }
  }

  const splits = rollingOrigins(n)
  const total = splits.length * families.length
  let done = 0

  for (const family of families) {
    if (family.kind !== 'forecast') continue

    const candidate: ForecastCandidate = family.candidates[0]!
    const predictions: number[] = []
    const truths: number[] = []
    const indices: number[] = []
    let trainScale: number[] = []
    /** Holt 只在初始窗口定参，之后固定，避免每个测试点重复网格搜索 */
    let holtFitter: ((series: number[]) => ForecastPredictor) | null = null

    try {
      for (const split of splits) {
        const yTrain = config.y.slice(0, split.trainEnd)
        if (trainScale.length === 0) trainScale = yTrain
        const model =
          family.id === 'holt'
            ? (holtFitter ??= fitHoltWithInitialSearch(yTrain))(yTrain)
            : candidate.fit(yTrain)
        const value = model.predict()
        predictions.push(value)
        truths.push(config.y[split.testIndex]!)
        indices.push(split.testIndex)
        recordPrediction(split.testIndex, family.id, value)
        done++
        config.onProgress?.(done, total)
      }
    } catch {
      // 整个家族失败
    }

    if (predictions.length === 0) continue

    const foldRmse = rmse(truths, predictions)
    const foldMae = mae(truths, predictions)
    const foldR2 = r2(truths, predictions)
    const foldMase = mase(truths, predictions, trainScale)
    const foldMape = canUseMape(truths) ? mape(truths, predictions) : null
    const primary = config.mainMetric === 'rmse' ? foldRmse : foldMae

    models.push({
      familyId: family.id,
      familyLabel: family.label,
      candidateId: candidate.id,
      candidateLabel: candidate.label,
      params: candidate.params(),
      loss: primary,
      folds: [
        {
          repeat: 0,
          fold: 0,
          rmse: foldRmse,
          mae: foldMae,
          r2: foldR2,
          mase: foldMase,
          mape: foldMape,
        },
      ],
      perRepeat: [primary],
      summary: {
        rmse: foldRmse,
        mae: foldMae,
        r2: foldR2,
        mase: foldMase,
        mape: foldMape,
      },
    })

    lossSeries[family.id] = predictions.map((value, i) =>
      config.mainMetric === 'rmse' ? (truths[i]! - value) ** 2 : Math.abs(truths[i]! - value),
    )

    exportIndices = indices.slice()
    exportTruth = truths.slice()
    exportPredictions[family.id] = predictions.slice()
  }

  return {
    mode: 'forecast',
    seed: config.seed,
    repetitions: config.repetitions,
    folds: config.folds,
    mainMetric: config.mainMetric,
    n,
    models,
    samplePredictions: buildSamples(sumMap, countMap, config.y),
    exportBlock:
      exportIndices.length > 0
        ? { indices: exportIndices, yTrue: exportTruth, predictions: exportPredictions }
        : null,
    lossSeries,
    testTrainRatio: 0,
    elapsedMs: Date.now() - started,
  }
}

function buildSamples(
  sumMap: Map<number, Record<string, number>>,
  countMap: Map<number, Record<string, number>>,
  y: number[],
): SamplePrediction[] {
  return [...sumMap.keys()]
    .sort((a, b) => a - b)
    .map((index) => {
      const sums = sumMap.get(index) ?? {}
      const counts = countMap.get(index) ?? {}
      const predictions: Record<string, number> = {}
      for (const key of Object.keys(sums)) {
        predictions[key] = sums[key]! / Math.max(1, counts[key] ?? 1)
      }
      return { index, yTrue: y[index]!, predictions }
    })
}
