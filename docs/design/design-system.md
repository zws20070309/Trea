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

- 学习站（首页 / 算法图鉴 / 详情 / 学习路径）：内容最大 1440px，居中；详情页动画占满内容宽度，右侧仅留伪代码与参数面板
- 对比实验室 `/lab/*`：全宽布局；≥1024 左侧 240px 步骤栏贴视口左侧，右侧全高分隔线；内容区最大 1440px、左对齐；顶栏与页脚在实验室全宽，学习站保持居中
- 实验室 ≥1024：步骤栏 sticky 在顶栏下方 69px，不遮住步骤；内容宽度在数据/目标/模型/结论/导出五页完全一致
- 实验室 768–1023：步骤条横向；<768：步骤条五等分单行网格，5 步同排且不横向滚动
- <768：单列；数据画像、数据预览、分歧图放进自身 `overflow-x-auto` 容器并给出「可左右滑动」提示，页面本身不横向滚动
- 每屏只有一个主按钮

## 可视化

- 每个算法一个 Canvas 场景，共享播放 / 暂停 / 单步 / 重置 / 0.5–4× 倍速
- 参数变化会重置场景，避免「旧状态配新参数」的假动画
- 旁白用 `aria-live="polite"`；伪代码高亮与动画阶段同步
- Canvas 颜色运行时从设计令牌解析，不在脚本里写死色值
- 首页蚁群动画在 `prefers-reduced-motion` 下直接展示静态结果
- **画布只会在 CSS 尺寸变化时重设 backing store**；Vue 更新/函数 ref 重复调用不能清空画布，否则播放时会闪烁
- 画布尺寸变化与 DPR 变化由 `ResizeObserver` 统一处理，场景本身不手动改 `canvas.width/height`
- 窄屏（画布宽度 <560）由场景自行重排：矩阵列宽收缩、条形图动态计算轨道宽度、层次聚类改为上下堆叠；不把图形画到画布外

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

## 主题

- 浅色为默认；`<html class="dark">` 只覆盖同名颜色令牌，布局、字号、间距完全复用
- 首帧前由 `index.html` 内联脚本决定「已保存偏好 > 系统偏好」，避免先亮后暗的闪屏
- 暗色正文与次级文字在暗底 ≥4.5:1，数据系列色 ≥3:1；`tests/tokens.contrast.spec.ts` 同时校验浅色与暗色两套令牌
- 画布不直接读 CSS 变量，而是通过 `readPalette()` 的 getter 读取令牌快照；主题切换时失效快照并同步重绘，保证 View Transition 的快照里画布已经是新主题
- 缓存了颜色的离屏图（如 SA / PSO 地形热力）在 `whitebox:theme` 时置空并同步重画，避免亮色模式沿用暗色底
- SA 地形在热力位图上叠加 marching-squares 等值线（按 DPR 缓存），轨迹用纸色描底 + 墨色主线，浅色与深色下都能读出路径
- PSO 地形对归一化能量做 Gamma 拉伸后混色，再用 14 级等值线（低位更密）勾出峰谷；提供 Rastrigin / Ackley / Sphere / Rosenbrock / Himmelblau / Griewank 六个地形，切换时重建缓存并重置粒子
- 首页 ACO 画布首帧先绘点阵底与最近邻路径，450ms 后进入第 1 代（不再等 1.5s）；外圈选择框已移除，只保留 `LIVE CANVAS` 与 `13 CITIES · 14 ANTS` 两条无边框标注
- 开关视觉 56×24（命中区扩大到 60×28，并用 `::before` 补到 44px 高）：蓝天/太阳/云与夜空/月亮/星星随主题切换；视觉参考 [Xiumuzaidiao/Day-night-toggle-button](https://github.com/Xiumuzaidiao/Day-night-toggle-button)（ISC），按本站尺寸重绘
- 焦点环只加在胶囊上（`outline: none` + 1px 纸色 + 2px 65% 品牌色），鼠标点击不显示，键盘 Tab 才出现
- 切换动画：View Transitions 以开关中心为圆心，640ms `circle()` 扩散；不支持或减少动态偏好时瞬时切换

## 动效

150–200ms，`cubic-bezier(.2,.8,.2,1)`；计算中显示「已完成折数 / 总折数」而非无限转圈；`prefers-reduced-motion` 下全部降为瞬时。

- 路由切换：内容 180ms 淡入 + 4px 上移（`page-enter`）
- 首页首屏：英文衬线眉题 + 两行标题遮罩上移（960ms）、强调词手绘下划线、科学拼贴按 100ms 递增进场（选择框 → 卡片 → 连线）
- 首页标题：字距 0.04–0.05em；每 3 秒随机挑一个非标点字符跳动或转圈（860ms），减少动态偏好下不启动
- 首页统计：进入页面后 220ms 起，用 1100ms ease-out 从 0 累升到 25 / 7
- 首页拼贴：全窗口 `pointermove` 驱动分层视差（不要求指针靠近拼贴）；滚动时卡片向外抬升，连线按卡片实际位置实时重绘；四张标本卡在任意宽度都保留，手机端缩到约 30% 宽并围绕画布四角
- 首页卡片 3D 翘起：`v-tilt` 以卡片几何中心为原点，指针在左上角时 `rotateX` 为负、`rotateY` 为正，即左上角朝观察者翘起、右下角压向屏幕；最大 2.5–5deg，触摸与减少动态偏好下禁用
- 卡片边缘高光：`v-tilt` 在卡片内注入一个 SVG 描边层 `.tilt-glow`，把矩形周长映射为 360 个单位，用 `stroke-dasharray` 只画约 110px 的一小段弧，再按指针最近边计算 `stroke-dashoffset`；只亮指针附近的一段边缘，不再出现整圈亮边或整条顶部长亮线。颜色取卡片对应的分类色，并通过 `updated` 钩子在分类切换时即时同步；指针离开即淡出
- 首页「先看这六个」：左侧 7fr 预览（所选算法的 743×298 Canvas 简易动画 + 名称/tagline/完整动画入口），右侧 5fr 六个可点条目（编号/分类/中英文名/tagline）；点击切换时画布与文案分别淡入淡出；六个动画分别为 ACO 2-opt 巡游与信息素、SA 热力地形 + 降温轨迹、PSO 六地形粒子收拢、K-means 软簇质心移动、Dijkstra 曲线图 + 波前、TOPSIS 三准则平行坐标 + 排名条
- 首页任务分类：`TaskExplorer` 用 `role=tablist`；悬停临时预览、点击固定、键盘方向键/Home/End 提交；离开一级条目时以真实离开点为顶点，连接二级预览靠近入口一侧的上下边缘（桌面取左边缘、手机堆叠取上边缘）形成安全三角区；斜向穿越时锁定原条目，兄弟条目的悬停不会切走预览；指针真正停在兄弟条目上（移动小于 4px）320ms 才切换；明显离开三角区 280ms 后回到已选任务，离开整个区块 140ms 后强制收起；三角区外扩 8px 容差
- 首页学习路径：`PathBoard` 用四列无卡片路线板：大号衬线编号 01–04、贯穿四站的细轨道与节点、激活列顶部 2px 品牌色短线；左侧标题与右侧「04 路线 / 22 节点」统计形成编辑式页眉；每条路线右下角有一枚对应内容的线稿图（拟合散点 / 等高线 / 排名条 / 网络），激活或悬停时由淡蓝转为品牌色；悬停/聚焦跟随当前路线，每 3.8s 自动推进 1→4，轨道填充、编号颜色与列底色同步过渡；≤899px 切为单列纵向路线，保留左侧节点与竖向轨道；减少动态偏好下静态展示
- 首页首屏外区块：620ms 淡入上移（`v-reveal`）；首屏内元素不重复揭示
- 卡片：hover 上移 2px、边框转品牌色、箭头右移 2px；触屏不依赖 hover
- 顶部导航：1px 品牌色下划线从左侧展开；实验室步骤栏当前项在桌面用 2px 左侧标记，手机用底部短横线
- 详情页目录：滚动时用 `aria-current="location"` 与左侧色条标出当前章节
- 按钮按下缩放 0.985，仅作为触觉反馈；所有动效在减少动态偏好下关闭

## 无障碍

- 键盘可走完整流程：导入 → 选列 → 跑 → 看结论 → 导出
- 跳过链接指向 `#main`；hash 路由下由脚本阻止默认跳转并聚焦主内容，避免被解析成 `/main`
- 表格有 `<caption>`、表头 `scope`，可排序时用 `aria-sort`
- 计算进度用 `aria-live="polite"`
- 焦点环 2px outline + 2px offset；视觉隐藏的单选框由外层标签显示焦点
