import { describe, expect, it } from 'vitest'
import { parseCsv } from '@/core/io/csv'
import { profileDataset } from '@/core/io/profile'
import { prepareData } from '@/core/prepare'
import { runComparison } from '@/core/validation/run'
import { decide } from '@/core/verdict/decide'

function dataset(csv: string) {
  return profileDataset(parseCsv(csv), { name: 'test', encoding: 'utf-8' })
}

describe('边界数据兜底', () => {
  it('空数据没有表头，准备阶段返回 null', () => {
    const empty = dataset('')
    expect(empty.headers).toHaveLength(0)
    expect(empty.rowCount).toBe(0)
    expect(prepareData(empty, 'y', [], null)).toBeNull()
  })

  it('只有一列时无法构成回归特征，返回 null', () => {
    const single = dataset(['y', ...Array.from({ length: 20 }, (_, i) => String(i))].join('\n'))
    expect(prepareData(single, 'y', [], null)).toBeNull()
  })

  it('所有值相同仍可准备，但 OLS 秩亏不会伪造结果', () => {
    const rows = Array.from({ length: 20 }, (_, i) => `${i},1,5`)
    const flat = dataset(['id,x,y', ...rows].join('\n'))
    const prepared = prepareData(flat, 'y', ['x'], null)
    expect(prepared?.y).toHaveLength(20)

    const result = runComparison({
      mode: 'regression',
      x: prepared!.x,
      y: prepared!.y,
      familyIds: ['ols'],
      repetitions: 1,
      folds: 5,
      seed: 2,
      mainMetric: 'rmse',
    })
    expect(Number.isFinite(result.models[0]!.loss)).toBe(false)
    expect(decide(result).state).toBe('unclear')
  })

  it('回归样本少于 12 行时拒绝运行', () => {
    const rows = Array.from({ length: 11 }, (_, i) => `${i},${i * 2}`)
    const small = dataset(['x,y', ...rows].join('\n'))
    expect(prepareData(small, 'y', ['x'], null)).toBeNull()
  })

  it('时序少于 20 个时间点拒绝运行，达到 20 个则进入预测模式', () => {
    const make = (n: number) =>
      dataset(
        ['日期,销量', ...Array.from({ length: n }, (_, i) => `2024-01-${String(i + 1).padStart(2, '0')},${100 + i}`)].join(
          '\n',
        ),
      )

    expect(prepareData(make(19), '销量', [], '日期')).toBeNull()
    const ready = prepareData(make(20), '销量', [], '日期')
    expect(ready?.mode).toBe('forecast')
    expect(ready?.y).toHaveLength(20)
  })
})
