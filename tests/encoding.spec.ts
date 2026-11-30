import { describe, expect, it } from 'vitest'
import { decodeCsvBytes } from '@/core/io/encoding'
import { parseCsv } from '@/core/io/csv'

// 由 PowerShell 以 GBK(936) 对 "城市,销量\n北京,120\n上海,98\n" 编码后得到
const GBK_BASE64 = 's8fK0CzP+sG/CrGxvqksMTIwCsnPuqMsOTgK'

describe('编码探测', () => {
  it('GBK 文件回退解码后能正确解析中文', () => {
    const bytes = new Uint8Array(Buffer.from(GBK_BASE64, 'base64'))
    const { text, encoding } = decodeCsvBytes(bytes)
    expect(encoding).toBe('gbk')

    const parsed = parseCsv(text)
    expect(parsed.headers).toEqual(['城市', '销量'])
    expect(parsed.rows[0]).toEqual(['北京', '120'])
  })

  it('UTF-8 BOM 被识别并剥离', () => {
    const payload = new TextEncoder().encode('a,b\n1,2')
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...payload])
    const { text, encoding } = decodeCsvBytes(bytes)
    expect(encoding).toBe('utf-8-bom')
    expect(text.startsWith('a,b')).toBe(true)
  })

  it('纯 UTF-8 保持原样', () => {
    const bytes = new TextEncoder().encode('城市,销量\n北京,120')
    const { encoding, text } = decodeCsvBytes(bytes)
    expect(encoding).toBe('utf-8')
    expect(text).toContain('北京')
  })
})
