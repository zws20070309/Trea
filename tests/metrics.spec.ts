import { describe, expect, it } from 'vitest'
import { mae, r2, rmse } from '@/core/metrics/regression'
import { canUseMape, mape, mase } from '@/core/metrics/forecast'
import { meanOfFoldMetrics } from '@/core/metrics/aggregate'

describe('回归指标', () => {
  it('RMSE 与 MAE', () => {
    expect(rmse([1, 2], [1, 3])).toBeCloseTo(Math.SQRT1_2, 10)
    expect(mae([1, 2], [1, 3])).toBeCloseTo(0.5, 10)
  })

  it('完美预测的 R² 为 1，常数目标返回 NaN', () => {
    expect(r2([1, 2, 3], [1, 2, 3])).toBe(1)
    expect(r2([2, 2, 2], [2, 2, 2])).toBeNaN()
    expect(r2([2, 2, 2], [2, 2, 3])).toBeNaN()
  })

  it('长度不一致时抛出包含两个长度的错误', () => {
    expect(() => rmse([1, 2, 3], [1])).toThrow(
      '指标计算失败：预测长度 1 与真值长度 3 不一致',
    )
    expect(() => mae([1, 2, 3], [1])).toThrow(
      '指标计算失败：预测长度 1 与真值长度 3 不一致',
    )
    expect(() => r2([1, 2, 3], [1])).toThrow(
      '指标计算失败：预测长度 1 与真值长度 3 不一致',
    )
  })

  it('空数组返回 NaN', () => {
    expect(rmse([], [])).toBeNaN()
    expect(mae([], [])).toBeNaN()
    expect(r2([], [])).toBeNaN()
  })
})

describe('时序指标', () => {
  it('目标远离 0 时才允许 MAPE', () => {
    expect(canUseMape([0, 100])).toBe(false)
    expect(canUseMape([100, 200])).toBe(true)
  })

  it('MAPE 计算为百分比', () => {
    expect(mape([100, 200], [110, 180])).toBeCloseTo(10, 10)
  })

  it('MASE 以训练段一阶差分为尺度', () => {
    expect(mase([5], [5.5], [1, 2, 3, 4])).toBeCloseTo(0.5, 10)
  })
})

describe('聚合口径', () => {
  it('折均值为默认口径，忽略非有限值', () => {
    expect(meanOfFoldMetrics([1, 2, Number.NaN, 3])).toBeCloseTo(2, 10)
    expect(meanOfFoldMetrics([])).toBeNaN()
  })
})
