/**
 * 文档档校样台的排版预览：把一份最小 LaTeX 文档按结构排成「论文样张」。
 *
 * KaTeX 不是完整 LaTeX 引擎，排不出真正的 PDF。这里做的是把源码里能确定的东西
 * 按 LaTeX 的规则排出来：标题块、章节编号、段落、行内与独立公式、图的编号与题注、
 * 交叉引用、文献编号与文献表。插图与 BibTeX 条目用占位表示，不假装渲染成功。
 *
 * 安全边界：所有文本都转义后才拼 HTML，只有 KaTeX 自己产出的标记被原样插入；
 * KaTeX 一律 `trust: false`，用户输入不会被当成可执行内容。
 */
import katex from 'katex'

export interface DocumentPreview {
  /** 可直接交给 v-html 的预览标记 */
  html: string
}

type LabelKind = 'fig' | 'tab' | 'eq' | 'sec'

interface LabelRef {
  kind: LabelKind
  number: number
}

interface SectionEntry {
  level: 1 | 2 | 3
  /** 星号章节不编号 */
  number: string
  title: string
}

interface Scan {
  labels: Map<string, LabelRef>
  cites: Map<string, number>
  sections: SectionEntry[]
}

interface Meta {
  className: string
  classOptions: string[]
  packages: string[]
  bibStyle: string
  title: string
  author: string
  date: string
}

interface Ctx {
  labels: Map<string, LabelRef>
  cites: Map<string, number>
  sections: SectionEntry[]
  meta: Meta
  counters: { fig: number; tab: number; eq: number }
  sec: [number, number, number]
}

interface FlowOptions {
  /** 行内片段：不换段落、不产生块级标签 */
  inline?: boolean
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 普通文本：转义后再处理 LaTeX 的连字符与引号 */
function textRun(value: string): string {
  return escapeHtml(value)
    .replace(/---/g, '—')
    .replace(/--/g, '–')
    .replace(/``/g, '“')
    .replace(/''/g, '”')
}

function math(tex: string, display: boolean): string {
  const source = tex.trim()
  if (!source) return ''
  try {
    return katex.renderToString(source, {
      displayMode: display,
      throwOnError: false,
      strict: false,
      trust: false,
    })
  } catch {
    return `<code class="pg-doc-unresolved">${escapeHtml(source)}</code>`
  }
}

/** 读一个配平的 {...}，返回内容与结束位置 */
function readGroup(text: string, start: number): { value: string; end: number } | null {
  if (text[start] !== '{') return null
  let depth = 0
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}') {
      depth--
      if (depth === 0) return { value: text.slice(start + 1, i), end: i + 1 }
    }
  }
  return null
}

/** 读一个 [...] 可选参数 */
function readBracket(text: string, start: number): { value: string; end: number } | null {
  if (text[start] !== '[') return null
  const end = text.indexOf(']', start)
  if (end < 0) return null
  return { value: text.slice(start + 1, end), end: end + 1 }
}

function readMeta(source: string): Meta {
  const cls = /\\documentclass\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/.exec(source)
  const packages: string[] = []
  const pkgRe = /\\usepackage\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/g
  let pkg = pkgRe.exec(source)
  while (pkg) {
    for (const name of (pkg[2] ?? '').split(',')) {
      const trimmed = name.trim()
      if (trimmed) packages.push(trimmed)
    }
    pkg = pkgRe.exec(source)
  }

  return {
    className: cls?.[2]?.trim() ?? '',
    classOptions: (cls?.[1] ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
    packages,
    bibStyle: /\\bibliographystyle\s*\{([^}]*)\}/.exec(source)?.[1]?.trim() ?? '',
    title: /\\title\s*\{([^}]*)\}/.exec(source)?.[1]?.trim() ?? '',
    author: /\\author\s*\{([^}]*)\}/.exec(source)?.[1]?.trim() ?? '',
    date: /\\date\s*\{([^}]*)\}/.exec(source)?.[1]?.trim() ?? '',
  }
}

function bodyOf(source: string): string {
  const begin = /\\begin\s*\{document\}/.exec(source)
  if (begin) {
    const start = begin.index + begin[0].length
    const end = /\\end\s*\{document\}/.exec(source.slice(start))
    return source.slice(start, end ? start + end.index : source.length)
  }
  // 没有 document 环境：把导言区命令摘掉，剩下的当作正文
  return source.replace(
    /\\(documentclass|usepackage|bibliographystyle|title|author|date)(\s*\[[^\]]*\])?\s*\{[^}]*\}/g,
    '',
  )
}

/**
 * 预扫描：先算出图/表/公式编号、标签指向与引用顺序，\ref 才能指到还没出现的目标。
 * 渲染时按同样的顺序重新计数，两者必然一致。
 */
function scanBody(body: string): Scan {
  const labels = new Map<string, LabelRef>()
  const cites = new Map<string, number>()
  const sections: SectionEntry[] = []
  const counters = { fig: 0, tab: 0, eq: 0 }
  const stack: { kind?: LabelKind; number?: number }[] = []
  const sec: [number, number, number] = [0, 0, 0]

  const re = /\\(begin|end)\s*\{([^}]*)\}|\\(label|cite|section|subsection|subsubsection)(\*?)\s*\{([^}]*)\}/g
  let match = re.exec(body)
  while (match) {
    if (match[1] === 'begin') {
      const env = (match[2] ?? '').trim()
      if (env === 'figure') stack.push({ kind: 'fig', number: ++counters.fig })
      else if (env === 'table') stack.push({ kind: 'tab', number: ++counters.tab })
      else if (env === 'equation') stack.push({ kind: 'eq', number: ++counters.eq })
      else stack.push({})
    } else if (match[1] === 'end') {
      stack.pop()
    } else if (match[3] === 'label') {
      const frame = [...stack].reverse().find((item) => item.kind)
      labels.set((match[5] ?? '').trim(), frame ? { kind: frame.kind!, number: frame.number! } : { kind: 'sec', number: sec[0] })
    } else if (match[3] === 'cite') {
      for (const key of (match[5] ?? '').split(',').map((item) => item.trim()).filter(Boolean)) {
        if (!cites.has(key)) cites.set(key, cites.size + 1)
      }
    } else {
      const starred = match[4] === '*'
      const title = (match[5] ?? '').trim()
      if (match[3] === 'section') {
        sec[0]++
        sec[1] = 0
        sec[2] = 0
        sections.push({ level: 1, number: starred ? '' : String(sec[0]), title })
      } else if (match[3] === 'subsection') {
        sec[1]++
        sec[2] = 0
        sections.push({ level: 2, number: starred ? '' : `${sec[0]}.${sec[1]}`, title })
      } else {
        sec[2]++
        sections.push({ level: 3, number: starred ? '' : `${sec[0]}.${sec[1]}.${sec[2]}`, title })
      }
    }
    match = re.exec(body)
  }

  return { labels, cites, sections }
}

/** LaTeX 的 \ref 只给编号，「如图 3 所示」里的「图」是作者自己写的；\eqref 才带括号 */
function refText(key: string, ctx: Ctx, paren: boolean): string {
  const target = ctx.labels.get(key.trim())
  if (!target) return '<span class="pg-doc-unresolved">??</span>'
  if (target.kind === 'eq') return paren ? `(${target.number})` : String(target.number)
  return String(target.number)
}

function renderTitleBlock(ctx: Ctx): string {
  const { title, author, date } = ctx.meta
  if (!title) return '<p class="pg-doc-note">没有写 \\title，\\maketitle 不会输出任何东西。</p>'
  let html = `<header class="pg-doc-title"><h2 class="pg-doc-title-text">${renderFlow(title, ctx, { inline: true })}</h2>`
  if (author) html += `<p class="pg-doc-author">${renderFlow(author, ctx, { inline: true })}</p>`
  if (date) html += `<p class="pg-doc-date">${renderFlow(date, ctx, { inline: true })}</p>`
  return `${html}</header>`
}

function renderToc(ctx: Ctx): string {
  if (!ctx.sections.length) return '<p class="pg-doc-note">还没有章节，目录会是空的。</p>'
  const rows = ctx.sections
    .map(
      (item) =>
        `<li class="is-l${item.level}"><span class="pg-doc-toc-num">${escapeHtml(item.number)}</span>${renderFlow(item.title, ctx, { inline: true })}</li>`,
    )
    .join('')
  return `<nav class="pg-doc-toc"><p class="pg-doc-toc-title">目录</p><ol>${rows}</ol></nav>`
}

function renderBibliography(file: string, ctx: Ctx): string {
  const head = '<section class="pg-doc-bib"><h2 class="pg-doc-h2">参考文献</h2>'
  if (!ctx.cites.size) {
    return `${head}<p class="pg-doc-note">正文里没有 \\cite，文献表会是空的。</p></section>`
  }
  const rows = [...ctx.cites.entries()]
    .map(
      ([key, number]) =>
        `<li><span class="pg-doc-toc-num">[${number}]</span><code>${escapeHtml(key)}</code><span class="pg-doc-note">条目由 BibTeX 从 ${escapeHtml(file)} 生成</span></li>`,
    )
    .join('')
  return `${head}<ol class="pg-doc-bib-list">${rows}</ol></section>`
}

function renderFigure(inner: string, ctx: Ctx, number: number): string {
  const caption = /\\caption\s*\{([^}]*)\}/.exec(inner)?.[1] ?? ''
  const graphics = /\\includegraphics\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/.exec(inner)
  const rest = inner
    .replace(/\\caption\s*\{[^}]*\}/g, '')
    .replace(/\\includegraphics\s*(?:\[[^\]]*\])?\s*\{[^}]*\}/g, '')
    .replace(/\\label\s*\{[^}]*\}/g, '')
    .replace(/\\centering/g, '')

  let html = '<figure class="pg-doc-figure">'
  if (graphics) {
    const width = /width\s*=\s*([\d.]+)\s*\\textwidth/.exec(graphics[1] ?? '')?.[1]
    const style = width ? ` style="width:${Math.round(Number(width) * 100)}%"` : ''
    html += `<div class="pg-doc-image"${style}><span class="pg-doc-image-tag">插图占位</span><code>${escapeHtml((graphics[2] ?? '').trim())}</code></div>`
  }
  const extra = renderFlow(rest, ctx).trim()
  if (extra) html += extra
  if (caption) {
    html += `<figcaption class="pg-doc-caption">图 ${number}　${renderFlow(caption, ctx, { inline: true })}</figcaption>`
  }
  return `${html}</figure>`
}

function renderFloat(inner: string, ctx: Ctx, number: number): string {
  const caption = /\\caption\s*\{([^}]*)\}/.exec(inner)?.[1] ?? ''
  const rest = inner
    .replace(/\\caption\s*\{[^}]*\}/g, '')
    .replace(/\\label\s*\{[^}]*\}/g, '')
    .replace(/\\centering/g, '')
  let html = '<figure class="pg-doc-figure">'
  if (caption) {
    html += `<p class="pg-doc-caption">表 ${number}　${renderFlow(caption, ctx, { inline: true })}</p>`
  }
  html += renderFlow(rest, ctx)
  return `${html}</figure>`
}

function renderList(inner: string, ctx: Ctx, ordered: boolean): string {
  const items = inner
    .split(/\\item\b/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<li>${renderFlow(part, ctx, { inline: true })}</li>`)
    .join('')
  if (!items) return ''
  return ordered ? `<ol class="pg-doc-list">${items}</ol>` : `<ul class="pg-doc-list">${items}</ul>`
}

function renderBibEnv(inner: string, ctx: Ctx): string {
  const rows = inner
    .split(/\\bibitem\s*\{[^}]*\}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<li>${renderFlow(part, ctx, { inline: true })}</li>`)
    .join('')
  const head = '<section class="pg-doc-bib"><h2 class="pg-doc-h2">参考文献</h2>'
  if (!rows) return `${head}<p class="pg-doc-note">thebibliography 里还没有 \\bibitem。</p></section>`
  return `${head}<ol class="pg-doc-bib-list">${rows}</ol></section>`
}

function renderEquation(inner: string, number: number): string {
  const tag = /\\tag\s*\{([^}]*)\}/.exec(inner)?.[1]?.trim()
  const source = inner.replace(/\\tag\s*\{[^}]*\}/g, '').replace(/\\label\s*\{[^}]*\}/g, '')
  const shown = tag || (number > 0 ? `(${number})` : '')
  const body = math(source, true)
  const num = shown ? `<span class="pg-doc-eq-num">${escapeHtml(shown)}</span>` : ''
  return `<div class="pg-doc-eq">${body}${num}</div>`
}

function renderRawEnv(name: string, inner: string): string {
  return `<div class="pg-doc-raw"><span class="pg-doc-raw-tag">${escapeHtml(name)} 未做排版</span><pre>${escapeHtml(inner.trim())}</pre></div>`
}

function renderEnvironment(name: string, inner: string, ctx: Ctx): string {
  if (name === 'figure') return renderFigure(inner, ctx, ++ctx.counters.fig)
  if (name === 'table') return renderFloat(inner, ctx, ++ctx.counters.tab)
  if (name === 'abstract') {
    return `<div class="pg-doc-abstract"><p class="pg-doc-abstract-title">摘要</p>${renderFlow(inner, ctx)}</div>`
  }
  if (name === 'center') return `<div class="pg-doc-center">${renderFlow(inner, ctx)}</div>`
  if (name === 'itemize') return renderList(inner, ctx, false)
  if (name === 'enumerate') return renderList(inner, ctx, true)
  if (name === 'thebibliography') return renderBibEnv(inner, ctx)
  if (name === 'equation' || name === 'equation*') {
    return renderEquation(inner, name === 'equation' ? ++ctx.counters.eq : 0)
  }
  if (name === 'align' || name === 'align*' || name === 'displaymath' || name === 'gather' || name === 'gather*') {
    return `<div class="pg-doc-eq">${math(inner, true)}</div>`
  }
  return renderRawEnv(name, inner)
}

interface CommandResult {
  consumed: number
  inline?: string
  block?: string
}

function handleCommand(rest: string, ctx: Ctx): CommandResult {
  const cmd = /^\\([a-zA-Z]+)\*?/.exec(rest)
  if (!cmd) {
    const esc = rest[1]
    if (esc === undefined) return { consumed: 1 }
    if (esc === '\\') return { consumed: 2, inline: '<br />' }
    if (esc === '[') {
      const end = rest.indexOf('\\]', 2)
      if (end > 0) return { consumed: end + 2, block: `<div class="pg-doc-eq">${math(rest.slice(2, end), true)}</div>` }
      return { consumed: 2 }
    }
    if (esc === '(') {
      const end = rest.indexOf('\\)', 2)
      if (end > 0) return { consumed: end + 2, inline: math(rest.slice(2, end), false) }
      return { consumed: 2 }
    }
    if (esc === '%' || esc === '$' || esc === '&' || esc === '_' || esc === '#' || esc === '{' || esc === '}') {
      return { consumed: 2, inline: escapeHtml(esc) }
    }
    if (esc === ' ') return { consumed: 2, inline: ' ' }
    return { consumed: 2 }
  }

  const name = cmd[1]
  let cursor = cmd[0].length
  const bracket = readBracket(rest, cursor)
  if (bracket) cursor = bracket.end
  const group = readGroup(rest, cursor)
  const arg = group?.value ?? ''
  const after = group ? group.end : cursor
  const starred = cmd[0].endsWith('*')

  if (name === 'begin') {
    const env = arg.trim()
    // \begin{figure}[htbp] 的可选参数不是正文内容，直接吃掉
    const option = readBracket(rest, after)
    const from = option ? option.end : after
    const tail = rest.slice(from)
    const endRe = new RegExp(`\\\\end\\s*\\{${env.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\}`)
    const found = endRe.exec(tail)
    const inner = found ? tail.slice(0, found.index) : tail
    return {
      consumed: from + (found ? found.index + found[0].length : tail.length),
      block: renderEnvironment(env, inner, ctx),
    }
  }

  if (name === 'end') return { consumed: after }

  if (name === 'maketitle') return { consumed: after, block: renderTitleBlock(ctx) }
  if (name === 'tableofcontents') return { consumed: after, block: renderToc(ctx) }
  if (name === 'bibliography') return { consumed: after, block: renderBibliography(arg.trim() || 'refs.bib', ctx) }
  if (name === 'newpage' || name === 'clearpage') return { consumed: after, block: '<hr class="pg-doc-break" />' }

  if (name === 'section' || name === 'subsection' || name === 'subsubsection') {
    let number = ''
    if (!starred) {
      if (name === 'section') {
        ctx.sec[0]++
        ctx.sec[1] = 0
        ctx.sec[2] = 0
        number = String(ctx.sec[0])
      } else if (name === 'subsection') {
        ctx.sec[1]++
        ctx.sec[2] = 0
        number = `${ctx.sec[0]}.${ctx.sec[1]}`
      } else {
        ctx.sec[2]++
        number = `${ctx.sec[0]}.${ctx.sec[1]}.${ctx.sec[2]}`
      }
    }
    const tag = name === 'section' ? 'h2' : name === 'subsection' ? 'h3' : 'h4'
    const cls = name === 'section' ? 'pg-doc-h2' : name === 'subsection' ? 'pg-doc-h3' : 'pg-doc-h4'
    const num = number ? `<span class="pg-doc-num">${number}</span>` : ''
    return { consumed: after, block: `<${tag} class="${cls}">${num}${renderFlow(arg, ctx, { inline: true })}</${tag}>` }
  }

  // 只声明元信息的命令：正文里出现也不该印出内容（预设常把 \title 写在 document 环境内）
  if (
    name === 'label' ||
    name === 'centering' ||
    name === 'noindent' ||
    name === 'tag' ||
    name === 'title' ||
    name === 'author' ||
    name === 'date' ||
    name === 'documentclass' ||
    name === 'usepackage' ||
    name === 'bibliographystyle'
  ) {
    return { consumed: after }
  }
  if (name === 'ref') return { consumed: after, inline: refText(arg, ctx, false) }
  if (name === 'eqref') return { consumed: after, inline: refText(arg, ctx, true) }
  if (name === 'cite') {
    const keys = arg
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
    if (!keys.length) return { consumed: after }
    return {
      consumed: after,
      inline: keys.map((key) => `<span class="pg-doc-cite">[${ctx.cites.get(key) ?? '?'}]</span>`).join(' '),
    }
  }
  if (name === 'includegraphics') {
    return {
      consumed: after,
      inline: `<span class="pg-doc-image is-inline"><span class="pg-doc-image-tag">插图占位</span><code>${escapeHtml(arg.trim())}</code></span>`,
    }
  }
  if (name === 'caption') {
    return { consumed: after, inline: `<span class="pg-doc-caption">${renderFlow(arg, ctx, { inline: true })}</span>` }
  }
  if (name === 'textbf' || name === 'mathbf') {
    return { consumed: after, inline: `<strong>${renderFlow(arg, ctx, { inline: true })}</strong>` }
  }
  if (name === 'textit' || name === 'emph') {
    return { consumed: after, inline: `<em>${renderFlow(arg, ctx, { inline: true })}</em>` }
  }
  if (name === 'texttt' || name === 'verb') {
    return { consumed: after, inline: `<code>${escapeHtml(arg)}</code>` }
  }
  if (name === 'item') return { consumed: after, inline: '• ' }

  // 没专门处理的命令：丢掉命令本身，保留它的参数内容
  if (group) return { consumed: after, inline: renderFlow(arg, ctx, { inline: true }) }
  return { consumed: cmd[0].length }
}

/** 把一段源码按行文顺序渲染成标记；块级命令与环境会打断段落 */
function renderFlow(text: string, ctx: Ctx, options: FlowOptions = {}): string {
  let out = ''
  let para = ''
  const flush = (): void => {
    const trimmed = para.trim()
    if (trimmed) out += options.inline ? trimmed : `<p class="pg-doc-p">${trimmed}</p>`
    para = ''
  }

  let i = 0
  while (i < text.length) {
    const rest = text.slice(i)
    const ch = text[i]

    if (!options.inline) {
      const blank = /^\n[ \t]*\n+/.exec(rest)
      if (blank) {
        flush()
        i += blank[0].length
        continue
      }
    }

    if (ch === '\\') {
      const result = handleCommand(rest, ctx)
      if (result.block) {
        flush()
        out += result.block
      } else if (result.inline) {
        para += result.inline
      }
      i += Math.max(1, result.consumed)
      continue
    }

    if (ch === '$') {
      if (rest.startsWith('$$')) {
        const end = rest.indexOf('$$', 2)
        if (end > 0) {
          flush()
          out += `<div class="pg-doc-eq">${math(rest.slice(2, end), true)}</div>`
          i += end + 2
          continue
        }
      }
      const end = rest.indexOf('$', 1)
      if (end > 0) {
        para += math(rest.slice(1, end), false)
        i += end + 1
        continue
      }
      para += '$'
      i++
      continue
    }

    if (ch === '~') {
      para += '&nbsp;'
      i++
      continue
    }

    if (ch === '\n') {
      para += ' '
      i++
      continue
    }

    const run = /^[^$\\\n~]+/.exec(rest)
    if (run) {
      para += textRun(run[0])
      i += run[0].length
      continue
    }

    para += escapeHtml(ch ?? '')
    i++
  }

  flush()
  return out
}

/** 文档档入口：导言区收成一行说明，正文排成一张样张 */
export function renderDocumentPreview(source: string): DocumentPreview {
  const meta = readMeta(source)
  const body = bodyOf(source)
  const scan = scanBody(body)
  const ctx: Ctx = {
    labels: scan.labels,
    cites: scan.cites,
    sections: scan.sections,
    meta,
    counters: { fig: 0, tab: 0, eq: 0 },
    sec: [0, 0, 0],
  }

  const parts: string[] = []
  if (meta.className) {
    parts.push(`文档类 ${meta.className}${meta.classOptions.length ? `（${meta.classOptions.join(', ')}）` : ''}`)
  }
  if (meta.packages.length) parts.push(`宏包 ${meta.packages.join(', ')}`)
  if (meta.bibStyle) parts.push(`文献样式 ${meta.bibStyle}`)
  const preamble = parts.length ? `<p class="pg-doc-preamble">${escapeHtml(parts.join(' ｜ '))}</p>` : ''

  const sheet = renderFlow(body, ctx).trim()
  const inner = sheet || '<p class="pg-doc-note">正文是空的：先写一个 \\begin{document} … \\end{document}。</p>'

  return { html: `<div class="pg-doc">${preamble}<div class="pg-doc-sheet">${inner}</div></div>` }
}
