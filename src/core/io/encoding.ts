import type { Encoding } from '@/core/types'

interface Decoded {
  text: string
  encoding: Encoding
}

const UTF8_BOM = [0xef, 0xbb, 0xbf]

function hasBom(bytes: Uint8Array): boolean {
  return UTF8_BOM.every((b, i) => bytes[i] === b)
}

/**
 * 解码顺序：UTF-8 BOM → 严格 UTF-8 → GBK。
 * 中文 CSV 常由 Excel 导出为 GBK，直接按 UTF-8 解码会得到替换字符而不报错，
 * 因此这里先做严格解码，失败再回退。
 */
export function decodeCsvBytes(bytes: Uint8Array): Decoded {
  if (hasBom(bytes)) {
    const text = new TextDecoder('utf-8').decode(bytes.subarray(3))
    return { text, encoding: 'utf-8-bom' }
  }

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return { text, encoding: 'utf-8' }
  } catch {
    const text = new TextDecoder('gbk').decode(bytes)
    return { text, encoding: 'gbk' }
  }
}
