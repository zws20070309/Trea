/**
 * 本站生成的 tabular / booktabs 子集解析器。
 *
 * 只认这些结构：array / tabular、l/c/r 列、toprule / midrule / bottomrule / hline、
 * & 分列、\\ 换行、\multicolumn 整行脚注。解析结果直接交给 HTML 三线表，
 * 让「复制回校样台」得到的是同一张表，而不是一句「检查括号」。
 */
import {
  formatReportValue,
  reportHeaderLabel,
  reportNoteText,
  type ReportAlign,
  type ReportTableData,
} from './report-table'

export interface ParsedTable {
  environment: 'array' | 'tabular'
  columns: ReportAlign[]
  header: string[][]
  rows: string[][]
  notes: string[]
  caption: string
  top: boolean
  mid: boolean
  bottom: boolean
}

export interface TableDiffItem {
  kind: 'header' | 'label' | 'cell' | 'note' | 'count'
  /** 人话位置：表头 · RMSE（件）/ 第 2 行 · MAE */
  position: string
  original: string
  current: string
}

export interface TableDiff {
  parseError: string | null
  edited: boolean
  items: TableDiffItem[]
}

const BEGIN_RE = /\\begin\{(array|tabular)\}\s*\{([^}]*)\}/
const RULE_RE = /^\\(toprule|midrule|bottomrule|hline)(\[[^\]]*\])?\b/
const CMIDRULE_RE = /^\\cmidrule(\[[^\]]*\])?(\([^)]*\))?\{[^}]*\}/

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function stripComments(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '%' && text[i - 1] !== '\\') {
      while (i < text.length && text[i] !== '\n') i++
      continue
    }
    out += char
  }
  return out
}

type Token = { kind: 'row'; text: string } | { kind: 'rule'; name: string }

function tokenize(body: string): Token[] {
  const tokens: Token[] = []
  let buffer = ''
  let depth = 0
  let index = 0

  const flush = (): void => {
    const text = buffer.trim()
    if (text) tokens.push({ kind: 'row', text })
    buffer = ''
  }

  while (index < body.length) {
    const rest = body.slice(index)
    const rule = RULE_RE.exec(rest)
    if (rule && depth === 0) {
      flush()
      tokens.push({ kind: 'rule', name: rule[1] ?? 'hline' })
      index += rule[0].length
      continue
    }
    const cmidrule = CMIDRULE_RE.exec(rest)
    if (cmidrule && depth === 0) {
      tokens.push({ kind: 'rule', name: 'cmidrule' })
      index += cmidrule[0].length
      continue
    }
    if (rest.startsWith('\\\\') && depth === 0) {
      flush()
      index += 2
      continue
    }
    const char = body[index] ?? ''
    if (char === '{') depth++
    else if (char === '}' && depth > 0) depth--
    buffer += char
    index++
  }
  flush()
  return tokens
}

function parseColumns(spec: string): ReportAlign[] {
  const cleaned = spec
    .replace(/@\{[^}]*\}/g, '')
    .replace(/[pmb]\{[^}]*\}/g, 'l')
    .replace(/\*\{[^}]*\}\{([lcr]+)\}/g, '$1')
  const columns = [...cleaned].filter((char): char is ReportAlign =>
    char === 'l' || char === 'c' || char === 'r',
  )
  return columns.length > 0 ? columns : ['l']
}

function splitCells(row: string): string[] {
  const cells: string[] = []
  let buffer = ''
  let depth = 0
  for (let i = 0; i < row.length; i++) {
    const char = row[i] ?? ''
    if (char === '\\' && row[i + 1] === '&') {
      buffer += '\\&'
      i++
      continue
    }
    if (char === '{') {
      depth++
      buffer += char
      continue
    }
    if (char === '}') {
      if (depth > 0) depth--
      buffer += char
      continue
    }
    if (char === '&' && depth === 0) {
      cells.push(buffer)
      buffer = ''
      continue
    }
    buffer += char
  }
  cells.push(buffer)
  return cells
}

/** 单元格清成可读文本：保留内容，去掉排版命令与数学定界符 */
export function cleanCell(raw: string): string {
  let text = raw.trim()
  text = text.replace(/^\[[^\]]*\]/, '').trim()
  // \multicolumn{n}{l}{正文} 只保留正文
  text = text.replace(/\\multicolumn\s*\{\s*\d+\s*\}\s*\{[^}]*\}\s*\{([\s\S]*)\}\s*$/, '$1')
  // 带参数但不改变文字的字体命令
  text = text.replace(
    /\\(?:textbf|textit|textrm|textsf|texttt|textsuperscript|textsubscript|text|mathrm|mathbf|mathit|emph|mbox)\s*\{([^{}]*)\}/g,
    '$1',
  )
  // 无参数的排版开关
  text = text.replace(
    /\\(?:footnotesize|small|scriptsize|tiny|normalsize|large|Large|centering|raggedright|raggedleft)\b/g,
    ' ',
  )
  text = text.replace(/\$([^$]*)\$/g, '$1')
  text = text.replace(/\^\{?2\}?/g, '²').replace(/\^\{?3\}?/g, '³')
  text = text.replace(/\\textbackslash\{\}/g, '\\')
  text = text.replace(/\\textasciitilde\{\}/g, '~')
  text = text.replace(/\\textasciicircum\{\}/g, '^')
  text = text.replace(/\\textless\{\}/g, '<')
  text = text.replace(/\\textgreater\{\}/g, '>')
  text = text.replace(/\\([&%$#_{}])/g, '$1')
  text = text.replace(/\\[a-zA-Z]+\s*/g, '')
  text = text.replace(/\\+/g, '')
  text = text.replace(/\s+/g, ' ')
  return text.trim()
}

export function parseTableSource(source: string): ParsedTable | null {
  const begin = BEGIN_RE.exec(source)
  if (!begin || begin.index === undefined) return null
  const environment = begin[1] === 'array' ? 'array' : 'tabular'
  const endTag = `\\end{${environment}}`
  const endIndex = source.indexOf(endTag, begin.index + begin[0].length)
  if (endIndex < 0) return null

  const body = stripComments(source.slice(begin.index + begin[0].length, endIndex))
  const tokens = tokenize(body)
  const grid: string[][] = []
  const notes: string[] = []
  const separators: { name: string; at: number }[] = []
  let top = false
  let mid = false
  let bottom = false

  for (const token of tokens) {
    if (token.kind === 'rule') {
      if (token.name === 'toprule') top = true
      else if (token.name === 'bottomrule') bottom = true
      else if (token.name === 'midrule' || token.name === 'cmidrule') mid = true
      // cmidrule 只是栏目线，不切断表头与数据
      if (token.name !== 'cmidrule') separators.push({ name: token.name, at: grid.length })
      continue
    }
    const cells = splitCells(token.text)
    const first = cells[0]?.trim() ?? ''
    if (cells.length === 1 && first.startsWith('\\multicolumn')) {
      notes.push(cleanCell(first))
      continue
    }
    grid.push(cells.map(cleanCell))
  }

  if (grid.length === 0) return null

  let header: string[][] = []
  let rows: string[][] = []
  if (separators.length >= 2) {
    const start = separators[0]?.at ?? 0
    const cut = separators[1]?.at ?? start
    header = grid.slice(start, cut)
    rows = grid.slice(cut)
  } else if (separators.length === 1) {
    const only = separators[0]!
    // 只有一条底线：第一条当表头，其余当数据
    if (only.name === 'bottomrule' || only.at >= grid.length) {
      header = grid.slice(0, 1)
      rows = grid.slice(1)
    } else {
      header = grid.slice(0, only.at)
      rows = grid.slice(only.at)
    }
  } else {
    header = grid.slice(0, 1)
    rows = grid.slice(1)
  }

  if (header.length === 0) {
    header = rows.slice(0, 1)
    rows = rows.slice(1)
  }

  const caption = /\\caption\s*\{([^{}]*)\}/.exec(source)?.[1]?.trim() ?? ''

  return {
    environment,
    columns: parseColumns(begin[2] ?? ''),
    header,
    rows,
    notes,
    caption,
    top,
    mid,
    bottom,
  }
}

function alignStyle(align: ReportAlign): string {
  if (align === 'l') return 'left'
  if (align === 'r') return 'right'
  return 'center'
}

/** 把解析结果排成标准三线表：顶线 / 栏目线 / 底线由 CSS 控制线宽 */
export function renderTableHtml(parsed: ParsedTable): string {
  const alignOf = (index: number): string => alignStyle(parsed.columns[index] ?? 'l')
  const head = parsed.header.length
    ? `<thead>${parsed.header
        .map(
          (row) =>
            `<tr>${row
              .map(
                (cell, index) =>
                  `<th style="text-align:${alignOf(index)}">${escapeHtml(cell || '—')}</th>`,
              )
              .join('')}</tr>`,
        )
        .join('')}</thead>`
    : ''
  const body = parsed.rows
    .map(
      (row) =>
        `<tr>${row
          .map(
            (cell, index) =>
              `<td style="text-align:${alignOf(index)}">${escapeHtml(cell || '—')}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('')
  const notes = parsed.notes
    .map(
      (note) =>
        `<tr class="pg-note"><td colspan="${Math.max(1, parsed.columns.length)}">${escapeHtml(note)}</td></tr>`,
    )
    .join('')
  const caption = parsed.caption ? `<caption>${escapeHtml(parsed.caption)}</caption>` : ''
  return `<table class="pg-threeline">${caption}${head}<tbody>${body}${notes}</tbody></table>`
}

/** 校样台副本与结果表逐格比较：只标出真正改过的值，格式空白不算手改 */
export function diffAgainstReport(source: string, data: ReportTableData): TableDiff {
  const parsed = parseTableSource(source)
  if (!parsed) {
    return { parseError: '源码里没有可解析的 array / tabular 环境', edited: false, items: [] }
  }

  const items: TableDiffItem[] = []
  const expectedHeader = [data.stubLabel, ...data.columns.map(reportHeaderLabel)]
  const actualHeader = parsed.header[0] ?? []

  if (actualHeader.length !== expectedHeader.length) {
    items.push({
      kind: 'count',
      position: '表头列数',
      original: String(expectedHeader.length),
      current: String(actualHeader.length),
    })
  }
  expectedHeader.forEach((value, index) => {
    const current = actualHeader[index] ?? ''
    if (current !== value) {
      items.push({ kind: 'header', position: `表头 · ${value}`, original: value, current: current || '（缺失）' })
    }
  })

  if (parsed.rows.length !== data.rows.length) {
    items.push({
      kind: 'count',
      position: '数据行数',
      original: String(data.rows.length),
      current: String(parsed.rows.length),
    })
  }
  data.rows.forEach((row, rowIndex) => {
    const actual = parsed.rows[rowIndex]
    if (!actual) return
    if ((actual[0] ?? '') !== row.label) {
      items.push({
        kind: 'label',
        position: `第 ${rowIndex + 1} 行 · ${data.stubLabel}`,
        original: row.label,
        current: actual[0] ?? '（空）',
      })
    }
    data.columns.forEach((column, columnIndex) => {
      const expected = formatReportValue(row.values[column.key], column)
      const current = actual[columnIndex + 1] ?? ''
      if (current !== expected) {
        items.push({
          kind: 'cell',
          position: `第 ${rowIndex + 1} 行 · ${column.label}`,
          original: expected,
          current: current || '（空）',
        })
      }
    })
  })

  data.footnotes.forEach((footnote, index) => {
    const expected = reportNoteText(index, footnote)
    const current = parsed.notes[index] ?? ''
    if (current !== expected) {
      items.push({
        kind: 'note',
        position: `脚注 ${index + 1}`,
        original: expected,
        current: current || '（缺失）',
      })
    }
  })

  return { parseError: null, edited: items.length > 0, items }
}
