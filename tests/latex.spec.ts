import { describe, expect, it } from 'vitest'
import katex from 'katex'
import { agentPrompt, chapters, checklist, heroFlow, heroFormula, labExperiments, references, type Preset } from '@/data/latex/syllabus'

/** 与站点既有约定一致：核心式子都要能被 KaTeX 解析，改坏 LaTeX 会直接失败 */
function render(latex: string, displayMode = true): string {
  return katex.renderToString(latex, {
    displayMode,
    throwOnError: true,
    strict: false,
    trust: false,
  })
}

/** 只对 KaTeX 能处理的片段做渲染断言；文档骨架由结构检查覆盖 */
function renderable(preset: Preset): boolean {
  return preset.mode === 'formula' || preset.mode === 'table'
}

describe('LaTeX 排版课 · 数据层', () => {
  it('章节编号连续，且每章都有锚点、正文与预设', () => {
    expect(chapters).toHaveLength(6)
    expect(chapters.map((chapter) => chapter.index)).toEqual(['01', '02', '03', '04', '05', '06'])

    for (const chapter of chapters) {
      expect(chapter.id, `章节 ${chapter.index} 缺少锚点 id`).not.toBe('')
      expect(chapter.body.length, `章节 ${chapter.index} 缺少正文`).toBeGreaterThan(0)
      expect(chapter.presets.length, `章节 ${chapter.index} 缺少预设片段`).toBeGreaterThan(0)
      // 预设必须落在三档之一；文档档在样张里渲染结构骨架，同样有内容
      for (const preset of chapter.presets) {
        expect(['formula', 'table', 'document'], `章节 ${chapter.index} · ${preset.label} 模式非法`).toContain(
          preset.mode,
        )
        expect(preset.latex.trim().length).toBeGreaterThan(10)
      }
    }
  })

  it('每章的水印符号与背景符号簇都能被 KaTeX 解析', () => {
    for (const chapter of chapters) {
      expect(() => render(chapter.glyph), `章节 ${chapter.index} 的水印符号：${chapter.glyph}`).not.toThrow()
      expect(chapter.marks.length, `章节 ${chapter.index} 缺少背景符号簇`).toBeGreaterThan(0)
      for (const mark of chapter.marks) {
        expect(() => render(mark), `章节 ${chapter.index} 的背景符号：${mark}`).not.toThrow()
      }
    }
  })

  it('每章都有流场目标符号，且是单个非空字符', () => {
    for (const chapter of chapters) {
      expect(chapter.flow, `章节 ${chapter.index} 缺少流场目标`).not.toBe('')
      expect([...chapter.flow].length, `章节 ${chapter.index} 的流场目标应为单个符号`).toBe(1)
    }
    // 首屏流场目标是词
    expect(heroFlow).toBe('LaTeX')
  })

  it('第 01 章带 Agent 装环境的提示词，且内容可执行', () => {
    expect(agentPrompt.length).toBeGreaterThan(200)
    // 覆盖：确认系统、选安装方式、编译验证、给出结论
    expect(agentPrompt).toContain('操作系统')
    expect(agentPrompt).toContain('xelatex --version')
    expect(agentPrompt).toContain('\\begin{document}')
    expect(agentPrompt).toContain('是否可用')
  })

  it('参考文献样张覆盖数模论文常用类型，且条目非空', () => {
    expect(references.length).toBeGreaterThanOrEqual(8)
    const types = new Set(references.map((item) => item.type))
    for (const type of ['M', 'J', 'C', 'R/OL', 'S', 'EB/OL']) {
      expect(types.has(type), `缺少 ${type} 类型样例`).toBe(true)
    }
    // 中文期刊是数模论文里最常见的来源，样张里必须有一条
    expect(references.some((item) => item.type === 'J' && item.text.includes('中国工程科学'))).toBe(true)
    // 报告条目用 DOI 链接，比直接贴长 URL 稳定
    expect(references.find((item) => item.type === 'R/OL')!.text).toContain('https://doi.org/')
    for (const item of references) {
      expect(item.text.trim().length, `${item.type} 条目为空`).toBeGreaterThan(20)
      expect(item.note.trim().length, `${item.type} 缺少说明`).toBeGreaterThan(8)
    }
    // 期刊条目必须有「年, 卷(期): 起止页」这一段的形状
    const journal = references.find((item) => item.type === 'J')
    expect(journal!.text).toMatch(/\d{4},\s*\d+\(\d+\):\s*\d+-\d+/)
  })

  it('第 05 章讲的是文献表本身，标题与内容相符', () => {
    const chapter = chapters.find((item) => item.id === 'bibliography')!
    expect(chapter.title).toContain('参考文献')
    const text = chapter.body.join('')
    expect(text).toContain('参考文献放在正文之后')
    expect(text).toContain('GB/T 7714')
    // 预设里要有国标/美赛对照
    expect(chapter.presets.some((preset) => preset.label.includes('国标'))).toBe(true)
    // 标题里的「投稿模板」也要有实物：一份美赛摘要页骨架
    expect(chapter.body.join('')).toContain('美赛摘要页骨架')
    const submission = chapter.presets.find((preset) => preset.label.includes('美赛') && preset.mode === 'document')
    expect(submission, '缺少美赛投稿骨架').toBeTruthy()
    expect(submission!.latex).toContain('\\begin{abstract}')
    expect(submission!.latex).toContain('\\maketitle')
  })

  it('第 04 章标题含「图」，正文与预设都真的讲了图', () => {
    const chapter = chapters.find((item) => item.id === 'tables')!
    expect(chapter.title).toContain('图')
    const text = chapter.body.join('')
    expect(text).toContain('题注')
    expect(text).toContain('caption')
    expect(text).toContain('subfigure')
    const figurePreset = chapter.presets.find((preset) => preset.latex.includes('\\begin{figure}'))
    expect(figurePreset, '缺少插图预设').toBeTruthy()
    expect(figurePreset!.latex).toContain('\\caption')
    expect(figurePreset!.latex).toContain('\\label')
    expect(figurePreset!.latex).toContain('\\ref')
  })

  it('equation 预设显式写编号：KaTeX 不会自动编号', () => {
    const presets = chapters.flatMap((chapter) => chapter.presets)
    const eq = presets.find((preset) => preset.label.includes('equation'))
    expect(eq, '缺少 equation 预设').toBeTruthy()
    // KaTeX 的 \begin{equation} 不自动编号，必须用 \tag 才有编号
    expect(eq!.latex).toContain('\\tag{')
    const html = render(eq!.latex)
    expect(html).toContain('katex-tag')
    // 编号在 katex-tag 里被拆成多个 span，先取该段再剥标签
    const tagText = html.slice(html.indexOf('katex-tag')).replace(/<[^>]*>/g, '').replace(/[\u200b\s]/g, '')
    expect(tagText).toContain('(1)')
  })

  it('每个公式预设都能渲染出可见层', () => {
    for (const chapter of chapters) {
      for (const preset of chapter.presets) {
        if (preset.mode !== 'formula') continue
        const html = render(preset.latex)
        expect(html, `${chapter.index} · ${preset.label}`).toContain('katex-html')
        expect(html, `${chapter.index} · ${preset.label} 出现错误`).not.toContain('katex-error')
      }
    }
  })

  it('所有可渲染的预设片段都能被 KaTeX 解析且不产生错误节点', () => {
    const checked: string[] = []

    for (const chapter of chapters) {
      for (const preset of chapter.presets) {
        if (!renderable(preset)) continue
        const html = render(preset.latex)
        checked.push(`${chapter.index} · ${preset.label}`)
        expect(html.length, `${chapter.index} · ${preset.label} 渲染结果为空`).toBeGreaterThan(0)
        expect(html.includes('katex-error'), `${chapter.index} · ${preset.label} 出现 KaTeX 错误`).toBe(false)
      }
    }

    expect(checked.length).toBeGreaterThan(6)
  })

  it('三线表预设用三条横线构成顶线、栏目线、底线', () => {
    const tablePresets = chapters.flatMap((chapter) =>
      chapter.presets.filter((preset) => preset.mode === 'table'),
    )

    expect(tablePresets.length).toBeGreaterThanOrEqual(2)

    for (const preset of tablePresets) {
      // KaTeX 不识别 booktabs 的 \toprule / \midrule / \bottomrule，
      // 预览用 \hline 承担三条线，位置一致（见 syllabus.ts 第 04 章正文说明）
      const ruleCount = (preset.latex.match(/\\hline/g) ?? []).length
      expect(ruleCount, `${preset.label} 的横线不足三条`).toBeGreaterThanOrEqual(3)
      expect(preset.latex).not.toContain('\\toprule')
      expect(preset.latex).toContain('\\begin{array}')
      expect(preset.latex).not.toContain('\\begin{table}')
      expect(() => render(preset.latex), preset.label).not.toThrow()
    }
  })

  it('公式预设覆盖 aligned / cases / bmatrix 等建模常用环境', () => {
    const formulaPresets = chapters.flatMap((chapter) =>
      chapter.presets.filter((preset) => preset.mode === 'formula'),
    )
    const joined = formulaPresets.map((preset) => preset.latex).join('\n')

    for (const environment of ['aligned', 'cases', 'bmatrix', 'equation']) {
      expect(joined, `缺少 ${environment} 环境的示例`).toContain(environment)
    }
  })

  it('文档骨架预设包含 documentclass 与 document 环境', () => {
    const docPresets = chapters.flatMap((chapter) =>
      chapter.presets.filter((preset) => preset.mode === 'document'),
    )

    expect(docPresets.length).toBeGreaterThanOrEqual(3)

    for (const preset of docPresets) {
      expect(preset.latex).toContain('\\documentclass')
      expect(preset.latex).toContain('\\begin{document}')
      expect(preset.latex).toContain('\\end{document}')
    }
  })

  it('首屏巨型公式能被 KaTeX 解析', () => {
    const html = render(heroFormula)
    expect(html.length).toBeGreaterThan(0)
    expect(html.includes('katex-error')).toBe(false)
    // 与算法图鉴的 Rastrigin 地形呼应
    expect(heroFormula).toContain('\\cos')
    expect(heroFormula).toContain('\\sum')
  })

  it('每章都配了速查与报错对照，侧栏不空', () => {
    for (const chapter of chapters) {
      expect(chapter.aside.cheat.length, `章节 ${chapter.index} 缺少速查条目`).toBeGreaterThanOrEqual(4)
      expect(chapter.aside.errors.length, `章节 ${chapter.index} 缺少报错对照`).toBeGreaterThanOrEqual(2)

      for (const item of chapter.aside.cheat) {
        expect(item.term.trim(), `章节 ${chapter.index} 速查缺命令`).not.toBe('')
        expect(item.note.trim(), `章节 ${chapter.index} 速查缺说明`).not.toBe('')
      }

      for (const item of chapter.aside.errors) {
        expect(item.message.trim(), `章节 ${chapter.index} 报错缺原文`).not.toBe('')
        expect(item.cause.trim(), `章节 ${chapter.index} 报错缺原因`).not.toBe('')
        expect(item.fix.trim(), `章节 ${chapter.index} 报错缺改法`).not.toBe('')
      }
    }
  })

  it('课程末尾的动手实验覆盖四个要点，且都回扣到章节', () => {
    expect(labExperiments.map((item) => item.id)).toEqual(['align', 'rules', 'cite', 'compile'])

    const indexes = new Set(chapters.map((chapter) => chapter.index))
    for (const item of labExperiments) {
      expect(item.title.trim(), `${item.id} 缺标题`).not.toBe('')
      expect(item.hint.trim(), `${item.id} 缺提示`).not.toBe('')
      expect(indexes.has(item.chapterIndex), `${item.id} 回扣的章节不存在`).toBe(true)
    }
  })

  it('检查清单条目都有标签与说明，且 id 不重复', () => {
    expect(checklist.length).toBeGreaterThanOrEqual(6)

    const ids = new Set<string>()
    for (const item of checklist) {
      expect(item.label, `清单项 ${item.id} 缺少标签`).not.toBe('')
      expect(item.hint, `清单项 ${item.id} 缺少说明`).not.toBe('')
      ids.add(item.id)
    }

    expect(ids.size).toBe(checklist.length)
  })
})
