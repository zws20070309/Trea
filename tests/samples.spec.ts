import { describe, expect, it } from 'vitest'
import { parseCsv } from '@/core/io/csv'
import { profileDataset } from '@/core/io/profile'
import { prepareData } from '@/core/prepare'
import { runComparison } from '@/core/validation/run'
import { decide } from '@/core/verdict/decide'
import { buildReasons } from '@/core/verdict/reasons'
import { samples } from '@/data/samples'

describe('内置示例的演示价值', () => {
  it('租金示例能触发高风险共线性，证明样例不是装饰', () => {
    const sample = samples.find((item) => item.id === 'regression')!
    const dataset = profileDataset(parseCsv(sample.csv), { name: 'rent', encoding: 'utf-8' })
    const prepared = prepareData(dataset, '月租金', ['面积', '房龄', '距地铁', '房间数'], null)!
    expect(prepared).not.toBeNull()

    const result = runComparison({
      mode: 'regression',
      x: prepared.x,
      y: prepared.y,
      familyIds: ['ols', 'ridge', 'knn', 'tree'],
      repetitions: 2,
      folds: 5,
      seed: 7,
      mainMetric: 'rmse',
    })
    const verdict = decide(result)
    const reasons = buildReasons({
      result,
      verdict,
      x: prepared.x,
      y: prepared.y,
    })

    const collinearity = reasons.find((reason) => reason.id === 'R6')
    expect(collinearity?.severity).toBe('high')
    expect(collinearity?.detail).toContain('VIF')
  })
})
