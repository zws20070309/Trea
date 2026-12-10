import type { Category, CategoryId } from './types'

export const categories: Category[] = [
  {
    id: 'optimization',
    label: '优化与搜索',
    en: 'Optimization & Search',
    blurb: '在约束里找最好解：从线性规划到群体智能。',
    colorVar: '--color-cat-opt',
    glyph: 'opt',
  },
  {
    id: 'evaluation',
    label: '评价与决策',
    en: 'Evaluation & Decision',
    blurb: '把多个指标合成排序，或在对手策略下选稳妥方案。',
    colorVar: '--color-cat-eval',
    glyph: 'eval',
  },
  {
    id: 'prediction',
    label: '预测与拟合',
    en: 'Prediction & Fitting',
    blurb: '从历史数据外推趋势，并说清不确定性。',
    colorVar: '--color-cat-pred',
    glyph: 'pred',
  },
  {
    id: 'clustering',
    label: '分类与聚类',
    en: 'Clustering & Classification',
    blurb: '没有标签时找结构，有标签时划边界。',
    colorVar: '--color-cat-cluster',
    glyph: 'cluster',
  },
  {
    id: 'graph',
    label: '图论与网络',
    en: 'Graphs & Networks',
    blurb: '最短路、最小生成树、最大流：把关系变成可计算的网络。',
    colorVar: '--color-cat-graph',
    glyph: 'graph',
  },
  {
    id: 'simulation',
    label: '仿真与随机',
    en: 'Simulation & Randomness',
    blurb: '用随机数与微分方程复现现实：蒙特卡洛、排队、传播与平衡点。',
    colorVar: '--color-cat-sim',
    glyph: 'sim',
  },
  {
    id: 'data',
    label: '数据处理',
    en: 'Data Preparation',
    blurb: '插值、降维与统计分解：先把数据变成能建模的形状。',
    colorVar: '--color-cat-data',
    glyph: 'data',
  },
]

export const categoryMap: Record<CategoryId, Category> = Object.fromEntries(
  categories.map((category) => [category.id, category]),
) as Record<CategoryId, Category>

export function categoryOf(id: CategoryId): Category {
  return categoryMap[id]
}
