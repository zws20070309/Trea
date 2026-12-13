import { describe, expect, it } from 'vitest'
import { runComparison } from '@/core/validation/run'
import { protocolFor } from '@/core/prepare'
import { decide } from '@/core/verdict/decide'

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

  /**
   * 40 行里只有第 0 行有 z=1，其余 39 行 z=0：
   * 一旦第 0 行被划进测试集，训练集里 z 列全为 0，设计矩阵秩亏，OLS 在该折抛错。
   * 旧实现把失败折 catch 掉、用剩下的折求均值，覆盖率 80% 却照样判「明确胜出」。
   */
  it('OLS 有折跑不通时不得给出「明确胜出」，并要保留失败折与覆盖率', () => {
    const n = 40
    const x: number[][] = []
    const y: number[] = []
    for (let i = 0; i < n; i++) {
      const z = i === 0 ? 1 : 0
      x.push([i, z])
      y.push(2 + 3 * i + 100 * z + Math.sin(i))
    }
    const protocol = protocolFor(n)
    const result = runComparison({
      mode: 'regression',
      x,
      y,
      familyIds: ['ols', 'tree'],
      repetitions: protocol.repetitions,
      folds: protocol.folds,
      seed: 20261213,
      mainMetric: 'rmse',
    })

    const ols = result.models.find((model) => model.familyId === 'ols')!
    const tree = result.models.find((model) => model.familyId === 'tree')!
    const planned = protocol.repetitions * protocol.folds
    // 每个重复恰好有一折把唯一带 z=1 的那一行划进测试集，因此失败折数 = 重复数
    const failedExpected = protocol.repetitions

    // 回归树不依赖 z 列，应当跑满全部折
    expect(tree.folds).toHaveLength(planned)

    // 覆盖率字段固定在 ModelRun 上：failedFolds / coverage（完成折 / 计划折）。
    const coverage = ols as unknown as { failedFolds?: number; coverage?: number }
    expect(coverage.failedFolds, '运行结果没有保留失败折数量').toBe(failedExpected)
    expect(coverage.coverage, '运行结果没有保留覆盖率').toBeCloseTo(
      (planned - failedExpected) / planned,
      10,
    )

    const verdict = decide(result)
    expect(verdict.state, verdict.headline).not.toBe('win')
    expect(verdict.label).not.toBe('明确胜出')
    expect(verdict.headline).toMatch(/覆盖|不足|无法比较|暂不/)
  })
})
