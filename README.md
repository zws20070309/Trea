# 白箱 WhiteBox · 数学建模算法图鉴

> 25 个数学建模常用算法，每一个都能播放、单步、调参数。把公式里的每一步算给你看，再告诉你它什么时候会骗你。

纯浏览器本地计算，没有后端，数据不出本机。原来的「多模型对比实验室」保留为拓展，用来回答：同一份数据，几个模型到底该信哪个。

在线体验：https://37mxh1655a5c844nl1s.traesite.cn

## 网站结构

- **首页 `/`**：科学标本拼贴 + 实时蚁群画布（Canvas，不是视频），四张标本卡在任意宽度都围绕画布保留，带全窗口指针视差与滚动展开；「先看这六个」左侧是所选算法的简易动画、右侧六个条目点击切换，切换时画布与文案淡入淡出；「先按任务分类，再选算法」用任务浏览器，并实现悬停预览的安全三角区；首页卡片悬停时以中心为轴 3D 翘起，指针最近的一段边框出现对应分类色的短弧高光；标题每 3 秒随机让一个字符跳动/转圈，25 / 7 两个数字从 0 累升；右上角可切换日/夜模式，暗色以开关为圆心圆形扩散过渡。
- **算法图鉴 `/algorithms`**：25 个算法，支持按 7 类筛选、按中英文名 / 标签搜索。
- **算法详情 `/algorithms/:id`**：可播放动画 + 参数面板 + 实时旁白 + 伪代码高亮 + 原理步骤 + 适用/不适用 + 常见坑 + 复杂度 + 相关算法。
- **学习路径 `/paths`**：四条按任务组织的路线：从数据到模型、优化与智能搜索、评价预测、网络仿真；完整页用左右交替的节点和 S 形虚线主轴串成蜿蜒时间轴，手机端主轴在左、卡片缩进保持路径感；首页路径区改为四列无卡片路线板：大号衬线编号、贯穿 01–04 的细轨道、每条路线右下角对应线稿图、悬停/聚焦跟随与 3.8s 自动推进，≤899px 单列纵向，保持节点与轨道。
- **对比实验室 `/lab/data`**：原有五步判定链路（数据 → 目标 → 模型 → 结论 → 导出），作为算法图鉴的拓展。

## 算法目录（25）

| 分类 | 算法 |
|---|---|
| 优化与搜索 | 线性规划、模拟退火、遗传算法、蚁群算法、粒子群优化、动态规划（0-1 背包） |
| 评价与决策 | 层次分析法、熵权法、TOPSIS、模糊综合评价 |
| 预测与拟合 | 最小二乘回归、灰色预测 GM(1,1)、Holt 指数平滑、BP 神经网络 |
| 分类与聚类 | K-means、DBSCAN、层次聚类、K 近邻 |
| 图论与网络 | Dijkstra 最短路、最小生成树、最大流 |
| 仿真与随机 | 蒙特卡洛、SIR 传染病模型 |
| 数据处理 | 插值（Runge 现象）、主成分分析 |

每个算法都有独立的 Canvas 动画与可调参数。动画不是预录视频：状态由页面里的 TypeScript 算法实时计算，暂停、单步、重置、倍速都作用在真实算法状态上。

## 对比实验室（拓展）

1. **数据**：CSV（UTF-8 / GBK / BOM 自适应）或一键内置数据；缺失、重复、错列、全角数字与离群点画像。
2. **目标**：解释 / 预测两种模式，RMSE / MAE，实用等价阈值 δ，随机种子可复现。
3. **模型**：OLS / Ridge / kNN / 回归树，或 Naive / Mean / Drift / Holt / OLS 趋势。
4. **结论**：三态判定、可信集合、排行榜（MASE / MAPE）、组合参考行、两两检验、严重度诊断、逐行分歧地图、2×2 灵敏度。
5. **导出**：Markdown / LaTeX 结果表、三档结论句、方法段落、含 SHA-256 与种子的复现包。

统计口径见 [方法说明与出处](docs/research/methodology.md)：重复 K 折、滚动原点、先算折内指标再取均值、Nadeau-Bengio 与 Diebold-Mariano 检验、Holm-Bonferroni 校正。

## 本地运行

```bash
pnpm install
pnpm dev          # 开发服务器
pnpm test         # 106 条单元测试（算法正确性 + 公式解析 + 旧实验室 + 令牌扫描）
pnpm typecheck    # vue-tsc
pnpm build        # 生产构建
pnpm build:single # 单文件产物 dist-single/index.html，可断网双击打开
```

## 目录

```
src/data/algorithms/   算法目录：分类、原理、伪代码、复杂度、常见坑
src/algorithms/        纯 TypeScript 算法内核（ACO/SA/GA/PSO/K-means/Dijkstra…）
src/components/viz/    25 个 Canvas 动画 + 播放/单步/参数/旁白框架
src/components/home/   首屏科学拼贴、标本卡与 ACO 实时画布
src/components/layout/ 全站头部、页脚、步骤栏、日/夜开关
src/directives/        滚动揭示等轻量指令
src/views/             首页、算法库、详情、学习路径、实验室五步页
src/core/              旧实验室的统计与模型内核（零 DOM）
src/stores/            Pinia 状态（数据、设置、运行、主题）
src/components/math/   KaTeX 公式块与 $...$ 行内公式渲染
tests/                 106 条测试：算法、公式解析、统计、令牌、硬编码色值扫描
docs/                  调研、方法、设计系统、已知问题、参赛材料
```

## 设计约束

- 颜色只来自 `src/styles/main.css` 的设计令牌；`tests/tokens.hardcoded.spec.ts` 会扫描硬编码色值。
- 文本对比度 ≥4.5:1，数据线 ≥3:1；`tests/tokens.contrast.spec.ts` 同时断言浅色与暗色两套令牌。
- 暗色不是简单反色：只覆盖同名颜色令牌，画布、KaTeX、表格与图表同步；首帧前恢复已保存主题，避免闪屏。
- 公式用 KaTeX 排版：核心式子放在带分类色条的公式卡里，原理步骤用 `$...$` 行内公式；25 条 LaTeX 全部有解析测试。
- 公式字体自托管；单文件构建会把 KaTeX 字体一起内联，断网打开也不掉字体。
- 动画尊重 `prefers-reduced-motion`：首页动画在减少动态偏好下直接展示静态结果。
- 所有图表有文字说明与 `aria-live` 旁白；播放、单步、重置均可键盘操作。
- 桌面与手机同一套信息架构；375px 下无页面级横向滚动，宽表格在自身容器内滚动。

## 参考与调研

- VisuAlgo：数据结构与算法的动画组织方式与训练模式。
- Algorithm Visualizer：代码、跟踪器与可视化分离的架构。
- ACO Simulator（thiagodnf）：Ant System / Ant Colony System 的 TSP 动画交互。
- GILP（arXiv:2210.15655）：单纯形算法的几何可视化。
- SwarmViz（EPFL-DISAL）：PSO 实验与可视化工具。
- zhanwen/MathModel：国内数学建模竞赛资料与算法分类。
- 数学建模「三大模型 + 十大算法」常见分类：预测、优化、评价，以及蒙特卡洛、规划、图论、智能算法等。

## 依赖许可

Vue、Vite、Pinia、Tailwind CSS、Vitest、vite-plugin-singlefile、KaTeX 为 MIT；Lucide 图标为 ISC。日/夜开关的插画语言参考 [Xiumuzaidiao/Day-night-toggle-button](https://github.com/Xiumuzaidiao/Day-night-toggle-button)（ISC），按本站 96×40 尺寸重绘，未直接搬运其代码。均为宽松许可。
