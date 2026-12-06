import { describe, expect, it } from 'vitest'
import { chi2UpperP, tQuantile, tTwoSidedP } from '@/core/math/dist'
import { mulberry32 } from '@/core/math/prng'
import { holm } from '@/core/tests/holm'
import { dieboldMariano } from '@/core/tests/dm'
import { correctedResampledT } from '@/core/tests/resampledT'
import { ljungBox } from '@/core/tests/ljungBox'
import { makeRepeatedFolds } from '@/core/validation/kfold'
import { rollingOrigins } from '@/core/validation/rolling'
import { vif } from '@/core/diagnose/vif'
import { breuschPagan } from '@/core/diagnose/residual'

describe('分布函数', () => {
  it('t 分位数与双侧 p 值互相吻合', () => {
    expect(tTwoSidedP(2.228, 10)).toBeCloseTo(0.05, 2)
    expect(tQuantile(0.95, 10)).toBeCloseTo(2.228, 2)
  })

  it('卡方上尾概率', () => {
    expect(chi2UpperP(3.841, 1)).toBeCloseTo(0.05, 2)
    expect(chi2UpperP(11.07, 5)).toBeCloseTo(0.05, 2)
  })
})

describe('Holm 校正', () => {
  it('按步下降控制族错误率', () => {
    const result = holm([0.01, 0.04, 0.03], 0.05)
    expect(result.rejected).toEqual([true, false, false])
    expect(result.adjusted[0]).toBeCloseTo(0.03, 10)
    expect(result.adjusted[1]).toBeCloseTo(0.06, 10)
    expect(result.adjusted[2]).toBeCloseTo(0.06, 10)
  })
})

describe('Diebold-Mariano', () => {
  it('完全相同的损失序列给出 p=1', () => {
    const result = dieboldMariano([1, 2, 3, 4, 5], [1, 2, 3, 4, 5])
    expect(result?.p).toBe(1)
    expect(result?.degenerate).toBe(false)
  })

  it('恒定差值退化为不可检验', () => {
    const result = dieboldMariano([2, 3, 4, 5, 6], [1, 2, 3, 4, 5])
    expect(result?.degenerate).toBe(true)
  })
})

describe('校正重采样 t 检验', () => {
  it('比朴素标准误更保守', () => {
    const a = [1.0, 1.1, 0.9, 1.05, 0.95]
    const b = [1.2, 1.25, 1.15, 1.3, 1.1]
    const result = correctedResampledT(a, b, 100, 400)!
    const meanDiff = a.reduce((s, v, i) => s + (v - b[i]!), 0) / a.length
    let variance = 0
    for (let i = 0; i < a.length; i++) variance += (a[i]! - b[i]! - meanDiff) ** 2
    variance /= a.length - 1
    const naiveSe = Math.sqrt(variance / a.length)
    const naiveP = tTwoSidedP(meanDiff / naiveSe, a.length - 1)
    expect(result.se).toBeGreaterThan(naiveSe)
    expect(result.p).toBeGreaterThan(naiveP)
  })
})

describe('Ljung-Box', () => {
  it('白噪声不显著，强自相关显著', () => {
    const random = mulberry32(2024)
    const white = Array.from({ length: 80 }, () => random() - 0.5)
    const trend = Array.from({ length: 80 }, (_, i) => i + Math.sin(i) * 0.01)
    expect(ljungBox(white)!.p).toBeGreaterThan(0.05)
    expect(ljungBox(trend)!.p).toBeLessThan(0.01)
  })
})

describe('切分', () => {
  it('重复 K 折互不重叠且覆盖全部样本', () => {
    const folds = makeRepeatedFolds(20, 5, 2, 42)
    expect(folds).toHaveLength(10)
    for (const fold of folds) {
      expect(fold.train.length + fold.test.length).toBe(20)
      const overlap = fold.test.filter((index) => fold.train.includes(index))
      expect(overlap).toHaveLength(0)
    }
  })

  it('滚动原点严格后置', () => {
    const splits = rollingOrigins(40)
    expect(splits).toHaveLength(12)
    expect(splits.every((split) => split.testIndex === split.trainEnd)).toBe(true)
  })
})

describe('诊断', () => {
  it('完全共线的特征 VIF 为无穷', () => {
    const values = vif([
      [1, 2],
      [2, 4],
      [3, 6],
      [4, 8],
    ])
    expect(values[0]).toBe(Number.POSITIVE_INFINITY)
  })

  it('异方差被 Breusch-Pagan 识别', () => {
    const x = Array.from({ length: 60 }, (_, i) => [i + 1])
    const residuals = x.map((row) => {
      const value = row[0]!
      return value * Math.sin(value * 3.7) * 0.4
    })
    const result = breuschPagan(x, residuals)
    expect(result).not.toBeNull()
    expect(result!.p).toBeLessThan(0.05)
  })
})
