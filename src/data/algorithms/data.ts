import type { AlgorithmMeta } from './types'

export const data: AlgorithmMeta[] = [
  {
    id: 'interpolation',
    name: '插值',
    en: 'Interpolation',
    category: 'data',
    tagline: '用已知点之间的曲线，补出未知点的值。',
    summary:
      '插值要求曲线严格穿过所有已知点。线性插值最稳，三次样条最平滑，高次多项式则可能出现剧烈振荡——这不是 bug，而是 Runge 现象。',
    difficulty: '入门',
    tags: ['缺失补齐', '样条', 'Runge 现象'],
    formula: String.raw`\begin{aligned}L(x)&=\sum_{i=0}^{n}y_i\,\ell_i(x),\\ \ell_i(x)&=\prod_{j\ne i}\frac{x-x_j}{x_i-x_j}\end{aligned}`,
    steps: [
      { title: '选方法', text: '线性、最近邻、三次样条或多项式，先看数据形态。' },
      { title: '构造基函数', text: '每种方法都有自己的基函数与边界条件。' },
      { title: '穿过已知点', text: '插值曲线在节点上的值必须等于观测值。' },
      { title: '查误差', text: '在节点之间取样，观察振荡与外推风险。' },
    ],
    pseudocode: [
      '输入节点 (x_i, y_i)',
      '选择插值方式',
      '构造插值函数 P(x)',
      '保证 P(x_i) = y_i',
      '在查询点计算 P(x)',
      '检查区间内误差与振荡',
    ],
    complexity: {
      time: 'O(n²) 构造 / O(n) 求值（Lagrange）',
      space: 'O(n)',
      note: '三次样条构造 O(n)，求值 O(log n)；高次多项式数值不稳定。',
    },
    useCases: [
      '已知点较密且只需估计区间内未知值：曲线严格穿过观测点，区间内误差可控，适合补缺失与查表。',
      '数据平滑且希望曲线连续可导：三次样条在节点处二阶连续，绘图与数值积分都更自然。',
      '需要保持已观测值不被改动：插值不过滤噪声，能精确保留原始数据，适合制作对照表。',
    ],
    avoid: [
      '需要预测区间之外的值：外推会迅速放大误差甚至发散，应改用回归或时间序列模型。',
      '节点很多却仍用高次多项式：Runge 现象会让区间边缘剧烈振荡，应改用分段低次或样条。',
      '观测本身含明显噪声：插值会把噪声一起穿过去，应改用平滑或回归拟合来估计趋势。',
    ],
    pitfalls: ['高次插值振荡', '节点未排序', '把插值当预测'],
    related: ['ols', 'pca'],
    featured: false,
  },
  {
    id: 'pca',
    name: '主成分分析',
    en: 'Principal Component Analysis',
    category: 'data',
    tagline: '找到数据变化最大的方向，把高维影子压到低维。',
    summary:
      '对中心化后的数据做协方差矩阵特征分解，取最大特征值对应的方向作为第一主成分；真实数据通常还要先标准化。它去相关、可压缩，但主成分本身不一定有业务含义。',
    difficulty: '进阶',
    tags: ['降维', '特征分解', '去相关'],
    formula: String.raw`\begin{aligned}&\max_{\mathbf{w}}\ \mathbf{w}^{\top}\boldsymbol{\Sigma}\mathbf{w}\quad\text{s.t.}\quad\lVert\mathbf{w}\rVert_2=1\\ &\boldsymbol{\Sigma}\mathbf{w}=\lambda\mathbf{w}\end{aligned}`,
    steps: [
      { title: '中心化 / 标准化', text: '示例两列同量纲，先减均值做中心化；真实数据通常再除以标准差，避免量纲主导方差。' },
      { title: '协方差', text: '计算特征之间的协方差矩阵。' },
      { title: '特征分解', text: '求特征值与特征向量，按特征值从大到小排序。' },
      { title: '投影', text: '取前 k 个特征向量，把样本投影到低维空间。' },
    ],
    pseudocode: [
      'X ← 中心化后的数据（示例两列同量纲）',
      'Σ ← cov(X)',
      '求 Σ 的特征值 λ 与特征向量 w',
      '按 λ 降序排列',
      '取前 k 个 w 组成 W',
      'Z ← XW',
      '返回 Z 与方差解释率',
    ],
    complexity: {
      time: 'O(min(n²d, nd²))',
      space: 'O(nd)',
      note: '常用 SVD 实现；d 为特征数，n 为样本数。',
    },
    useCases: [
      '特征维数高、样本量充足且变量间以线性相关为主：可把相关变量压缩成少数主成分，便于可视化。',
      '需要去相关或降低噪声：主成分彼此正交，丢弃小方差方向可以去掉一部分噪声与冗余。',
      '后续模型对共线敏感，如回归与近邻：先投影到低维空间可缓解共线并加速距离计算。',
    ],
    avoid: [
      '数据分布在强非线性流形上：主成分只找线性方向，会丢失流形结构，应改用 t-SNE 或自编码器。',
      '未标准化就解释方差贡献：量纲大的变量会主导方差，主成分含义被扭曲，应先做标准化。',
      '强行给主成分赋予业务名称：主成分只是线性组合，未必对应实际概念，很容易造成误读。',
    ],
    pitfalls: ['不标准化', '只看解释率不看载荷', '把主成分强行命名'],
    related: ['kmeans', 'ols'],
    featured: false,
  },
]
