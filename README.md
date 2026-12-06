# 白箱 WhiteBox · 数学建模算法图鉴

> 25 个数学建模常用算法，每一个都能播放、单步、调参数。公式、伪代码与动画同步推进，把每一步算给你看，再告诉你它什么时候会骗你。

纯浏览器本地计算，没有后端，数据不出本机。原来的「多模型对比实验室」保留为拓展，用来回答：同一份数据，几个模型到底该信哪个。

在线体验：https://37mxh1655a5c844nl1s.traesite.cn

## 网站结构

- **首页 `/`**：科学标本拼贴 + 实时蚁群画布（Canvas，不是视频），四张标本卡在任意宽度都围绕画布保留，带全窗口指针视差与滚动展开；「先看这六个」左侧是所选算法的简易动画、右侧六个条目点击切换；「先按任务分类，再选算法」用任务浏览器，并实现悬停预览的安全三角区；首页卡片悬停时以中心为轴 3D 翘起，指针最近的一段边框出现对应分类色的短弧高光；标题每 3 秒随机让一个字符跳动/转圈，25 / 7 两个数字从 0 累升；右上角可切换日/夜模式，暗色以开关为圆心圆形扩散过渡。
- **算法图鉴 `/algorithms`**：25 个算法，支持按 7 类筛选、按中英文名 / 标签搜索。
- **算法详情 `/algorithms/:id`**：可播放动画 + 参数面板 + 实时旁白 + 伪代码 + 原理步骤 + 适用/不适用 + 常见坑 + 复杂度 + 相关算法。伪代码中的数学记号用 KaTeX 行内排版，高亮行跟随真实算法阶段推进，不是装饰动画。
- **学习路径 `/paths`**：四条按任务组织的路线。完整页采用「顶部路线索引 + 路线卡」结构：顶部四枚路线按钮随滚动高亮当前路线，下方路线卡与算法图鉴同宽、从页面左缘开始；每张路线卡有自己的分类色、线稿符号与两列步骤。首页路径区仍是四列无卡片路线板，带 01–04 轨道与 3.8s 自动推进。
- **作品介绍 `/about`**：为什么做这件事、里面有什么、数据在哪里。起因部分核实了公开资料（Sakana AI The AI Scientist、2026 MCM/ICM 规模、Masullo 的《The Music of the Primes》草稿），并保留论文致谢原文截图与出处列表；创作过程用文件夹展开六张真实对话截图。
- **LaTeX 排版课 `/latex`**：单页长滚动，整页即一份印刷样张。首屏用 KaTeX 真实渲染的巨型公式做视觉主体，朱砂红（页面级令牌 `--color-proof`）承担出血标、中缝、批注与章节索引当前态。六章覆盖「先跑通」到「交稿前检查」，每章配一个可编辑的**校样台**：左边写 LaTeX、右边用 KaTeX 实时渲染，支持公式、三线表、文档三档；文档档按源码排出标题、编号章节、图题、交叉引用与文献表，插图和 BibTeX 用占位，不假装编译。每章空着的半边配速查卡与报错对照，课程末尾有四个动手实验，最后一章是可勾选的交稿前检查清单。
- **对比实验室 `/lab/data`**：原有五步判定链路（数据 → 目标 → 模型 → 结论 → 导出），作为算法图鉴的拓展。数据、列选择与已完成结果会自动保存到本机浏览器（IndexedDB），刷新可恢复；「换一份数据」会清除草稿。
- **算法对比 `/lab/compare`**：四类内置数据集（优化 TSP-14、评价 MCDM、聚类 UCI Iris、预测月度销量），自由勾选两个以上同族算法，在同一份输入上对比指标、排序与曲线；全部在浏览器内计算，固定种子可复现。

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

1. **数据**：CSV（UTF-8 / GBK / BOM 自适应）或一键内置数据；缺失、重复、错列、全角数字与离群点画像；多行引号字段参与分隔符探测，未闭合引号会给出物理行号。
2. **目标**：解释 / 预测两种模式，RMSE / MAE，实用等价阈值 δ，随机种子可复现。
3. **模型**：OLS / Ridge / kNN / 回归树，或 Naive / Mean / Drift / Holt / OLS 趋势。
4. **结论**：三态判定、可信集合、排行榜（MASE / MAPE）、组合参考行、两两检验、严重度诊断、逐行分歧地图、2×2 灵敏度。
5. **导出**：Markdown / LaTeX 结果表、三档结论句、方法段落、含 SHA-256 与种子的复现包。导出 Markdown 会转义数据集文件名，避免文件名注入图片、链接或标题。

统计口径：重复 K 折、滚动原点、先算折内指标再取均值、Nadeau-Bengio 与 Diebold-Mariano 检验、Holm-Bonferroni 校正。常量真值的 R² 返回「不适用」，熵权法全常数输入回退等权并标注，TOPSIS 无法区分时不再伪造排名。

### 算法对比（同族、同一份数据）

`/#/lab/compare` 解决「同一份数据，换算法差在哪」：内置四类数据集，勾选两个以上同族算法即可横向对照，全部在浏览器内完成。

| 大类 | 内置数据集 | 可对比算法 | 评测口径 |
| --- | --- | --- | --- |
| 优化 | 城市配送巡回 TSP-14（固定坐标，规模参考 TSPLIB burma14） | 蚁群 / 遗传 / 模拟退火 / 最近邻 + 2-opt | 巡回长度、相对基线改进、收敛曲线 |
| 评价 | 供应商 MCDM（6 方案 × 5 指标，含成本型方向） | 熵权 + TOPSIS / 等权 TOPSIS / AHP + TOPSIS / 模糊综合评价 | 首选方案、完整排序、与熵权版斯皮尔曼秩相关 |
| 聚类 | UCI Iris 花瓣长/宽两维（150 条，经 GitHub seaborn-data raw CSV 获取） | K-means / DBSCAN / 层次聚类 | 轮廓系数、簇数、噪声点、分组散点 |
| 预测 | 月度销量 60 期（前 48 期拟合，后 12 期评测） | Naive / Mean / Drift / Holt / OLS 趋势 | RMSE / MAE、留出期对比曲线 |

随机算法统一使用固定种子；数据、算法参数与结论口径都写在同一页上，换数据集不会悄悄换输入。

## 安全与隐私

- 没有登录、Cookie、业务 API、WebSocket 或第三方统计；CSV 与计算结果只在浏览器内处理。
- 实验室草稿写入本机 IndexedDB（`whitebox-lab`），不上传；点击「换一份数据」或清除站点数据即可删除。
- 页面内置 CSP（`default-src 'self'`、`object-src 'none'`、`base-uri 'none'` 等）、`Referrer-Policy` 与跨源 iframe 防护。
- 静态托管层仍需在边缘补齐 `Strict-Transport-Security`、`X-Frame-Options: DENY`、`Permissions-Policy`，并对带内容哈希的 `assets/*` 设置 `public, max-age=31536000, immutable`；当前 traesite 由平台统一配置，代码仓库无法覆盖响应头。
- 仓库不包含安全审计证据（`web-audit/`）、内部计划（`.trae/`）与参赛提交材料。

## 本地运行

```bash
pnpm install
pnpm dev          # 开发服务器
pnpm test         # 160 条单元测试（算法正确性 + 公式/伪代码 + 统计 + 导出 + 算法对比 + 令牌扫描）
pnpm typecheck    # vue-tsc
pnpm build        # 生产构建
pnpm build:single # 单文件产物 dist-single/index.html，可断网双击打开
```

## 目录

```
src/data/algorithms/   算法目录：分类、原理、伪代码、复杂度、常见坑
src/algorithms/        纯 TypeScript 算法内核（ACO/SA/GA/PSO/K-means/Dijkstra…）
src/components/viz/    25 个 Canvas 动画 + 播放/单步/参数/旁白/伪代码框架
src/components/home/   首屏科学拼贴、标本卡与 ACO 实时画布
src/components/paths/  首页四列路线板与完整页路线图鉴
src/core/              旧实验室的统计与模型内核（零 DOM）
src/core/persist/      实验室 IndexedDB 草稿
src/stores/            Pinia 状态（数据、设置、运行、主题）
src/components/math/   KaTeX 公式块与 $...$ 行内公式渲染
tests/                 单元测试：算法、公式、CSV、统计、导出、令牌、伪代码
```

## 设计约束

- 颜色只来自 `src/styles/main.css` 的设计令牌；`tests/tokens.hardcoded.spec.ts` 会扫描硬编码色值。
- 文本对比度 ≥4.5:1，数据线 ≥3:1；`tests/tokens.contrast.spec.ts` 同时断言浅色与暗色两套令牌。
- 暗色不是简单反色：只覆盖同名颜色令牌，画布、KaTeX、表格与图表同步；底色是暖炭纸（`#211e1a`）而不是纯黑，减少眩光，正文对比度 ≥7:1；首帧前恢复已保存主题，避免闪屏。
- 公式用 KaTeX 排版：核心式子放在带分类色条的公式卡里，原理步骤与伪代码支持 `$...$` 行内公式；25 条核心 LaTeX 全部有解析测试。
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
