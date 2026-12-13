import { describe, expect, it } from 'vitest'
import { parseCsv } from '@/core/io/csv'
import { profileDataset } from '@/core/io/profile'
import { prepareData, prepareReport } from '@/core/prepare'
import { runComparison } from '@/core/validation/run'
import { decide } from '@/core/verdict/decide'

function dataset(csv: string) {
  return profileDataset(parseCsv(csv), { name: 'test', encoding: 'utf-8' })
}

/** 从 2023-01 起按月给出唯一的 YYYY-MM 键 */
function monthKey(index: number): string {
  const year = 2023 + Math.floor(index / 12)
  const month = (index % 12) + 1
  return `${year}-${String(month).padStart(2, '0')}`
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

describe('数据准备台账与合并策略', () => {
  it('保留时间键、原始行 ID、单位与合并策略', () => {
    const csv = [
      '月份,销量(件)',
      ...Array.from({ length: 20 }, (_, index) => `${monthKey(index)},${100 + index}`),
    ].join('\n')

    const prepared = prepareData(dataset(csv), '销量(件)', [], '月份')!
    expect(prepared.mode).toBe('forecast')
    expect(prepared.unit).toBe('件')
    expect(prepared.merge).toBe('mean')
    expect(prepared.times[0]).toBe(Date.parse('2023-01'))
    expect(prepared.times).toHaveLength(20)
    expect(prepared.timeLabels[0]).toBe('2023-01')
    expect(prepared.sourceRows[0]).toEqual([2])
    expect(prepared.sourceRows[19]).toEqual([21])
    expect(prepared.cadence?.label).toBe('月')
    expect(prepared.cadence?.regular).toBe(true)
    expect(prepared.ledger).toMatchObject({
      rawRows: 20,
      keptRows: 20,
      droppedRows: 0,
      mergedRows: 0,
      validRows: 20,
    })
    expect(prepared.ledger.groups).toHaveLength(0)
  })

  it('同一时间点按均值或求和合并，并留下原始行与合并前后的值', () => {
    const csv = [
      '月份,销量',
      '2023-01,10',
      '2023-01,20',
      ...Array.from({ length: 19 }, (_, index) => `${monthKey(index + 1)},${100 + index}`),
    ].join('\n')
    const data = dataset(csv)

    const mean = prepareData(data, '销量', [], '月份', 'mean')!
    const sum = prepareData(data, '销量', [], '月份', 'sum')!

    expect(mean.y[0]).toBe(15)
    expect(sum.y[0]).toBe(30)
    expect(mean.ledger.groups[0]).toMatchObject({
      label: '2023-01',
      values: [10, 20],
      rowIds: [2, 3],
      value: 15,
    })
    expect(sum.ledger.groups[0]?.value).toBe(30)
    expect(sum.ledger.mergedRows).toBe(1)
    expect(sum.ledger.rawRows).toBe(21)
    expect(sum.ledger.validRows).toBe(20)
    expect(sum.sourceRows[0]).toEqual([2, 3])
    expect(sum.times[0]).toBe(Date.parse('2023-01'))
    expect(mean.merge).toBe('mean')
    expect(sum.merge).toBe('sum')
    expect(sum.ledger.notes.join('')).toContain('月销量可能更适合求和')

    // 不显式传策略时保持旧行为：同一时间点取均值
    expect(prepareData(data, '销量', [], '月份')!.y).toEqual(mean.y)
  })

  it('日期缺失的行计入丢弃台账，不当成相邻月份', () => {
    const csv = [
      '月份,销量',
      ...Array.from({ length: 20 }, (_, index) => `${monthKey(index)},${100 + index}`),
      ',999',
    ].join('\n')

    const prepared = prepareData(dataset(csv), '销量', [], '月份')!
    expect(prepared.y).toHaveLength(20)
    expect(prepared.ledger.droppedTimeRows).toBe(1)
    expect(prepared.ledger.droppedRows).toBe(1)
    expect(prepared.ledger.rawRows).toBe(21)
  })

  it('间隔不规则时不把相邻行称为相邻一个月', () => {
    const csv = ['月份,销量', '2023-01,10', '2023-02,12', '2023-03,14', '2023-06,20'].join('\n')
    const report = prepareReport(dataset(csv), '销量', [], '月份')
    expect(report.cadence?.regular).toBe(false)
    expect(report.cadence?.note).toContain('不能把相邻行当作相邻一个月')
  })

  it('空表、缺列与不足两年历史都给出可执行的修正办法', () => {
    const emptyReport = prepareReport(dataset(''), '销量', [], '月份')
    expect(emptyReport.ready).toBe(false)
    expect(emptyReport.problems.map((problem) => problem.code)).toContain('empty')
    expect(emptyReport.problems[0]?.fix).not.toBe('')

    const headerOnly = dataset('月份,销量')
    expect(prepareReport(headerOnly, '销量', [], '月份').problems.map((item) => item.code)).toContain(
      'empty',
    )

    const short = dataset(
      ['月份,销量', ...Array.from({ length: 12 }, (_, index) => `${monthKey(index)},${100 + index}`)].join(
        '\n',
      ),
    )

    const missingTarget = prepareReport(short, '利润', [], '月份')
    expect(missingTarget.problems.map((item) => item.code)).toContain('missing-target')
    expect(missingTarget.problems[0]?.fix).toContain('表头')

    const missingTime = prepareReport(short, '销量', [], '日期')
    expect(missingTime.problems.map((item) => item.code)).toContain('missing-time')

    const report = prepareReport(short, '销量', [], '月份')
    expect(report.ready).toBe(false)
    const problem = report.problems.find((item) => item.code === 'too-few-points')
    expect(problem?.message).toContain('不足两年')
    expect(problem?.fix).toContain('解释模式')
  })
})
