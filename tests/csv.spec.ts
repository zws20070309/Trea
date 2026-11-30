import { describe, expect, it } from 'vitest'
import { detectDelimiter, parseCsv } from '@/core/io/csv'

describe('CSV 解析', () => {
  it('解析引号内的逗号与转义引号', () => {
    const parsed = parseCsv('a,b,c\n"x,1","y""z",2')
    expect(parsed.headers).toEqual(['a', 'b', 'c'])
    expect(parsed.rows).toEqual([['x,1', 'y"z', '2']])
  })

  it('解析引号内的换行', () => {
    const parsed = parseCsv('a,b\n"line1\nline2",2')
    expect(parsed.rows).toEqual([['line1\nline2', '2']])
  })

  it('识别分号与制表符分隔', () => {
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';')
    expect(detectDelimiter('a\tb\tc\n1\t2\t3')).toBe('\t')
    expect(detectDelimiter('a,b,c\n1,2,3')).toBe(',')
  })

  it('表头去重并补空列名', () => {
    const parsed = parseCsv('a,a,a\n1,2,3')
    expect(parsed.headers).toEqual(['a', 'a_2', 'a_3'])

    const empty = parseCsv(',b\n1,2')
    expect(empty.headers).toEqual(['列1', 'b'])
  })

  it('去掉 BOM 与末尾空行', () => {
    const parsed = parseCsv('\uFEFFa,b\n1,2\n\n')
    expect(parsed.headers).toEqual(['a', 'b'])
    expect(parsed.rows).toEqual([['1', '2']])
  })
})
