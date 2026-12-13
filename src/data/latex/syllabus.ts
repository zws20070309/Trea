/**
 * LaTeX 排版课的数据层：章节文案、对照示例与校样台预设片段。
 * 内容集中放在这里，测试可以直接引用（见 tests/latex.spec.ts）。
 */

/** 校样台的三档渲染模式：KaTeX 不是完整 LaTeX 引擎，按能力分档，不假装都能渲染 */
export type PlaygroundMode = 'formula' | 'table' | 'document'

export interface Preset {
  label: string
  mode: PlaygroundMode
  latex: string
}

export interface Chapter {
  /** 锚点 id，用于章节索引跳转 */
  id: string
  /** 章序号，如 01 */
  index: string
  title: string
  /** 这一章解决什么问题 */
  lede: string
  /** 章页水印：用 KaTeX 渲染的巨型数学符号 */
  glyph: string
  /** 流场目标：滚动到本章时，背景流场重新凝聚成的 Unicode 数学符号 */
  flow: string
  /** 背景符号簇：散落在章节里、随滚动做视差漂移的 KaTeX 符号 */
  marks: string[]
  /** 正文段落 */
  body: string[]
  /** 常见坑 */
  pitfalls: string[]
  /** 建模实战 */
  practice?: { title: string; body: string[] }
  /** 侧栏：速查卡放正文旁边，报错对照放「常见坑」旁边，正好补上章页空着的半边 */
  aside: ChapterAside
  /** 本章校样台的预设片段；第一个作为「原稿 → 样张」静态对照卡 */
  presets: Preset[]
}

/** 速查卡的一行：写什么 → 得到什么；sample 是可选的 KaTeX 小样张 */
export interface AsideItem {
  term: string
  note: string
  sample?: string
}

/** 报错对照的一行：报错原文 → 原因 → 改法 */
export interface AsideError {
  message: string
  cause: string
  fix: string
}

export interface ChapterAside {
  cheat: AsideItem[]
  errors: AsideError[]
}

/** 课程末尾的动手实验：每个实验对应一章的一个「必须亲眼看到」的要点 */
export interface LabExperiment {
  id: 'align' | 'rules' | 'cite' | 'compile'
  /** 对应章节序号，说明这个实验回扣哪一章 */
  chapterIndex: string
  title: string
  hint: string
}

export interface ChecklistItem {
  id: string
  label: string
  hint: string
}

/** 一条参考文献样例：类型标识 + 著录正文 + 这条示范了什么 */
export interface ReferenceSample {
  /** GB/T 7714 的文献类型标识：M 专著 / J 期刊 / C 会议录 / S 标准 / EB/OL 电子资源 */
  type: string
  /** 著录正文（不含序号，序号由列表自动生成） */
  text: string
  /** 这一条在示范什么写法 */
  note: string
}

/** 首屏巨型公式：Rastrigin 函数，与算法图鉴里 SA / PSO 的地形呼应 */
export const heroFormula = String.raw`\min_{x \in \mathbb{R}^n}\; f(x) = \sum_{i=1}^{n}\Bigl(x_i^2 - 10\cos(2\pi x_i) + 10\Bigr)`

/** 首屏流场目标：栅格化进背景流场的词 */
export const heroFlow = 'LaTeX'

/**
 * 第 01 章的 Agent 提示词：把「装一套能用的 LaTeX 环境」整件事交给 Agent 去跑。
 * 用户复制后粘给自己的 Agent 即可，Agent 会按系统选安装方式并做编译验证。
 */
export const agentPrompt = `请帮我在当前这台电脑上装好一套能用的 LaTeX 环境，并当场验证它真的能编译。

1. 先确认我的操作系统（Windows / macOS / Linux），以及是否已经装过 TeX Live / MiKTeX / MacTeX。
2. 按系统选安装方式，装完整版（不要只装 basic，缺宏包会很难受）：
   - Windows：装 TeX Live（推荐）或 MiKTeX
   - macOS：装 MacTeX
   - Linux：装 TeX Live（Debian/Ubuntu 用 apt install texlive-full，其它发行版用对应包管理器）
3. 装完确认这两个命令都能正常输出版本号：
   pdflatex --version
   xelatex --version
4. 在一个临时目录里写一份最小测试文档 test.tex，用 xelatex 编译：
   \\documentclass[12pt]{article}
   \\usepackage{ctex}
   \\usepackage{amsmath, booktabs}
   \\begin{document}
   中文测试：$\\sum_{i=1}^{n} x_i^2$
   \\begin{tabular}{lc}
   \\hline
   项目 & 值 \\\\
   \\hline
   样本数 & 60 \\\\
   \\hline
   \\end{tabular}
   \\end{document}
5. 确认成功生成 test.pdf，并且 PDF 里中文和公式都显示正常（不是方块或问号）。
6. 把最终用的编译命令、test.pdf 的完整路径、以及中途遇到的问题和解决办法列给我。

最后明确告诉我两件事：环境是否可用、测试是否通过。如果某一步失败，不要跳过，停下来把报错原文贴给我。`

/**
 * 参考文献样张：按 GB/T 7714—2015 著的八条真实条目，
 * 覆盖数模论文最常用的六种类型，逐条说明它在示范哪种写法。
 */
export const references: ReferenceSample[] = [
  {
    type: 'M',
    text: '姜启源, 谢金星, 叶俊. 数学模型[M]. 5版. 北京: 高等教育出版社, 2018.',
    note: '专著：作者. 题名[M]. 版本. 出版地: 出版者, 年份. 版本写在题名之后。',
  },
  {
    type: 'J',
    text: '李德毅, 刘常昱. 论正态云模型的普适性[J]. 中国工程科学, 2004, 6(8): 28-34.',
    note: '中文期刊：作者用逗号分隔，题名后接 [J]；刊名、年、卷(期)、起止页缺一不可。',
  },
  {
    type: 'J',
    text: 'Srinivas M, Patnaik L M. Adaptive probabilities of crossover and mutation in genetic algorithms[J]. IEEE Transactions on Systems, Man, and Cybernetics, 1994, 24(4): 656-667.',
    note: '期刊：作者. 题名[J]. 刊名, 年, 卷(期): 起止页. 卷与期不能省，页码用起止页。',
  },
  {
    type: 'J',
    text: 'Dorigo M, Maniezzo V, Colorni A, et al. Ant system: optimization by a colony of cooperating agents[J]. IEEE Transactions on Systems, Man, and Cybernetics, Part B, 1996, 26(1): 29-41.',
    note: '三位以上作者：国标只列前三位，后加「, 等」；英文条目写「, et al.」。',
  },
  {
    type: 'C',
    text: "Kennedy J, Eberhart R. Particle swarm optimization[C]//Proceedings of ICNN'95: International Conference on Neural Networks. Perth: IEEE, 1995: 1942-1948.",
    note: '会议论文：类型标识 [C]，接「//」再写会议录名称、出版地、出版者与页码。',
  },
  {
    type: 'R/OL',
    text: 'SWAMINATHAN R, GROSSBERG M D, NAYAR S K. A general framework for designing catadioptric imaging and projection systems[R/OL]. (2003)[2026-04-25]. https://doi.org/10.7916/D81C24QZ.',
    note: '报告：类型标识 [R/OL]，写（更新日期）[引用日期]；有 DOI 就给 DOI 链接，比长 URL 稳定。',
  },
  {
    type: 'S',
    text: '国家质量监督检验检疫总局, 中国国家标准化管理委员会. 信息与文献 参考文献著录规则: GB/T 7714—2015[S]. 北京: 中国标准出版社, 2015.',
    note: '标准：类型标识 [S]，标准号紧跟在题名之后，年份与标准号一致。',
  },
  {
    type: 'EB/OL',
    text: 'UCI Machine Learning Repository. Iris data set[EB/OL]. (2024-01-01)[2026-11-20]. https://archive.ics.uci.edu/dataset/53/iris.',
    note: '电子资源：类型标识 [EB/OL]，写（更新日期）[引用日期]，URL 要完整且不手动断行。',
  },
]

/**
 * 课程末尾的动手实验：四个必须亲眼看到才能记住的要点，
 * 每个都回扣一章，交互本身在 LatexLab.vue 里实现。
 */
export const labExperiments: LabExperiment[] = [
  {
    id: 'align',
    chapterIndex: '03',
    title: '对齐点放在哪',
    hint: '切换 & 的位置，看三行式子的对齐怎么变。',
  },
  {
    id: 'rules',
    chapterIndex: '04',
    title: '三线表的线宽',
    hint: '切换三种线型，看层次是怎么出来的。',
  },
  {
    id: 'cite',
    chapterIndex: '05',
    title: '引用顺序决定编号',
    hint: '调换两条引用在正文里的先后，看编号和文献表怎么重排。',
  },
  {
    id: 'compile',
    chapterIndex: '02',
    title: '为什么要编译两次',
    hint: '连着编译三次，看目录和交叉引用什么时候才对。',
  },
]

export const chapters: Chapter[] = [
  {
    id: 'setup',
    index: '01',
    title: '先跑通 · 环境与第一份文档',
    lede: '大部分「LaTeX 太难」其实是编译没跑通，不是排版难。这一章先把环境打通，写出第一份能编译的文档。',
    glyph: String.raw`\sum`,
    flow: '∑',
    marks: [String.raw`\sum`, String.raw`\int`, String.raw`\partial`],
    body: [
      '三条路子：本地 TeX Live / MiKTeX、在线 Overleaf，以及本站这种零后端的片段预览。前两者能产出完整 PDF，本站只能渲染公式与表格片段——但它足够让你先看清排版结果，再决定要不要装环境。',
      '编译流程就是一次 `.tex` → `.pdf` 的转换。命令行里跑 `pdflatex main.tex`，编辑器里按快捷键也一样。真正要学的是看报错：第一条错误通常才是根因，后面那一串往往是它的连锁反应。',
      '一份最小文档只需要三行：声明文档类、写正文、结束。编译通过之前，不要急着调版式——版式是后面几章的事。',
      '本次实验：题目就一句话——同一份销量，只接趋势的三条线都错过了旺季；补上去年同月与平均同比增量后，第 49–60 月谁更接近实际？先记一行结论：七法里「去年同月 + Δ」的 12 期 RMSE 是 2.815 件，第 52 月预测 209.5806 件、实测 208 件。',
      '但要把浏览器预览和真实编译分开：本站校样台用 KaTeX 在浏览器里渲染公式与表格片段，不产出 PDF，也不跑 BibTeX、不生成编号；只有 `xelatex` 真的跑完两遍，才会有 .pdf、目录和 `\\eqref` 的编号。同一段源码在预览里看着对，不代表 PDF 里也对。',
    ],
    pitfalls: [
      '中文掉字：文档类没加载中文宏包，或源文件编码与编译器不一致。',
      '宏包缺失：用了没安装的宏包，报错会直接指名道姓，装上即可。',
      '改动不生效：编辑器没保存，或编译器缓存了旧产物——清一遍中间文件再编译。',
    ],
    practice: {
      title: '把本次题目写进第一份能编译的文档',
      body: [
        '在最小文档里写两个 `\\section`：问题重述抄上面那句题目，结果先留一行「2.815 件 / 第 52 月 −1.5806 件」。用 `xelatex` 连编两遍，确认 PDF 里中文、Δ 与 RMSE 都正常显示——预览通过不等于编译通过。',
      ],
    },
    aside: {
      cheat: [
        { term: 'pdflatex main.tex', note: '纯英文与公式用它编译，产出 main.pdf' },
        { term: 'xelatex main.tex', note: '文档里有中文就换它，配合 ctex 宏包' },
        { term: '\\documentclass[12pt]{article}', note: '文档类：字号、纸张都在这，整篇只能出现一次' },
        { term: '\\begin{document} … \\end{document}', note: '正文范围，编译只看这一段' },
        { term: '第一条报错', note: '通常才是根因，后面那一串是它的连锁反应' },
        { term: 'xelatex main.tex ×2', note: '第一遍写 .aux，第二遍才有目录与 `\\eqref` 编号；浏览器预览不产生这些' },
      ],
      errors: [
        {
          message: "! LaTeX Error: File `ctex.sty' not found.",
          cause: '宏包没装（只装了 basic 版）',
          fix: '装完整版 TeX Live，或 tlmgr install ctex',
        },
        {
          message: '! Undefined control sequence',
          cause: '用了没加载的宏包里的命令',
          fix: '在导言区补上对应的 \\usepackage{}',
        },
        {
          message: '中文变成方块或问号',
          cause: '没用 xelatex，或没加载 ctex',
          fix: '改用 xelatex 并加 \\usepackage{ctex}',
        },
      ],
    },
    presets: [
      {
        label: '第一份文档里的式子',
        mode: 'formula',
        latex: String.raw`\begin{equation}
  \hat{y} = \beta_0 + \beta_1 x
\end{equation}`,
      },
      {
        label: '最小可编译文档',
        mode: 'document',
        latex: String.raw`\documentclass[12pt]{article}
\usepackage{amsmath}

\begin{document}
  \section{问题重述}
  正文从这里开始，先让它编译通过。
\end{document}`,
      },
    ],
  },
  {
    id: 'skeleton',
    index: '02',
    title: '骨架 · 文档结构与宏包',
    lede: '文档类、宏包、章节、页边距。骨架定下来，后面所有排版才有处可依。',
    glyph: String.raw`\int`,
    flow: '∫',
    marks: [String.raw`\int`, String.raw`\prod`, String.raw`\oint`],
    body: [
      '`\\documentclass` 是整篇文档的根，字号、纸张、是否双面都在这里定。它只能出现一次，且必须排在所有宏包之前。',
      '宏包不是越多越好。每一个宏包都会增加编译时间，也可能互相冲突——两个宏包改了同一个底层命令，后加载的会悄悄覆盖先加载的。只引真正要用到的。',
      '章节用 `\\section` / `\\subsection`，目录用 `\\tableofcontents`。页边距交给 `geometry`，比手写 `\\margin` 可靠，也方便整体调整。',
      '本次实验的五节骨架可以直接照抄：数据（第 1–48 月训练、第 49–60 月评测，数据 ID `sales-60`、种子 20260303）、假设（12 期周期已知，训练期平均同比增量 Δ = 18.7806 件）、方法（Drift / OLS / Holt / 朴素 / 均值 / 去年同月 / 去年同月 + Δ 七法）、结果（七行 RMSE 与两情景对照）、限制（合成数据、单种子、未做显著性）。五节各写一个 `\\section`；导言区只留 `ctex`、`amsmath`、`booktabs`、`graphicx`、`geometry`，`hyperref` 仍排最后。',
    ],
    pitfalls: [
      '宏包顺序敏感：`hyperref` 要放在最后，它是少数有明确顺序要求的宏包。',
      '`\\input` 与 `\\include` 的取舍：小文件用 `\\input`；`\\include` 会强制分页，长文档才需要。',
      '目录不更新：需要连续编译两次，第二次才能拿到正确的页码。',
    ],
    practice: {
      title: '建模论文的固定骨架',
      body: [
        '数学建模论文的结构基本固定：摘要、问题重述、模型假设、符号说明、模型建立与求解、结果分析、参考文献、附录。先把这份骨架搭成 `\\section`，再往里填内容，比边写边调版式快得多。',
        '落到本次实验：五节标题先写出来，编译两遍看目录里五节齐不齐；「数据」一节只写第 1–48 / 49–60 的切分与种子，「限制」一节先空着，留到第 06 章逐条填。',
      ],
    },
    aside: {
      cheat: [
        { term: '\\documentclass', note: '字号、纸张、是否双面都在这里定' },
        { term: '\\usepackage{}', note: '按需加载；hyperref 放最后，它对顺序敏感' },
        { term: '\\section{} / \\subsection{}', note: '章节与小节，目录靠它们生成' },
        { term: '\\tableofcontents', note: '目录：连续编译两次才拿到正确页码' },
        { term: 'geometry', note: '页边距交给它，比手写 \\margin 可靠' },
        { term: '\\input / \\include', note: '拆文件；include 会强制分页，长文档才用' },
      ],
      errors: [
        {
          message: '! LaTeX Error: Option clash for package',
          cause: '两个宏包改了同一个底层选项',
          fix: '只留一个，或调整加载顺序',
        },
        {
          message: '目录页码全是 ??',
          cause: '只编译了一次，页码还没写进 .aux',
          fix: '再编译一次',
        },
        {
          message: '\\include 之后多出空白页',
          cause: 'include 自带强制分页',
          fix: '小文件改用 \\input',
        },
      ],
    },
    presets: [
      {
        label: '建模论文骨架',
        mode: 'document',
        latex: String.raw`\documentclass[12pt,a4paper]{article}
\usepackage{amsmath, amssymb, booktabs, geometry}

\begin{document}
  \title{基于遗传算法的配送路径优化}
  \author{}
  \date{}
  \maketitle
  \tableofcontents

  \section{问题重述}
  \section{模型假设}
  \section{模型建立与求解}
\end{document}`,
      },
      {
        label: '宏包按需加载',
        mode: 'document',
        latex: String.raw`\documentclass[12pt,a4paper]{article}
\usepackage{amsmath, amssymb}
\usepackage{booktabs}
\usepackage{graphicx}
\usepackage[margin=2.5cm]{geometry}
\usepackage{hyperref}

\begin{document}
  \section{问题重述}
  只加载真正用到的宏包。
\end{document}`,
      },
    ],
  },
  {
    id: 'math',
    index: '03',
    title: '公式 · 编号与多行对齐',
    lede: '行内与独立、编号与引用、多行对齐。公式排错，往往不是符号写错，而是环境选错了。',
    glyph: String.raw`\alpha`,
    flow: 'α',
    marks: [String.raw`\alpha`, String.raw`\beta`, String.raw`\gamma`, String.raw`\Delta`],
    body: [
      '行内公式用 `$...$`，独立公式用 `\\begin{equation}`。独立公式会自动编号，引用它用 `\\eqref{}`，不要手写编号——改了顺序，编号就全乱。',
      '注意：本站的校样台用 KaTeX 渲染，它不会自动编号，所以样张里的编号是用 `\\tag{1}` 显式写出来的；在真正的 LaTeX 里删掉 `\\tag`，`equation` 会自己编号。',
      '多行公式用 `aligned` 或 `align`。`&` 是对齐点，放在等号前面，几行就会整齐地排成一列。',
      '长公式在页面边缘断行，是因为它超过了版心宽度。优先用 `aligned` 把它拆成多行，而不是缩小字号或强行换行。',
      '本次实验的记号先定死：t 是月份（t = 1, …, 60，单位月），$y_t$ 是第 t 月销量（单位件），h 是预测步长（h = 1, …, 12）。训练期平均同比增量取第 13–48 月共 36 个同比差的均值：$\\Delta = \\frac{1}{36}\\sum_{t=13}^{48}\\left(y_t - y_{t-12}\\right) = 18.7806$ 件——求和从 t = 13 起，减去的 t − 12 落在第 1–36 月；上界写错，就会多算或少算整整一年。',
      '两个下游式子：$\\hat{y}_{48+h} = y_{48+h-12} + \\Delta$（h = 1 即第 49 月），$\\mathrm{RMSE} = \\sqrt{\\frac{1}{12}\\sum_{h=1}^{12}\\left(y_{48+h} - \\hat{y}_{48+h}\\right)^2}$，单位仍是件。第 52 月实测 208 件、预测 209.5806 件，在求和中贡献的是 −1.5806 件这一项；12 项合起来才是表里的 2.815 件。',
    ],
    pitfalls: [
      '文本模式下 `^` 和 `_` 会报错：它们只在数学模式里才有上标下标的意思。',
      '`\\left(` 滥用：每个括号都手动放大，整篇公式的括号会大小不一，反而难看。',
      '`\\nonumber` 吃掉编号：本想取消某一行编号，结果把整个环境的编号都取消了。',
    ],
    practice: {
      title: '建模里最常用的三类式子',
      body: [
        '目标函数用 `\\min` / `\\max` 起头，约束条件用 `aligned` 逐条列出，评价式用 `\\frac` 或 `\\sqrt`。这三类式子在建模论文里出现频率最高，先把它们排熟。',
        '本次就练这一对式子：Δ 与 RMSE 各写一个 `equation`，分别 `\\label{eq:delta}`、`\\label{eq:rmse}`，正文用 `\\eqref{eq:delta}` 引用；求和写满 36 项、上界停在 48，再编译看编号连不连得上。',
      ],
    },
    aside: {
      cheat: [
        { term: '$...$', sample: 'x_i^2', note: '行内公式，嵌在句子里' },
        { term: '\\begin{equation}', sample: 'f(x)=x^2', note: '独立公式，自动编号' },
        {
          term: '\\begin{aligned}',
          sample: '\\begin{aligned}a&=b\\\\c&=d\\end{aligned}',
          note: '& 是对齐点，放在等号前就排成一列',
        },
        { term: '\\begin{cases}', sample: '\\begin{cases}x\\\\-x\\end{cases}', note: '分段函数' },
        { term: '\\begin{bmatrix}', sample: '\\begin{bmatrix}1&2\\\\3&4\\end{bmatrix}', note: '矩阵与分块' },
        { term: '\\tag{n} / \\eqref{}', note: '手动指定编号；引用编号别手写' },
        {
          term: '\\sum_{t=13}^{48}',
          sample: '\\Delta=\\frac{1}{36}\\sum_{t=13}^{48}(y_t-y_{t-12})=18.7806',
          note: '本次实验的 Δ：36 个同比差的均值，求和边界 13–48',
        },
      ],
      errors: [
        {
          message: '! Missing $ inserted',
          cause: '文本模式里用了 ^ 或 _',
          fix: '把它们包进 $...$',
        },
        {
          message: '! Undefined control sequence \\begin{align}',
          cause: '没加载 amsmath',
          fix: '导言区加 \\usepackage{amsmath}',
        },
        {
          message: '编号突然少了一个',
          cause: '\\nonumber 把整个环境的编号都取消了',
          fix: '只给要取消的那一行加 \\notag',
        },
      ],
    },
    presets: [
      {
        label: 'align 多行对齐',
        mode: 'formula',
        latex: String.raw`\begin{aligned}
  \min \quad & \sum_{i=1}^{n}\sum_{j=1}^{m} c_{ij} x_{ij} \\
  \text{s.t.} \quad & \sum_{i=1}^{n} x_{ij} = 1, \quad j = 1, \dots, m \\
  & x_{ij} \in \{0, 1\}
\end{aligned}`,
      },
      {
        label: 'equation 编号',
        mode: 'formula',
        // KaTeX 不是完整 LaTeX 引擎，equation 不会自动编号，所以用 \tag 显式写出；
        // 真实的 LaTeX 里 \begin{equation} 会自动编号，不用手写 tag。
        latex: String.raw`\begin{equation}
  \min_{x \in \mathbb{R}^n} f(x) = \sum_{i=1}^{n} x_i^2
  \tag{1}
\end{equation}`,
      },
      {
        label: 'cases 分段函数',
        mode: 'formula',
        latex: String.raw`f(x) = \begin{cases}
  x^{2}, & x \geq 0 \\
  -x,   & x < 0
\end{cases}`,
      },
      {
        label: '矩阵与分块',
        mode: 'formula',
        latex: String.raw`A = \begin{bmatrix}
  1 & 2 & 3 \\
  4 & 5 & 6 \\
  7 & 8 & 9
\end{bmatrix}`,
      },
    ],
  },
  {
    id: 'tables',
    index: '04',
    title: '三线表与图',
    lede: '建模论文的表格是三线的，不用网格线。图的编号与位置，也有自己的规矩。',
    glyph: String.raw`\infty`,
    flow: '∞',
    marks: [String.raw`\infty`, String.raw`\leq`, String.raw`\geq`, String.raw`\approx`],
    body: [
      '三线表只有三条线：顶线、栏目线、底线，靠 `booktabs` 的 `\\toprule` / `\\midrule` / `\\bottomrule` 生成。网格线会让表格显得拥挤，也不符合学术排版惯例。',
      '三线表的线宽是讲究的：顶线和底线用 1.5 磅（粗），栏目线用 0.5 磅（细），这样表头和数据之间才有层次。本站的校样台用 HTML 渲染标准三线表，按这个线宽规格呈现——顶底粗、栏目细，和真正投稿时的 booktabs 效果一致。源码里仍写 `\\hline`，对比实验室导出的 LaTeX 结果表就是标准三线表，可以直接贴。',
      '表格里的数字要对齐，单位写在表头，而不是每个单元格里都写一遍。跨页的长表格交给 `longtable`。',
      '图必须有题注，且题注在图下方（表的题注在表上方）。正文引用用 `\\ref{fig:flow}`，写成「如图 3 所示」，不要写「如下图」——图会随排版移动，只有编号才是稳定的锚点。',
      '插图宽度用相对单位，例如 `width=0.8\\textwidth`，不要写死像素；矢量图存 PDF / EPS，位图至少 300 dpi，否则打印会糊。并排子图用 `subfigure` 或 `subcaption`，每个子图有自己的 (a)(b) 题注，整组在最下方再给一个总题注。',
      '本次实验的结果就是一张七行表：A=9.5 一列里「去年同月 + Δ」以 2.815 件最低，关掉季节（A=0）后 Holt 以 2.042 件最低，同一方法从 2.815 变成 2.811 件；差值列按「关 − 开」写，−0.004 件的负号只表示关掉季节后误差更小，不表示方法更强。',
      '图必须和这张表对得上：横轴第 49–60 月，实测线与两情景的预测线画在同一个纵轴域（同一组上下限、单位件），图题写清「A=9.5 与 A=0，第 49–60 月」，图注回指表 1 的行号。两情景真值不同，不要拼成一张排行榜，也不要为了好看把纵轴截成两段。',
    ],
    pitfalls: [
      '表格溢出：列太宽，撑出版心。宁可拆成两张表，也不要缩小字号硬塞。',
      '`caption` 位置放错：图在上、表在下，位置反了编号会跟着乱。',
      '子图编号断层：`subfigure` 写法不对，子图编号会从 (a)(b) 变成别的。',
      '正文只写「如下图」而不给 `\\ref`：图一旦换页，读者就找不到。',
    ],
    practice: {
      title: '对比实验室导出的就是标准三线表',
      body: [
        '白箱对比实验室的「导出」里，LaTeX 结果表就是按 booktabs 规则生成的，`\\toprule` / `\\midrule` / `\\bottomrule` 三条线齐全。直接把它贴进论文，不需要再手工调整。',
        '本次按行核对：把表 1 的七行按 A=9.5 RMSE 升序抄成三线表，表题与图题用同一句口径「第 49–60 月，单位：件」；抄完先对 2.815 与 2.811 两个值，它们在表第 1 行，也在图中同一方法的两条线上。',
      ],
    },
    aside: {
      cheat: [
        { term: '\\toprule', note: '顶线：1.5 磅，整张表最粗的一条' },
        { term: '\\midrule', note: '栏目线：0.5 磅，分开表头与数据' },
        { term: '\\bottomrule', note: '底线：1.5 磅，收住整张表' },
        { term: '\\caption{}', note: '图题在图下方，表题在表上方' },
        { term: '\\label{} + \\ref{}', note: '交叉引用；写「如图 3 所示」而不是「如下图」' },
        { term: 'width=0.8\\textwidth', note: '相对宽度，不写死像素' },
        { term: 'subfigure / subcaption', note: '并排子图，各有 (a)(b) 题注' },
      ],
      errors: [
        {
          message: '! Undefined control sequence \\toprule',
          cause: '没加载 booktabs',
          fix: '导言区加 \\usepackage{booktabs}',
        },
        {
          message: '表格撑出版心',
          cause: '列太宽',
          fix: '拆成两张表，或交给 longtable 跨页',
        },
        {
          message: '「如下图」找不到图',
          cause: '图随排版换页了',
          fix: '改用 \\ref{fig:xxx}',
        },
      ],
    },
    presets: [
      {
        label: '三线表骨架',
        mode: 'table',
        latex: String.raw`\begin{array}{lcc}
  \hline
  模型 & RMSE & MAE \\
  \hline
  OLS    & 2.31 & 1.87 \\
  Ridge  & 2.28 & 1.84 \\
  Holt   & 2.40 & 1.96 \\
  \hline
\end{array}`,
      },
      {
        label: '含单位的表头',
        mode: 'table',
        latex: String.raw`\begin{array}{lcc}
  \hline
  算法 & 迭代次数 & 最优值 \\
  \hline
  遗传算法 & 200 & 12.4 \\
  蚁群算法 & 300 & 15.1 \\
  \hline
\end{array}`,
      },
      {
        label: '插入一张图',
        mode: 'document',
        latex: String.raw`\documentclass[12pt]{article}
\usepackage{graphicx, subcaption}

\begin{document}
  \begin{figure}[htbp]
    \centering
    \includegraphics[width=0.8\textwidth]{fig/flow.pdf}
    \caption{遗传算法求解流程}
    \label{fig:flow}
  \end{figure}

  求解流程如图 \ref{fig:flow} 所示。
\end{document}`,
      },
    ],
  },
  {
    id: 'bibliography',
    index: '05',
    title: '参考文献与投稿模板',
    lede: '文献表怎么写、正文怎么对应、国标与美赛差在哪。交稿前，文献是最容易被扣分、也最容易补救的一环。',
    glyph: String.raw`\partial`,
    flow: '∂',
    marks: [String.raw`\partial`, String.raw`\nabla`, String.raw`\forall`],
    body: [
      '参考文献放在正文之后、附录之前，单独起页，标题就写「参考文献」，不编进正文章节号。数模论文一般 8–15 条，宁少勿凑。',
      '一条文献的骨架是固定的：作者. 题名[文献类型标识]. 出版地: 出版者, 出版年份: 起止页. 不同类型的字段略有差别，但这四段顺序不变。下面就是一份按 GB/T 7714—2015 排好的样张，可以直接对照着写。',
      '类型标识写在题名后的方括号里：M 专著、J 期刊、C 会议录、D 学位论文、R/OL 报告、S 标准、EB/OL 电子资源。评审扫一眼标识，就知道你引的是书还是论文。',
      '正文引用与文献表必须一一对应：按首次出现的顺序编号 [1][2]…，用 `\\cite{}` 让编译器生成，不要手写序号；也不要列一条正文里从未引用的文献。',
      '文献信息统一放进 `refs.bib`，文末用 `\\bibliographystyle{gb7714-2015}` 和 `\\bibliography{refs}` 两条命令生成文献表，顺序不能反，也不要手工抄一份文献表贴进去。',
      '国标和美赛模板不一样：美赛接近 APA，作者写「姓, 名首字母」，年份紧跟作者并加括号，刊名用斜体；投稿前按赛题通知里给的模板走，两套不要混用。校样台里另附一份美赛摘要页骨架，可以直接照着搭。',
      '本次实验要引的三类东西别混：数据是合成的，引生成器说明（数据 ID `sales-60`、生成器版本 `sales-a/1`、种子 20260303），并按 `[EB/OL]` 注明「教学用合成数据，不代表真实门店」；生成器公式 $y_t = 118 + 1.55t + A\\sin(2\\pi t/12) + 6(u_t - 0.5)$ 同样出自数据说明页；算法出处引原始文献（Holt 的指数平滑报告、OLS 的教材），别拿本站页面当算法出处。',
      '模板以赛事当期要求为准：`gb7714-2015` 只是国标示例，赛题通知里给的样式（美赛接近 APA）优先；换模板时只改 `\\bibliographystyle`，条目字段本身不要跟着重排。',
    ],
    pitfalls: [
      '只写作者和题名，漏掉出版地、出版者：这是最常见的扣分点。',
      '期刊条目缺卷(期)或起止页，读者无从查证。',
      '中文文献里混进英文的「et al.」，或英文条目写成「等」。',
      'URL 手动换行导致链接断开，点击打不开。',
      '文献表里列了条目，正文里却没有对应的 `\\cite`。',
    ],
    practice: {
      title: '一份建模论文的文献该配哪些',
      body: [
        '方法类引用算法的原始文献（遗传算法引 Holland，粒子群引 Kennedy & Eberhart）；数据类引数据集的官方来源；标准类引 GB/T 7714 这类国标；工具类引软件手册。四类各有一条打底，再加两三篇同题论文作对照，文献表就有分量了。',
        '本次文献表先写三条打底：生成器说明（`[EB/OL]`，带版本 `sales-a/1` 与访问日期）、算法出处（`[R]` 或 `[J]`）、国标本身（`[S]` GB/T 7714—2015）；正文里 `\\cite` 首次出现的顺序，要和表 1 脚注引到的顺序一致。',
      ],
    },
    aside: {
      cheat: [
        { term: '作者. 题名[类型]. 出版项.', note: '四段式骨架，顺序不变' },
        { term: '[M] [J] [C] [S] [R/OL] [EB/OL]', note: '类型标识：专著、期刊、会议、标准、报告、电子资源' },
        { term: '\\cite{key}', note: '正文引用，编号由编译器生成' },
        { term: '\\bibliographystyle{gb7714-2015}', note: '文献样式：国标用这个' },
        { term: '\\bibliography{refs}', note: '文末生成文献表，别手抄一份' },
        { term: '美赛（APA）', note: '姓, 名首字母 + (年份) + 刊名斜体' },
      ],
      errors: [
        {
          message: '正文引用显示 [?]',
          cause: '.bib 没更新，或编译次数不够',
          fix: '更新 refs.bib 后重新编译',
        },
        {
          message: '文献表里有空白条目',
          cause: '缺 author 或 year 字段',
          fix: '补齐 .bib 字段',
        },
        {
          message: 'URL 点了打不开',
          cause: '手动换行把链接断开了',
          fix: '保持 URL 完整，让它自己折行',
        },
      ],
    },
    presets: [
      {
        label: '文献与 bib 骨架',
        mode: 'document',
        latex: String.raw`\documentclass[12pt]{article}
\bibliographystyle{gb7714-2015}

\begin{document}
  \section{模型建立}
  遗传算法的收敛性见 \cite{srinivas1994adaptive}。

  \bibliography{refs}
\end{document}`,
      },
      {
        label: '国标 vs 美赛',
        mode: 'table',
        latex: String.raw`\begin{array}{lcc}
  \hline
  项目 & GB/T 7714 & 美赛(APA) \\
  \hline
  作者 & 姓前名后 & 姓, 名首字母 \\
  年份 & 在出版项中 & 作者后加括号 \\
  刊名 & 正体全称 & 斜体 \\
  页码 & 起止页 & 起止页 \\
  \hline
\end{array}`,
      },
      {
        label: '美赛摘要页骨架',
        mode: 'document',
        latex: String.raw`\documentclass[12pt]{article}
\usepackage[margin=1in]{geometry}
\usepackage{amsmath, booktabs, graphicx}

\begin{document}
  \title{基于多目标优化的无人机配送调度}
  \maketitle

  \begin{abstract}
    摘要页写清问题、方法、结果与结论，控制在一页以内。
  \end{abstract}

  \section{Introduction}
  \section{Assumptions}
  \section{Model}
  \section{Results}
  \section{Conclusion}
\end{document}`,
      },
    ],
  },
  {
    id: 'final-check',
    index: '06',
    title: '交稿前 · 检查清单与白箱的衔接',
    lede: '交稿前的最后一遍核对，以及白箱其他部分怎么接进你的论文。',
    glyph: String.raw`\prod`,
    flow: '∏',
    marks: [String.raw`\prod`, String.raw`\checkmark`, String.raw`\therefore`],
    body: [
      '排版问题在交稿前集中暴露：编号断层、图表错位、文献缺项。逐条核对比通读一遍更有效，因为很多错误肉眼扫过去会直接漏掉。',
      '白箱的算法图鉴里，每个算法的核心公式都可以直接抄进论文；对比实验室导出的 LaTeX 结果表、含 SHA-256 与种子的复现包，可以作为论文的附录素材。',
      '顺序建议：先跑通，再排公式，再排表，再排图，最后文献与检查。跳序返工的成本最高。',
      '本次交稿按「结论 → 表 → 月份」倒着核一遍：表 1 的 2.815 件要能追到第 52 月（实测 208、预测 209.5806、误差 −1.5806），图里第 52 月的点要落在同一纵轴域，文献 [1] 要是生成器说明而不是算法出处。对不上就回对应章节改，别只在文字上圆。',
      '限制一节的未填项要原样留着：合成数据、单种子、未做显著性、两情景真值不同——没重跑之前不删，也不改写成「显著优于」。',
    ],
    pitfalls: [
      '只通读不核对：眼睛会替排版错误「补全」，编号断层就是这么漏掉的。',
      '导出内容没检查：直接贴进论文的表，要确认列顺序与单位和正文描述一致。',
      '最后一刻改结构：动一个 `\\section`，目录、图表编号、文献顺序会一起变。',
    ],
    aside: {
      cheat: [
        { term: '编号连续', note: '图、表、公式、文献逐条核，不要只通读' },
        { term: '编译两次', note: '目录与交叉引用要第二次才对' },
        { term: '导出表', note: '列顺序与单位要和正文描述一致' },
        { term: '复现包', note: '随机种子与 SHA-256 一起附上' },
        { term: '改结构', note: '动一个 \\section，目录、编号、文献一起变' },
      ],
      errors: [
        {
          message: '引用还是 ??',
          cause: '只编译了一次',
          fix: '再编译一次再交',
        },
        {
          message: '附录的表和正文对不上',
          cause: '直接贴了导出表',
          fix: '核对列顺序与单位',
        },
        {
          message: '交稿前改结构',
          cause: '目录、编号、文献会一起乱',
          fix: '结构提前定，最后只改文字',
        },
      ],
    },
    presets: [
      {
        label: '收尾文档骨架',
        mode: 'document',
        latex: String.raw`\documentclass[12pt,a4paper]{article}
\usepackage{amsmath, booktabs}

\begin{document}
  \section{模型建立与求解}
  \subsection{算法设计}
  \subsection{结果对比}

  \section{结果分析}
  \section{参考文献}
  \section{附录}
\end{document}`,
      },
      {
        label: '核对表',
        mode: 'table',
        latex: String.raw`\begin{array}{lc}
  \hline
  检查项 & 状态 \\
  \hline
  编译通过 & 已完成 \\
  编号连续 & 已完成 \\
  文献同步 & 待核对 \\
  \hline
\end{array}`,
      },
    ],
  },
]

/** 交稿前检查清单：页面唯一一处「可勾选」交互 */
export const checklist: ChecklistItem[] = [
  {
    id: 'compile',
    label: '文档能一次编译通过',
    hint: '没有报错，也没有遗留的警告。',
  },
  {
    id: 'equation-numbers',
    label: '公式编号连续、引用有效',
    hint: '所有 `\\eqref` 都能指到正确的编号。',
  },
  {
    id: 'tables',
    label: '表格都是三线表',
    hint: '数字对齐，单位写在表头，没有网格线。',
  },
  {
    id: 'figures',
    label: '图的标题在图下方',
    hint: '子图编号连续，位置没有和表格搞反。',
  },
  {
    id: 'toc',
    label: '目录页码与实际一致',
    hint: '已经连续编译两次以上。',
  },
  {
    id: 'bibliography',
    label: '文献与 .bib 同步',
    hint: '格式符合赛题通知给的模板。',
  },
  {
    id: 'layout',
    label: '页边距与字号符合投稿要求',
    hint: '对照赛题的排版要求逐项确认。',
  },
  {
    id: 'appendix',
    label: '附录附了复现包',
    hint: '包含随机种子与结果校验值。',
  },
  {
    id: 'traceability',
    label: '每个结论都能追到月份、表与引用',
    hint: '2.815 件 → 表 1 → 第 52 月（208 / 209.5806）；限制一节的未填项还在。',
  },
]
