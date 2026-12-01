# 设计系统

风格：Trust & Authority（浅色、高对比、数据密集可扫读）+ 纸墨取向。
白底、极浅暖灰分区、1px 实线、无大圆角、无玻璃、无渐变、无阴影堆叠。

## 颜色令牌

定义在 `src/styles/main.css` 的 `@theme` 中，Tailwind v4 直接生成工具类。

| 令牌 | 值 | 用途 | 白底对比度 |
|---|---|---|---|
| `--color-paper` | `#FFFFFF` | 页面底色 | — |
| `--color-paper-2` | `#FAFAF9` | 区块 | — |
| `--color-paper-3` | `#F4F4F2` | 表头、代码 | — |
| `--color-line` | `#E5E3DE` | 分隔线 | 装饰性 |
| `--color-line-strong` | `#D4D1CA` | 输入框边框 | 装饰性 |
| `--color-ink` | `#1A1A18` | 正文 | ≈17:1 |
| `--color-ink-muted` | `#5A5F66` | 次要文字 | ≈6.4:1 |
| `--color-ink-subtle` | `#78756E` | 辅助说明 | ≈4.7:1 |
| `--color-brand` | `#1E40AF` | 主按钮、链接 | ≈8.6:1 |
| `--color-brand-hover` | `#1A388F` | 主按钮悬停 | >9:1 |
| `--color-brand-soft` | `#EEF2FD` | 选中态底色 | — |
| `--color-win` | `#15803D` | 明确胜出 | ≈5.0:1 |
| `--color-equiv` | `#B45309` | 实用等价 | ≈5.1:1 |
| `--color-equiv-soft` | `#FDF8EF` | 过期提示底色 | — |
| `--color-unknown` | `#4B5563` | 无法区分 | ≈7.6:1 |
| `--color-danger` | `#B91C1C` | 真错误 | ≈6.5:1 |
| `--color-danger-soft` | `#FDF2F2` | 错误提示底色 | — |

数据系列色（Okabe-Ito 色相，s5/s6 压暗以满足 3:1）：
`#0072B2` 实线 / `#D55E00` 长虚 / `#009E73` 点线 / `#CC79A7` 点划 / `#A15C00` 短虚 / `#1F7FB8` 双点划。

分类色（只用于点、线、色块与 Canvas，不用于正文）：
`--color-cat-opt` / `--color-cat-eval` / `--color-cat-pred` / `--color-cat-cluster` / `--color-cat-graph` / `--color-cat-sim` / `--color-cat-data`。

`tests/tokens.contrast.spec.ts` 会解析令牌并断言：文本 ≥4.5:1，数据线 ≥3:1。改配色导致不达标会直接测试失败。
`tests/tokens.hardcoded.spec.ts` 会扫描 `src` 下的 Vue/TS 文件，任何硬编码色值都会让测试失败。

## 字体

Crimson Pro / Atkinson Hyperlegible 这类方案没有中文字形，会让中文界面掉字体，因此改用系统栈：

```css
--font-sans: system-ui, -apple-system, "Segoe UI", "PingFang SC",
             "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif;
--font-serif: "Source Han Serif SC", "Noto Serif SC", "Songti SC", SimSun, serif;
--font-mono: ui-monospace, "Cascadia Code", "JetBrains Mono", Consolas, monospace;
```

正文 16px / 行高 1.65。数字一律 `tabular-nums`（`.num` 类）。中文标题不用衬线，衬线只用于导出文档。

## 布局

- 学习站（首页 / 算法图鉴 / 详情 / 学习路径）：内容最大 1440px；详情页动画占满内容宽度，右侧仅留伪代码与参数面板
- 对比实验室 `/lab/*`：≥1024 左轨固定 240px（五步 + 当前数据摘要；宽度不随内容撑开，按内容高度 sticky）
- 实验室 768–1023：左轨折叠为顶部横向步骤条
- <768：单列；表格放进 `overflow-x-auto` 容器，页面本身不横向滚动
- 每屏只有一个主按钮

## 可视化

- 每个算法一个 Canvas 场景，共享播放 / 暂停 / 单步 / 重置 / 0.5–4× 倍速
- 参数变化会重置场景，避免「旧状态配新参数」的假动画
- 旁白用 `aria-live="polite"`；伪代码高亮与动画阶段同步
- Canvas 颜色运行时从设计令牌解析，不在脚本里写死色值
- 首页蚁群动画在 `prefers-reduced-motion` 下直接展示静态结果

## 公式

- 用 KaTeX 排版，字体自托管；单文件构建内联字体
- 核心式子放在 `paper-2` 卡片中：左侧 2px 分类色条，右上角 `LaTeX` 标记，公式居中
- 原理步骤里的公式写在 `$...$` 中，由 `MathText` 拆分为行内 KaTeX
- 多行公式优先用 `aligned` / `cases` 换行，避免手机端横向滚动；极端长公式才启用横滑并显示提示
- 25 条核心式子都有 KaTeX 解析测试，改坏 LaTeX 会直接失败

## 图表

- SVG 优先：文本可选中、可被读屏读取
- 每张图有说结论的标题、单位、图例与 `aria-describedby` 文字摘要
- 数据线同时用颜色 + 虚线样式 + 图例区分，不依赖单一通道
- 空数据 / 计算中 / 失败三态各自独立设计

## 动效

150–200ms，`cubic-bezier(.2,.8,.2,1)`；计算中显示「已完成折数 / 总折数」而非无限转圈；`prefers-reduced-motion` 下全部降为瞬时。

## 无障碍

- 键盘可走完整流程：导入 → 选列 → 跑 → 看结论 → 导出
- 跳过链接指向 `#main`；hash 路由下由脚本阻止默认跳转并聚焦主内容，避免被解析成 `/main`
- 表格有 `<caption>`、表头 `scope`，可排序时用 `aria-sort`
- 计算进度用 `aria-live="polite"`
- 焦点环 2px outline + 2px offset；视觉隐藏的单选框由外层标签显示焦点
