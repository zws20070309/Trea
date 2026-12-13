import { describe, expect, it } from 'vitest'
import type { RunResult } from '@/core/validation/run'
import { runComparison } from '@/core/validation/run'
import { combinationReference, decide } from '@/core/verdict/decide'
import { buildReasons } from '@/core/verdict/reasons'
import { runSensitivity } from '@/core/verdict/sensitivity'

function makeResult(
  losses: Record<string, number[]>,
  options: {
    mode?: 'regression' | 'forecast'
    repeats?: number
    n?: number
    params?: Record<string, number>
  } = {},
): RunResult {
  const mode = options.mode ?? 'regression'
  const n = options.n ?? 200
  const repeats = options.repeats ?? 2

  const models = Object.entries(losses).map(([id, series]) => {
    const chunk = Math.ceil(series.length / repeats)
    const perRepeat: number[] = []
    for (let repeat = 0; repeat < repeats; repeat++) {
      const part = series.slice(repeat * chunk, (repeat + 1) * chunk)
      if (part.length > 0) perRepeat.push(part.reduce((sum, value) => sum + value, 0) / part.length)
    }
    const meanLoss = series.reduce((sum, value) => sum + value, 0) / series.length
    return {
      familyId: id,
      familyLabel: id.toUpperCase(),
      candidateId: id,
      candidateLabel: id.toUpperCase(),
      params: options.params?.[id] ?? 2,
      loss: meanLoss,
      folds: series.map((value, index) => ({
        repeat: Math.floor(index / 5),
        fold: index % 5,
        rmse: value,
        mae: value,
        r2: 0,
        mase: null,
        mape: null,
      })),
      perRepeat,
      summary: { rmse: meanLoss, mae: meanLoss, r2: 0, mase: null, mape: null },
    }
  })

  return {
    mode,
    seed: 1,
    repetitions: repeats,
    folds: 5,
    mainMetric: 'rmse',
    n,
    models,
    samplePredictions: [],
    exportBlock: null,
    lossSeries: losses,
    testTrainRatio: 0.25,
    elapsedMs: 0,
  }
}

const BASE = [1, 1.02, 0.98, 1.01, 0.99, 1.0, 1.01, 0.99, 1.02, 0.98]

describe('三态判定', () => {
  it('差距大且显著 → 观察改善超过门槛', () => {
    const verdict = decide(makeResult({ a: BASE, b: BASE.map((value) => value * 2) }))
    expect(verdict.state).toBe('win')
    expect(verdict.label).toBe('观察改善超过门槛')
    expect(verdict.effect).toBeGreaterThan(0.4)
    expect(verdict.credibleIds).toEqual(['a'])
  })

  it('显著但差距小于事前门槛 → 观察改善未达门槛', () => {
    const verdict = decide(
      makeResult({ a: BASE, b: BASE.map((value) => value * 1.008 + 0.001) }),
    )
    expect(verdict.state).toBe('equivalent')
    expect(verdict.label).toBe('观察改善未达门槛')
    expect(verdict.effect).toBeLessThan(0.05)
  })

  it('差异淹没在波动里 → 无法区分，并给出三条出路', () => {
    const noisy = [1, 1.5, 0.5, 1.2, 0.8, 1.1, 0.9, 1.3, 0.7, 1.05]
    const shifted = noisy.map((value) => value + 0.05)
    const verdict = decide(makeResult({ a: noisy, b: shifted }))
    expect(verdict.state).toBe('unclear')
    expect(verdict.nextSteps).toHaveLength(3)
    expect(verdict.headline.length).toBeGreaterThan(0)
  })

  it('可信集合与排除集合覆盖全部候选', () => {
    const verdict = decide(
      makeResult({
        a: BASE,
        b: BASE.map((value) => value * 2),
        c: BASE.map((value) => value * 1.01),
      }),
    )
    expect(verdict.pairwise).toHaveLength(2)
    expect(verdict.credibleIds.length + verdict.excludedIds.length).toBe(3)
    expect(verdict.credibleIds).toContain('a')
  })

  it('只有一个模型时不硬下结论', () => {
    const verdict = decide(makeResult({ a: BASE }))
    expect(verdict.state).toBe('unclear')
  })
})

describe('共同成功子集（探索性）', () => {
  /** 覆盖不足：b 只完成前 8 个评测单元，a 完成 10 个 */
  function partialResult(): RunResult {
    const result = makeResult({ a: BASE, b: BASE.slice(0, 8) })
    const keys = (length: number) =>
      Array.from({ length }, (_, index) => `r${Math.floor(index / 5)}f${index % 5}`)
    result.lossKeys = { a: keys(BASE.length), b: keys(8) }
    const b = result.models.find((model) => model.familyId === 'b')!
    b.plannedFolds = 10
    b.completedFolds = 8
    b.failedFolds = 2
    b.failures = [
      { key: 'r1f3', repeat: 1, fold: 3, testDigest: 'n=20', code: 'fit_error', reason: '拟合失败' },
      { key: 'r1f4', repeat: 1, fold: 4, testDigest: 'n=20', code: 'fit_error', reason: '拟合失败' },
    ]
    return result
  }

  it('覆盖不足时默认不生成，开启后共同键数与描述性指标正确', () => {
    const result = partialResult()
    const base = decide(result)
    expect(base.status).toBe('coverage')
    expect(base.descriptiveOnly).toBe(true)
    expect(base.commonSubset).toBeUndefined()

    const exploratory = decide(result, 0.05, 0.05, { commonSubset: true })
    const subset = exploratory.commonSubset!
    expect(subset.available).toBe(true)
    expect(subset.count).toBe(8)
    expect(subset.keys).toHaveLength(8)
    expect(subset.modelCount).toBe(2)
    expect(subset.plannedUnits).toBe(10)
    expect(subset.metrics.map((item) => item.familyId)).toEqual(['a', 'b'])
    for (const metric of subset.metrics) expect(metric.matched).toBe(8)

    // 共同子集里 a 只用到前 8 折，不能拿全量 10 折的分数冒充
    const expectedA = BASE.slice(0, 8).reduce((sum, value) => sum + value, 0) / 8
    expect(subset.metrics[0]!.loss).toBeCloseTo(expectedA, 10)
    expect(subset.missingNote).toContain('共同完成 8 个')
    expect(subset.missingNote).toContain('其余 2 个')
    expect(subset.warning).toContain('仅供探索')

    // 不改变默认的「暂不判定」结论与可信集合
    expect(exploratory.state).toBe(base.state)
    expect(exploratory.label).toBe(base.label)
    expect(exploratory.headline).toBe(base.headline)
    expect(exploratory.credibleIds).toEqual(base.credibleIds)
    expect(exploratory.excludedIds).toEqual(base.excludedIds)
  })

  it('候选不足 2 个、共同键为 0 或缺少单元编号时只给不可用原因', () => {
    const single = decide(makeResult({ a: BASE }), 0.05, 0.05, { commonSubset: true })
    expect(single.commonSubset?.available).toBe(false)
    expect(single.commonSubset?.reason).toContain('2 个候选')
    expect(single.commonSubset?.metrics).toEqual([])

    const disjoint = makeResult({ a: BASE, b: BASE })
    disjoint.lossKeys = {
      a: Array.from({ length: 10 }, (_, index) => `t${index}`),
      b: Array.from({ length: 10 }, (_, index) => `t${index + 100}`),
    }
    const empty = decide(disjoint, 0.05, 0.05, { commonSubset: true })
    expect(empty.commonSubset?.available).toBe(false)
    expect(empty.commonSubset?.count).toBe(0)
    expect(empty.commonSubset?.reason).toContain('共同完成')
    expect(empty.commonSubset?.metrics).toEqual([])

    const noKeys = decide(makeResult({ a: BASE, b: BASE }), 0.05, 0.05, { commonSubset: true })
    expect(noKeys.commonSubset?.available).toBe(false)
    expect(noKeys.commonSubset?.reason).toContain('lossKeys')
  })
})

describe('等权组合参考行', () => {
  it('基于每样本平均预测给出参考分数', () => {
    const result = makeResult({ a: BASE, b: BASE.map((value) => value * 2) })
    result.samplePredictions = [
      { index: 0, yTrue: 10, predictions: { a: 9, b: 8 } },
      { index: 1, yTrue: 20, predictions: { a: 19, b: 18 } },
    ]
    const reference = combinationReference(result)
    expect(reference).not.toBeNull()
    expect(reference!.rmse).toBeGreaterThan(0)
    expect(reference!.rmse).toBeLessThan(2)
  })
})

describe('解释规则', () => {
  it('R1 在小样本时触发', () => {
    const result = makeResult({ a: BASE, b: BASE.map((value) => value * 1.01) }, { n: 20 })
    const verdict = decide(result)
    const reasons = buildReasons({
      result,
      verdict,
      x: Array.from({ length: 20 }, (_, i) => [i, i * 2, i * 3]),
      y: Array.from({ length: 20 }, (_, i) => i * 1.5),
    })
    expect(reasons.some((reason) => reason.id === 'R1')).toBe(true)
    expect(reasons.find((reason) => reason.id === 'R1')?.severity).toBe('high')
  })

  it('R2 在折间波动大时触发', () => {
    const volatile = [0.2, 1.2, 0.2, 1.2, 0.2, 1.2, 0.2, 1.2, 0.2, 1.2]
    const result = makeResult({ a: volatile, b: volatile.map((value) => value * 1.2) })
    const verdict = decide(result)
    const reasons = buildReasons({ result, verdict, x: [], y: [] })
    expect(reasons.some((reason) => reason.id === 'R2')).toBe(true)
    expect(reasons.find((reason) => reason.id === 'R2')?.severity).toBe('medium')
  })
})

describe('候选独立性', () => {
  /**
   * 内层超参搜索的随机流目前由 runComparison 里一个全局 foldSeed 按「家族 × 折」顺序消费，
   * 多选一个排在前面的家族就会把 kNN 拿到的种子整体错位：同一份数据、同一个 seed，
   * kNN 的逐折 RMSE 却变了。种子应当由「全局种子 + 重复号 + 外折号」派生，与选中哪些家族无关。
   */
  it('多选一个 OLS 家族不改变 kNN 的逐折 RMSE 与导出预测', () => {
    const x: number[][] = []
    const y: number[] = []
    for (let i = 0; i < 40; i++) {
      x.push([i, Math.sin(i)])
      y.push(2 + 3 * i + 0.4 * Math.sin(i * 1.7))
    }
    const base = {
      mode: 'regression' as const,
      x,
      y,
      repetitions: 2,
      folds: 5,
      seed: 42,
      mainMetric: 'rmse' as const,
    }
    const withoutOls = runComparison({ ...base, familyIds: ['knn', 'tree'] })
    const withOls = runComparison({ ...base, familyIds: ['ols', 'knn', 'tree'] })

    const knnA = withoutOls.models.find((model) => model.familyId === 'knn')!
    const knnB = withOls.models.find((model) => model.familyId === 'knn')!
    expect(withoutOls.models).toHaveLength(2)
    expect(withOls.models).toHaveLength(3)

    expect(knnB.folds.map((fold) => fold.rmse)).toEqual(knnA.folds.map((fold) => fold.rmse))
    expect(withOls.exportBlock?.indices).toEqual(withoutOls.exportBlock?.indices)
    expect(withOls.exportBlock?.predictions['knn']).toEqual(
      withoutOls.exportBlock?.predictions['knn'],
    )
    expect(withOls.lossSeries['knn']).toEqual(withoutOls.lossSeries['knn'])
  })
})

describe('假设灵敏度', () => {
  it('2×2 网格返回四个格子', () => {
    const x = Array.from({ length: 40 }, (_, i) => [i, Math.sin(i)])
    const y = x.map(([value]) => 2 + 3 * value! + Math.sin(value! * 1.3) * 0.4)
    const cells = runSensitivity({
      mode: 'regression',
      x,
      y,
      familyIds: ['ols', 'tree'],
      seed: 11,
      alpha: 0.05,
      delta: 0.05,
    })
    expect(cells).toHaveLength(4)
    for (const cell of cells) {
      expect(cell.bestLabel.length).toBeGreaterThan(0)
      expect(Number.isFinite(cell.loss)).toBe(true)
    }
  })
})
