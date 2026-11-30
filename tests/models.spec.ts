import { describe, expect, it } from 'vitest'
import { lstsq } from '@/core/math/matrix'
import { fitOls } from '@/core/models/ols'
import { fitRidge } from '@/core/models/ridge'
import { fitKnn } from '@/core/models/knn'
import { fitTree } from '@/core/models/tree'
import { fitHolt, fitHoltBest, fitHoltWithInitialSearch } from '@/core/models/holt'
import { fitDrift } from '@/core/models/drift'
import { fitOlsTrend } from '@/core/models/olsTrend'
import { fitNaive } from '@/core/models/naive'

describe('线性代数', () => {
  it('QR 最小二乘解出精确直线', () => {
    const beta = lstsq(
      [
        [1, 1],
        [1, 2],
        [1, 3],
      ],
      [3, 5, 7],
    )
    expect(beta).not.toBeNull()
    expect(beta![0]).toBeCloseTo(1, 10)
    expect(beta![1]).toBeCloseTo(2, 10)
  })

  it('秩亏时返回 null 而不是给出假解', () => {
    expect(
      lstsq(
        [
          [1, 1],
          [2, 2],
          [3, 3],
        ],
        [1, 2, 3],
      ),
    ).toBeNull()
  })
})

describe('回归模型', () => {
  const x = [[1], [2], [3]]
  const y = [5, 7, 9]

  it('OLS 恢复线性关系', () => {
    const model = fitOls(x, y)
    expect(model.predict([4])).toBeCloseTo(11, 10)
  })

  it('Ridge 在 λ→0 时收敛到 OLS', () => {
    const ols = fitOls(x, y)
    const ridge = fitRidge(x, y, 1e-9)
    expect(ridge.predict([4])).toBeCloseTo(ols.predict([4]), 6)
  })

  it('kNN 在 k=n 时退化为均值', () => {
    const model = fitKnn(
      [[1], [2], [3]],
      [10, 20, 30],
      3,
    )
    expect(model.predict([100])).toBeCloseTo(20, 10)
  })

  it('树深度为 0 时输出均值', () => {
    const model = fitTree(x, y, 0, 1)
    expect(model.predict([100])).toBeCloseTo(7, 10)
  })
})

describe('时序模型', () => {
  it('Holt 在 α=1、β=0 时退化为 Naive', () => {
    const series = [3, 5, 9, 4]
    expect(fitHolt(series, 1, 0).predict()).toBeCloseTo(fitNaive(series).predict(), 10)
  })

  it('Holt 网格搜索给出合法参数', () => {
    const fit = fitHoltBest([1, 2, 3, 4, 5, 6, 7, 8])
    expect(fit.alpha).toBeGreaterThanOrEqual(0.05)
    expect(fit.beta).toBeGreaterThanOrEqual(0.05)
    expect(Number.isFinite(fit.predictor.predict())).toBe(true)
  })

  it('Holt 在初始窗口定参后固定，不随窗口扩展重搜', () => {
    const initial = [1, 2, 3, 4, 5, 6, 7, 8]
    const expanded = [...initial, 20, 1, 18]
    const fitter = fitHoltWithInitialSearch(initial)
    const fixed = fitHoltBest(initial)
    expect(fitter(expanded).predict()).toBeCloseTo(
      fitHolt(expanded, fixed.alpha, fixed.beta).predict(),
      10,
    )
  })

  it('Drift 沿首尾连线外推一步', () => {
    expect(fitDrift([1, 2, 3]).predict()).toBeCloseTo(4, 10)
  })

  it('OLS 趋势对等距序列外推一步', () => {
    expect(fitOlsTrend([1, 2, 3]).predict()).toBeCloseTo(4, 10)
  })
})
