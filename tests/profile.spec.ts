import { describe, expect, it } from 'vitest'
import { parseCsv } from '@/core/io/csv'
import { isDateLike, normalizeNumeric, profileDataset, toNumber } from '@/core/io/profile'
import { samples } from '@/data/samples'

describe('数值清洗', () => {
  it('去掉千分位与空白', () => {
    expect(normalizeNumeric(' 1,234.5 ')).toBe('1234.5')
  })

  it('全角数字归一', () => {
    expect(normalizeNumeric('１２３')).toBe('123')
    expect(toNumber('９２')).toBe(92)
  })

  it('缺失标记返回 null', () => {
    for (const token of ['', 'NA', 'NaN', 'null', '—', '-', '?']) {
      expect(toNumber(token)).toBeNull()
    }
  })

  it('无法解析的文本返回 null', () => {
    expect(toNumber('abc')).toBeNull()
    expect(toNumber('12kg')).toBeNull()
  })

  it('识别常见日期写法', () => {
    expect(isDateLike('2024-03-01')).toBe(true)
    expect(isDateLike('2024/3/5')).toBe(true)
    expect(isDateLike('88')).toBe(false)
  })
})

describe('数据画像', () => {
  it('统计缺失、重复、错列与类型', () => {
    const messy = samples.find((s) => s.id === 'messy')!
    const dataset = profileDataset(parseCsv(messy.csv), { name: 'messy', encoding: 'utf-8-bom' })

    expect(dataset.rowCount).toBe(5)
    expect(dataset.rows).toHaveLength(5)
    expect(dataset.droppedRows).toBe(1)
    expect(dataset.duplicateRows).toBe(1)

    const score = dataset.columns[1]!
    expect(score.name).toBe('分数')
    expect(score.kind).toBe('number')
    expect(score.missing).toBe(1)
    expect(score.numeric?.invalid).toBe(1)

    const date = dataset.columns[3]!
    expect(date.kind).toBe('date')
  })

  it('识别高相关特征之外的数值统计', () => {
    const regression = samples.find((s) => s.id === 'regression')!
    const dataset = profileDataset(parseCsv(regression.csv), {
      name: 'regression',
      encoding: 'utf-8',
    })

    expect(dataset.rowCount).toBe(48)
    expect(dataset.columns.map((c) => c.kind)).toEqual([
      'number',
      'number',
      'number',
      'number',
      'number',
    ])
    expect(dataset.columns[0]!.numeric!.max).toBeGreaterThan(dataset.columns[0]!.numeric!.min)
  })

  it('时序示例的日期列被识别', () => {
    const forecast = samples.find((s) => s.id === 'forecast')!
    const dataset = profileDataset(parseCsv(forecast.csv), {
      name: 'forecast',
      encoding: 'utf-8',
    })

    expect(dataset.rowCount).toBe(60)
    expect(dataset.columns[0]!.kind).toBe('date')
    expect(dataset.columns[1]!.kind).toBe('number')
  })
})
