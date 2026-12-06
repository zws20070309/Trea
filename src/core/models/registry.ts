import type { ForecastPredictor, Predictor } from '@/core/types'
import { fitOls } from './ols'
import { fitRidge } from './ridge'
import { fitKnn } from './knn'
import { fitTree } from './tree'
import { fitNaive } from './naive'
import { fitMean } from './mean'
import { fitDrift } from './drift'
import { fitHoltBest } from './holt'
import { fitOlsTrend } from './olsTrend'

export interface RegressionCandidate {
  id: string
  label: string
  params: (featureCount: number) => number
  fit: (x: number[][], y: number[]) => Predictor
}

export interface ForecastCandidate {
  id: string
  label: string
  params: () => number
  fit: (y: number[]) => ForecastPredictor
}

export interface RegressionFamily {
  kind: 'regression'
  id: string
  label: string
  assumption: string
  /** 可选的能力边界说明，显示在模型卡片上 */
  note?: string
  candidates: RegressionCandidate[]
}

export interface ForecastFamily {
  kind: 'forecast'
  id: string
  label: string
  assumption: string
  note?: string
  candidates: ForecastCandidate[]
}

export type ModelFamily = RegressionFamily | ForecastFamily

const LAMBDAS = [0.001, 0.01, 0.1, 1, 10, 100, 1000]
const NEIGHBOURS = [1, 3, 5, 7, 9, 11, 13, 15]
const DEPTHS = [2, 3, 4, 5]

export const regressionFamilies: RegressionFamily[] = [
  {
    kind: 'regression',
    id: 'ols',
    label: '线性回归',
    assumption: '每个特征的影响可以相加，系数可解释',
    candidates: [{ id: 'ols', label: 'OLS', params: (p) => p + 1, fit: fitOls }],
  },
  {
    kind: 'regression',
    id: 'ridge',
    label: '岭回归',
    assumption: '在线性可加的基础上，通过收缩抑制共线性',
    candidates: LAMBDAS.map((lambda) => ({
      id: `ridge-${lambda}`,
      label: `Ridge λ=${lambda}`,
      params: (p) => p + 1,
      fit: (x: number[][], y: number[]) => fitRidge(x, y, lambda),
    })),
  },
  {
    kind: 'regression',
    id: 'knn',
    label: 'k 近邻',
    assumption: '相似的样本，答案也相似',
    note: '训练集超过 1000 时按等距抽样，以控制浏览器内计算量',
    candidates: NEIGHBOURS.map((k) => ({
      id: `knn-${k}`,
      label: `kNN k=${k}`,
      params: () => 1,
      fit: (x: number[][], y: number[]) => fitKnn(x, y, k),
    })),
  },
  {
    kind: 'regression',
    id: 'tree',
    label: '回归树',
    assumption: '答案可以按阈值分段，自动捕捉交互与非线性',
    candidates: DEPTHS.map((depth) => ({
      id: `tree-${depth}`,
      label: `CART 深度 ${depth}`,
      params: () => depth * 2,
      fit: (x: number[][], y: number[]) =>
        fitTree(x, y, depth, Math.max(5, Math.floor(x.length / 50))),
    })),
  },
]

export const forecastFamilies: ForecastFamily[] = [
  {
    kind: 'forecast',
    id: 'naive',
    label: 'Naive 末值',
    assumption: '下一期等于最后一期',
    candidates: [{ id: 'naive', label: 'Naive', params: () => 0, fit: fitNaive }],
  },
  {
    kind: 'forecast',
    id: 'mean',
    label: 'Mean 均值',
    assumption: '下一期等于历史均值',
    candidates: [{ id: 'mean', label: 'Mean', params: () => 1, fit: fitMean }],
  },
  {
    kind: 'forecast',
    id: 'drift',
    label: 'Drift 漂移',
    assumption: '序列沿首尾连线继续延伸',
    note: '与 Naive 嵌套，Diebold-Mariano 检验偏保守',
    candidates: [{ id: 'drift', label: 'Drift', params: () => 0, fit: fitDrift }],
  },
  {
    kind: 'forecast',
    id: 'holt',
    label: 'Holt 趋势',
    assumption: '水平与趋势各自平滑更新',
    note: 'α、β 在初始训练窗口定参后固定',
    candidates: [
      {
        id: 'holt',
        label: 'Holt',
        params: () => 2,
        fit: (y: number[]) => fitHoltBest(y).predictor,
      },
    ],
  },
  {
    kind: 'forecast',
    id: 'ols-trend',
    label: 'OLS 趋势',
    assumption: '序列沿一条最小二乘直线外推',
    candidates: [{ id: 'ols-trend', label: 'OLS 趋势', params: () => 2, fit: fitOlsTrend }],
  },
]

export function familiesFor(kind: 'regression' | 'forecast'): ModelFamily[] {
  return kind === 'regression' ? regressionFamilies : forecastFamilies
}
