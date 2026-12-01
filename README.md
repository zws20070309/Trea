# 白箱 WhiteBox

> 同一份数据，三个模型给出三个答案。白箱不替你选「最准」的，它告诉你：在你的损失函数和验证协议下，哪个结论站得住，哪个只是噪声——并且能直接写进论文。

面向全国大学生数学建模竞赛的「模型裁判」。纯浏览器本地计算，没有后端，数据不出本机。

参赛赛道：TRAE AI 全国大学生创造力大赛 · 学习科研。

在线体验：https://37mxh1655a5c844nl1s.traesite.cn （无需登录；2026-12-01 已重新部署并实测全流程）

## 现在能做什么

一条五步链路已经可用：

1. **数据**：拖入 CSV（UTF-8 / GBK / BOM 自适应），或在导入框一键「直接导入内置数据」；查看缺失、重复、错列、全角数字与 |z|>3 离群点；完全重复行自动去重并报告行数；另有三份内置示例。
2. **目标**：按是否指定时间列自动切换「解释模式」或「预测模式」；选 RMSE / MAE；设定实用等价阈值 δ；随机种子可手填，便于复现。
3. **模型**：解释模式可选 OLS / Ridge / kNN / 回归树，预测模式可选 Naive / Mean / Drift / Holt / OLS 趋势，默认三个；模型卡标注抽样上限与定参规则。
4. **结论**：三态判定（明确胜出 / 实用等价 / 无法区分）+ 可信集合 + 排行榜（含 MASE / MAPE）+ 等权组合参考行 + 两两检验 + 规则化解释（诊断按高/中/低风险分级，顶部汇总）+ 可逐行查看的分歧地图 + 2×2 假设灵敏度（推荐变化时给出横幅）。
5. **导出**：Markdown / LaTeX 结果表、三档语气结论句、方法段落、可独立复算的复现包（manifest 含数据 SHA-256、种子与复现范围；`evaluate.py` 复算 RMSE / MAE / R²）。

## 本地运行

```bash
pnpm install
pnpm dev          # 开发服务器
pnpm test         # 单元测试（含 Python 交叉复算）
pnpm build        # 生产构建（含类型检查）
pnpm build:single # 单文件产物 dist-single/index.html，可断网双击打开
```

单文件构建使用 `base: './'`、hash 路由与内联 Worker，因此 `file://` 下也能正常跳转与计算；内置示例以 TS 字符串常量打包，不依赖 `fetch`。

## 统计口径

- 解释模式：重复 K 折（K=5；样本 ≤5000 时重复 10 次），超参在训练折内部选择，测试折不参与任何统计量。
- 预测模式：滚动原点、一步预测、扩展窗口，训练占 70%。
- 聚合：先算每折指标，再对折取均值（`mean_of_fold_metrics`），不做样本池化。
- 两两检验：回归用 Nadeau-Bengio 校正重采样 t 检验；时序用 Diebold-Mariano（Newey-West 方差）。均做 Holm-Bonferroni 校正。
- 判定：可信集合 `C = {best} ∪ {p_holm ≥ α}`；`card(C)=1` 且相对次优改善 ≥ δ 为明确胜出，否则为实用等价；`card(C)≥2` 为无法区分。
- 全部检验为确定性计算，不含随机数；随机性只来自折划分与子采样，种子显示在界面上。

## 不做什么

- 不做分类、聚类、深度学习
- 不做缺失值插补（工具只如实报告删除了多少行，不做静默抽样）
- 不做静默去重：完全重复行会去除并在画像中报告；非完全重复的重复测量仍视为独立样本
- 不做自动特征工程、不做因果推断
- 不生成论文全文，只生成可核对的结果表、结论句与方法段落
- 不复现模型代码，只复现指标
- 不做账号、云端存储与协作

## 必须声明的局限

1. **选择偏差**：最优模型由同一批折选出，优势存在轻微乐观偏差；界面同时报告「重复间最优一致性」。
2. **嵌套模型**：Naive 与 Drift 等嵌套比较下 DM 检验偏保守，结果标注「仅供参考」。
3. **独立同分布**：解释模式假设样本独立；分组或重复测量数据不适用随机 K 折。
4. **时序定参**：Holt 超参在初始窗口定参后固定，可能低估其自适应能力。
5. **kNN 抽样上限**：训练集超过 1000 时按等距抽样以控制计算量，模型卡片中标注。
6. **复现边界**：`evaluate.py` 只从 `predictions.csv` 重算导出折（repeat=0, fold=0）的 RMSE / MAE / R²，不重跑模型。
7. **重复与分组**：完全重复行会被去除；但分组、重复测量或面板数据仍不适用随机 K 折，本工具不提供分组折。

## 目录

```
src/core/        纯 TypeScript 算法内核（零 DOM、零 Vue 依赖，可单测）
src/views/       六个步骤页
src/components/  布局、数据、图表组件
src/stores/      Pinia 状态（数据、设置、运行）
src/workers/     内联 Web Worker
src/styles/      设计令牌（Tailwind v4 @theme）
tests/           75 条单元测试，含设计令牌、硬编码色值扫描、边界数据与 Python 交叉复算
docs/            比赛调研、方法说明、设计系统、参赛材料
```

## 文档

- [比赛事实核查](docs/research/competition.md)
- [同赛道竞品抽查](docs/research/competitors.md)
- [方法说明与出处](docs/research/methodology.md)
- [设计系统](docs/design/design-system.md)
- [参赛帖草稿](docs/submission/post-draft.md)｜[演示脚本](docs/submission/demo-script.md)｜[Session 台账](docs/submission/trae-sessions.md)
- [已知问题清单](docs/ops/known-issues.md)
- [Git 工作流](docs/ops/git-workflow.md)

## 依赖许可

Vue、Vite、Pinia、Tailwind CSS、Vitest、vite-plugin-singlefile 为 MIT；Lucide 图标为 ISC。均为宽松许可。
