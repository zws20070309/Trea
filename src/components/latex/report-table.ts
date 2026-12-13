/**
 * 结构化结果表的唯一数据源：HTML 预览（ReportTable.vue）与 LaTeX 源码都从这里读取，
 * 列名、单位、舍入与脚注只写一遍，避免两处表述漂移。
 */

export type ReportAlign = 'l' | 'c' | 'r'

export interface ReportColumn {
  key: string
  label: string
  /** 单位写在表头，不写进每个单元格 */
  unit?: string
  align?: ReportAlign
  /** 展示保留位数；同一列在 HTML 与 LaTeX 里使用同一套舍入 */
  decimals?: number
  /** 差值列：正数显式带 +，负数保留 − */
  signed?: boolean
}

export interface ReportRow {
  key: string
  label: string
  /** 原始数值；字符串按原样展示（如“40 / 50”“失败”），null 表示缺测 */
  values: Record<string, number | string | null>
}

export interface ReportTableData {
  title: string
  caption: string
  runId: string
  controlRunId?: string
  source: 'run' | 'example'
  /** 记录与当前数据或设置不一致：只读展示 */
  stale?: boolean
  sourceLabel: string
  version: string
  protocol: string
  unit: string
  stubLabel: string
  columns: ReportColumn[]
  rows: ReportRow[]
  footnotes: string[]
  /** 记录已失效、或当前展示的是内置示例时的说明 */
  warning?: string
}

/** 单元格展示文本：数值按列位数舍入，缺测统一写成破折号 */
export function formatReportValue(
  value: number | string | null | undefined,
  column: ReportColumn,
): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'string') return value
  if (!Number.isFinite(value)) return '—'
  const text = value.toFixed(column.decimals ?? 3)
  return column.signed && value > 0 ? `+${text}` : text
}

/** 表头：单位跟在列名后面，与 LaTeX 源码中的写法一致 */
export function reportHeaderLabel(column: ReportColumn): string {
  return column.unit ? `${column.label}（${column.unit}）` : column.label
}

export function reportAlignOf(column: ReportColumn): ReportAlign {
  return column.align ?? 'r'
}

const LATEX_ESCAPES: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '&': '\\&',
  '%': '\\%',
  $: '\\$',
  '#': '\\#',
  _: '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
  '<': '\\textless{}',
  '>': '\\textgreater{}',
}

/** 只转义文本模式里会破坏编译的字符，不改变中文与全角标点 */
export function escapeLatex(value: string): string {
  return value.replace(/[\\&%$#_{}~^<>]/g, (char) => LATEX_ESCAPES[char] ?? char)
}

/** 表格里的脚注在源码中统一写成“注 n：…”，解析后回到同一条文本 */
export function reportNoteText(index: number, footnote: string): string {
  return `注 ${index + 1}：${footnote}`
}

/**
 * 生成 booktabs 三线表。只使用本站解析器支持的子集：
 * tabular + toprule/midrule/bottomrule + \multicolumn 脚注行。
 */
export function reportTableToLatex(data: ReportTableData): string {
  const alignment = data.columns.map(reportAlignOf).join('')
  const width = data.columns.length + 1
  const lines: string[] = []
  lines.push('% 需要 \\usepackage{booktabs}；三线表只用顶线、栏目线、底线')
  lines.push(`% 运行 ID：${data.runId}`)
  lines.push('\\begin{table}[htbp]')
  lines.push('  \\centering')
  lines.push(`  \\caption{${escapeLatex(data.caption)}}`)
  lines.push(`  \\begin{tabular}{l${alignment}}`)
  lines.push('    \\toprule')
  lines.push(
    `    ${escapeLatex(data.stubLabel)} & ${data.columns
      .map((column) => escapeLatex(reportHeaderLabel(column)))
      .join(' & ')} \\\\`,
  )
  lines.push('    \\midrule')
  for (const row of data.rows) {
    const cells = data.columns.map((column) =>
      escapeLatex(formatReportValue(row.values[column.key], column)),
    )
    lines.push(`    ${escapeLatex(row.label)} & ${cells.join(' & ')} \\\\`)
  }
  lines.push('    \\bottomrule')
  data.footnotes.forEach((footnote, index) => {
    lines.push(
      `    \\multicolumn{${width}}{l}{\\footnotesize ${escapeLatex(reportNoteText(index, footnote))}} \\\\`,
    )
  })
  lines.push('  \\end{tabular}')
  lines.push('\\end{table}')
  return lines.join('\n')
}
