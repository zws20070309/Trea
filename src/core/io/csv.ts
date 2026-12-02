import type { ParsedCsv } from '@/core/types'

const CANDIDATES = [',', ';', '\t'] as const

/**
 * 按 RFC 4180 的引号状态扫描完整文本，返回每个非空记录的列数（引号外分隔符数 + 1）。
 * 不能先按换行 split，否则引号内的换行会被误当成记录边界。
 */
function scanRecordColumns(text: string, delimiter: string): number[] {
  const columns: number[] = []
  let fields = 1
  let inQuotes = false
  let hasContent = false

  const finishRecord = (): void => {
    if (hasContent) columns.push(fields)
    fields = 1
    hasContent = false
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') i++
        else inQuotes = false
      } else if (ch !== '\r' && ch.trim() !== '') {
        hasContent = true
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
      hasContent = true
      continue
    }

    if (ch === delimiter) {
      fields++
      continue
    }

    if (ch === '\n') {
      finishRecord()
      continue
    }

    if (ch !== '\r' && ch.trim() !== '') hasContent = true
  }

  finishRecord()
  return columns
}

function scoreDelimiter(
  text: string,
  delimiter: string,
): { columns: number; rate: number } {
  const records = scanRecordColumns(text, delimiter)
  if (records.length === 0) return { columns: 0, rate: 0 }

  const counts = new Map<number, number>()
  for (const columns of records) counts.set(columns, (counts.get(columns) ?? 0) + 1)

  let mode = 1
  let modeCount = 0
  for (const [columns, count] of counts) {
    if (count > modeCount || (count === modeCount && columns > mode)) {
      mode = columns
      modeCount = count
    }
  }
  return { columns: mode, rate: modeCount / records.length }
}

export function detectDelimiter(text: string): string {
  let best = ','
  let bestScore = 0
  let bestColumns = 0
  let bestRate = 0

  for (const candidate of CANDIDATES) {
    const { columns, rate } = scoreDelimiter(text, candidate)
    const score = columns * rate
    const better =
      score > bestScore ||
      (score === bestScore &&
        score > 0 &&
        (columns > bestColumns ||
          (columns === bestColumns && rate > bestRate)))
    if (better) {
      best = candidate
      bestScore = score
      bestColumns = columns
      bestRate = rate
    }
  }

  return bestScore > 0 ? best : ','
}

function normalizeHeaders(raw: string[]): string[] {
  const seen = new Map<string, number>()
  return raw.map((cell, index) => {
    const base = cell.trim() === '' ? `列${index + 1}` : cell.trim()
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return count === 0 ? base : `${base}_${count + 1}`
  })
}

/**
 * RFC 4180 风格的解析器：支持引号包裹、引号内逗号与换行、双引号转义。
 * 不静默修补列数不一致的行，交给上层统计。
 */
export function parseCsv(input: string): ParsedCsv {
  const text = input.replace(/^\uFEFF/, '')
  const delimiter = detectDelimiter(text)

  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let inQuotes = false
  let fieldStarted = false
  let line = 1

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        if (ch === '\n') line++
        field += ch
      }
      continue
    }

    if (ch === '"' && (!fieldStarted || field.trim() === '')) {
      field = ''
      inQuotes = true
      fieldStarted = true
      continue
    }

    if (ch === delimiter) {
      row.push(field)
      field = ''
      fieldStarted = false
      continue
    }

    if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      fieldStarted = false
      line++
      continue
    }

    if (ch === '\r') continue

    field += ch
    fieldStarted = true
  }

  if (inQuotes) {
    throw new Error(`CSV 解析失败：第 ${line} 行存在未闭合引号`)
  }

  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  while (rows.length > 0 && rows[rows.length - 1]!.every((cell) => cell.trim() === '')) {
    rows.pop()
  }

  if (rows.length === 0) {
    return { headers: [], rows: [], delimiter, emptyRows: 0 }
  }

  const headers = normalizeHeaders(rows[0]!)
  const body: string[][] = []
  let emptyRows = 0
  for (const cells of rows.slice(1)) {
    if (cells.every((cell) => cell.trim() === '')) emptyRows++
    else body.push(cells)
  }

  return { headers, rows: body, delimiter, emptyRows }
}
