import { describe, expect, it } from 'vitest'
import { renderDocumentPreview } from '@/lib/latex-document'
import { chapters } from '@/data/latex/syllabus'

const doc = (body: string, preamble = '\\documentclass[12pt]{article}\n\\usepackage{amsmath}'): string =>
  `${preamble}\n\\begin{document}\n${body}\n\\end{document}`

describe('LaTeX 文档档 · 排版预览', () => {
  it('把导言区收成一行说明，正文排出标题块与章节编号', () => {
    const html = renderDocumentPreview(
      doc(
        `\\maketitle
\\section{问题重述}
正文第一段。

\\subsection{模型假设}
正文第二段。`,
        '\\documentclass[12pt,a4paper]{article}\n\\usepackage{amsmath, booktabs}\n\\title{配送路径优化}\n\\author{张三}\n\\date{2026}',
      ),
    ).html

    expect(html).toContain('文档类 article（12pt, a4paper）')
    expect(html).toContain('宏包 amsmath, booktabs')
    expect(html).toContain('pg-doc-title')
    expect(html).toContain('配送路径优化')
    expect(html).toContain('张三')
    expect(html).toContain('<h2 class="pg-doc-h2"><span class="pg-doc-num">1</span>问题重述</h2>')
    expect(html).toContain('<h3 class="pg-doc-h3"><span class="pg-doc-num">1.1</span>模型假设</h3>')
    expect(html).toContain('正文第一段。')
    expect(html).toContain('正文第二段。')
    // 两段之间是段落，不是被空行吞掉
    expect(html.match(/class="pg-doc-p"/g)?.length).toBe(2)
  })

  it('图按出现顺序编号，题注在图下方，\\ref 指回同一个编号', () => {
    const html = renderDocumentPreview(
      doc(`求解流程如图 \\ref{fig:flow} 所示。

\\begin{figure}[htbp]
  \\centering
  \\includegraphics[width=0.8\\textwidth]{fig/flow.pdf}
  \\caption{遗传算法求解流程}
  \\label{fig:flow}
\\end{figure}`),
    ).html

    expect(html).toContain('插图占位')
    expect(html).toContain('fig/flow.pdf')
    expect(html).toContain('width:80%')
    expect(html).toContain('图 1　遗传算法求解流程')
    // \ref 只给编号，「如图」是作者自己写的，所以不会变成「如图 图 1」
    expect(html).toContain('求解流程如图 1 所示。')
    expect(html).not.toContain('pg-doc-unresolved')
    // 环境名后的可选参数 [htbp] 不该出现在正文里
    expect(html).not.toContain('[htbp]')
  })

  it('引用按首次出现顺序编号，文末生成文献表', () => {
    const html = renderDocumentPreview(
      doc(`收敛性见 \\cite{srinivas1994adaptive}，蚁群见 \\cite{dorigo1996ant}。
\\bibliography{refs}`),
    ).html

    expect(html).toContain('[1]')
    expect(html).toContain('[2]')
    expect(html).toContain('参考文献')
    expect(html).toContain('srinivas1994adaptive')
    expect(html).toContain('dorigo1996ant')
    expect(html).toContain('refs')
  })

  it('行内与独立公式交给 KaTeX，equation 带编号', () => {
    const html = renderDocumentPreview(
      doc(`目标函数为 $f(x)=\\sum_{i=1}^{n} x_i^2$。

\\begin{equation}
  \\min_{x} f(x)
\\end{equation}`),
    ).html

    expect(html).toContain('katex')
    expect(html).not.toContain('katex-error')
    expect(html).toContain('pg-doc-eq')
    expect(html).toContain('(1)')
  })

  it('源码里的尖括号不会变成标签，未知环境按源码展示', () => {
    const html = renderDocumentPreview(
      doc(`正文写 <script>alert(1)</script> 不该被执行。

\\begin{tabular}{lc}
项目 & 值 \\\\
\\end{tabular}`),
    ).html

    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('pg-doc-raw')
    expect(html).toContain('tabular')
  })

  it('没有正文时给出提示，而不是空白', () => {
    const html = renderDocumentPreview('\\documentclass{article}').html
    expect(html).toContain('pg-doc-note')
  })

  it('课程里所有文档档预设都能排出内容', () => {
    const presets = chapters.flatMap((chapter) => chapter.presets.filter((preset) => preset.mode === 'document'))
    expect(presets.length).toBeGreaterThanOrEqual(5)

    for (const preset of presets) {
      const html = renderDocumentPreview(preset.latex).html
      expect(html, preset.label).toContain('pg-doc-sheet')
      expect(html, preset.label).not.toContain('pg-doc-unresolved')
      expect(html.length, preset.label).toBeGreaterThan(200)
    }
  })

  it('写在 document 环境里的 \\title 只出现在标题块里一次', () => {
    const preset = chapters
      .flatMap((chapter) => chapter.presets)
      .find((item) => item.latex.includes('\\title{'))!
    const html = renderDocumentPreview(preset.latex).html
    const title = /\\title\{([^}]*)\}/.exec(preset.latex)?.[1] ?? ''
    expect(title).not.toBe('')
    expect(html).toContain('<h2 class="pg-doc-title-text">')
    expect(html.split(title).length - 1).toBe(1)
  })
})
