import type { ColumnKind, ColumnProfile, Dataset, Encoding, ParsedCsv } from '@/core/types'

const MISSING_TOKENS = new Set(['', 'na', 'n/a', 'nan', 'null', 'none', '-', '--', '—', '?'])

const DATE_RE = /^\d{4}[-/]\d{1,2}([-/]\d{1,2})?([ T]\d{1,2}:\d{2}(:\d{2})?)?$/

export function isMissingToken(raw: string): boolean {
  return MISSING_TOKENS.has(raw.trim().toLowerCase())
}

/** 全角数字/符号归一，去掉千分位与空白 */
export function normalizeNumeric(raw: string): string {
  return raw
    .trim()
    .replace(/[\uFF10-\uFF19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\uFF0E/g, '.')
    .replace(/[\uFF0D\u2212]/g, '-')
    .replace(/\uFF0B/g, '+')
    .replace(/[，,\s]/g, '')
}

export function toNumber(raw: string): number | null {
  if (isMissingToken(raw)) return null
  const text = normalizeNumeric(raw)
  if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(text)) return null
  const value = Number(text)
  return Number.isFinite(value) ? value : null
}

export function isDateLike(raw: string): boolean {
  const text = raw.trim()
  if (!DATE_RE.test(text)) return false
  return !Number.isNaN(Date.parse(text.replace(/\//g, '-')))
}

function inferKind(present: string[]): ColumnKind {
  if (present.length === 0) return 'text'
  let numeric = 0
  let dates = 0
  for (const value of present) {
    if (isDateLike(value)) dates++
    else if (toNumber(value) !== null) numeric++
  }
  if (dates / present.length >= 0.8) return 'date'
  // 允许少量脏值（如个别 abc）；低于 70% 才视为文本
  if (numeric / present.length >= 0.7) return 'number'
  return 'text'
}

function profileColumn(name: string, index: number, values: string[]): ColumnProfile {
  const present = values.filter((value) => !isMissingToken(value))
  const kind = inferKind(present)
  const profile: ColumnProfile = {
    name,
    index,
    kind,
    missing: values.length - present.length,
    unique: new Set(present.map((value) => value.trim())).size,
  }

  if (kind === 'number') {
    const numbers = present
      .map(toNumber)
      .filter((value): value is number => value !== null)
    if (numbers.length > 0) {
      const mean = numbers.reduce((sum, value) => sum + value, 0) / numbers.length
      const variance =
        numbers.length > 1
          ? numbers.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (numbers.length - 1)
          : 0
      const sd = Math.sqrt(variance)
      profile.numeric = {
        min: Math.min(...numbers),
        max: Math.max(...numbers),
        mean,
        sd,
        outliers:
          sd > 0 ? numbers.filter((value) => Math.abs((value - mean) / sd) > 3).length : 0,
        invalid: present.length - numbers.length,
      }
    }
  }

  return profile
}

export interface ProfileOptions {
  name: string
  encoding: Encoding
}

export function profileDataset(parsed: ParsedCsv, options: ProfileOptions): Dataset {
  const { headers } = parsed

  if (headers.length === 0) {
    return {
      name: options.name,
      headers: [],
      rows: [],
      columns: [],
      rowCount: 0,
      droppedRows: 0,
      duplicateRows: 0,
      emptyRows: parsed.emptyRows ?? 0,
      delimiter: parsed.delimiter,
      encoding: options.encoding,
    }
  }

  const valid: string[][] = []
  let droppedRows = 0

  for (const row of parsed.rows) {
    if (row.length === headers.length) valid.push(row)
    else droppedRows++
  }

  const rows: string[][] = []
  const seen = new Set<string>()
  let duplicateRows = 0
  for (const row of valid) {
    const key = row.map((cell) => cell.trim()).join('\u0000')
    if (seen.has(key)) duplicateRows++
    else {
      seen.add(key)
      rows.push(row)
    }
  }

  const columns = headers.map((name, index) =>
    profileColumn(
      name,
      index,
      rows.map((row) => row[index] ?? ''),
    ),
  )

  return {
    name: options.name,
    headers,
    rows,
    columns,
    rowCount: rows.length,
    droppedRows,
    duplicateRows,
    emptyRows: parsed.emptyRows ?? 0,
    delimiter: parsed.delimiter,
    encoding: options.encoding,
  }
}
