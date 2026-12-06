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

  it('多行引号内出现候选分隔符时仍能识别真实分隔符', () => {
    const text = 'a;b\n1;"hello\nworld,yes"\n2;z'
    expect(detectDelimiter(text)).toBe(';')
    const parsed = parseCsv(text)
    expect(parsed.headers).toEqual(['a', 'b'])
    expect(parsed.rows).toEqual([
      ['1', 'hello\nworld,yes'],
      ['2', 'z'],
    ])
  })

  it('字段开头允许空格后再跟引号', () => {
    const parsed = parseCsv('a,b\n1, "x,y"\n2,z')
    expect(parsed.rows).toEqual([
      ['1', 'x,y'],
      ['2', 'z'],
    ])
  })

  it('未闭合引号抛出包含行号的错误', () => {
    expect(() => parseCsv('a,b\n1,"oops\n2,z')).toThrow(/未闭合引号/)
    expect(() => parseCsv('a,b\n1,"oops\n2,z')).toThrow(/第 3 行/)
  })

  it('统计表头之后的空白记录数', () => {
    expect(parseCsv('a,b\n1,2\n\n\n3,4').emptyRows).toBe(2)
    expect(parseCsv('\uFEFFa,b\n1,2\n\n').emptyRows).toBe(0)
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
