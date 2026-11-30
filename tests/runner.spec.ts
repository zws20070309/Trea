import { describe, expect, it } from 'vitest'
import { runComparison } from '@/core/validation/run'

function linearSeries(n: number): { x: number[][]; y: number[] } {
  const x: number[][] = []
  const y: number[] = []
  for (let i = 0; i < n; i++) {
    x.push([i, Math.sin(i)])
    y.push(2 + 3 * i + 0.4 * Math.sin(i * 1.7))
  }
  return { x, y }
}

describe('对比运行器', () => {
  it('回归模式产出逐折指标与导出块', () => {
    const { x, y } = linearSeries(60)
    const result = runComparison({
      mode: 'regression',
      x,
      y,
      familyIds: ['ols', 'tree'],
      repetitions: 2,
      folds: 5,
      seed: 7,
      mainMetric: 'rmse',
    })

    expect(result.models).toHaveLength(2)
    expect(result.lossSeries['ols']).toHaveLength(10)
    expect(result.exportBlock?.indices.length).toBe(12)
    for (const model of result.models) {
      expect(Number.isFinite(model.loss)).toBe(true)
      expect(model.folds).toHaveLength(10)
      expect(model.perRepeat).toHaveLength(2)
    }

    const ols = result.models.find((model) => model.familyId === 'ols')!
    const tree = result.models.find((model) => model.familyId === 'tree')!
    expect(ols.loss).toBeLessThan(tree.loss)
  })

  it('同一 seed 两次运行结果一致', () => {
    const { x, y } = linearSeries(40)
    const config = {
      mode: 'regression' as const,
      x,
      y,
      familyIds: ['ols'],
      repetitions: 2,
      folds: 4,
      seed: 123,
      mainMetric: 'rmse' as const,
    }
    const first = runComparison(config)
    const second = runComparison(config)
    expect(first.models[0]!.loss).toBe(second.models[0]!.loss)
    expect(first.lossSeries['ols']).toEqual(second.lossSeries['ols'])
  })

  it('时序模式在每个测试点只预测一次', () => {
    const { y } = linearSeries(40)
    const result = runComparison({
      mode: 'forecast',
      x: [],
      y,
      familyIds: ['naive', 'drift', 'ols-trend'],
      repetitions: 1,
      folds: 5,
      seed: 3,
      mainMetric: 'rmse',
    })

    expect(result.models).toHaveLength(3)
    expect(result.exportBlock?.indices.length).toBe(12)
    expect(result.samplePredictions.length).toBe(12)

    const trend = result.models.find((model) => model.familyId === 'ols-trend')!
    const naive = result.models.find((model) => model.familyId === 'naive')!
    expect(trend.loss).toBeLessThan(naive.loss)
    expect(result.lossSeries['naive']).toHaveLength(12)
  })
})
