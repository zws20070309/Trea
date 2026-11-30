import type { ParsedCsv } from '@/core/types'

const CANDIDATES = [',', ';', '\t'] as const

function countOutsideQuotes(line: string, delimiter: string): number {
  let count = 0
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      inQuotes = !inQuotes
    } else if (ch === delimiter && !inQuotes) {
      count++
    }
  }
  return count
}

export function detectDelimiter(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .slice(0, 5)

  if (lines.length === 0) return ','

  let best = ','
  let bestScore = -1

  for (const candidate of CANDIDATES) {
    const counts = lines.map((line) => countOutsideQuotes(line, candidate))
    const score = Math.min(...counts)
    if (score > bestScore) {
      best = candidate
      bestScore = score
    }
  }

  return bestScore <= 0 ? ',' : best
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
        field += ch
      }
      continue
    }

    if (ch === '"' && !fieldStarted) {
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
      continue
    }

    if (ch === '\r') continue

    field += ch
    fieldStarted = true
  }

  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  while (rows.length > 0 && rows[rows.length - 1]!.every((cell) => cell.trim() === '')) {
    rows.pop()
  }

  if (rows.length === 0) {
    return { headers: [], rows: [], delimiter }
  }

  const headers = normalizeHeaders(rows[0]!)
  const body = rows.slice(1).filter((cells) => cells.some((cell) => cell.trim() !== ''))

  return { headers, rows: body, delimiter }
}
