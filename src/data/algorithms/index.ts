import { optimization } from './optimization'
import { evaluation } from './evaluation'
import { prediction } from './prediction'
import { clustering } from './clustering'
import { graph } from './graph'
import { simulation } from './simulation'
import { data as dataAlgorithms } from './data'
import type { AlgorithmMeta, CategoryId } from './types'

export { categories, categoryMap, categoryOf } from './taxonomy'
export type { AlgorithmMeta, CategoryId, Category, Difficulty } from './types'

export const algorithms: AlgorithmMeta[] = [
  ...optimization,
  ...evaluation,
  ...prediction,
  ...clustering,
  ...graph,
  ...simulation,
  ...dataAlgorithms,
]

export const algorithmMap: Record<string, AlgorithmMeta> = Object.fromEntries(
  algorithms.map((algorithm) => [algorithm.id, algorithm]),
)

export function algorithmsOf(category: CategoryId): AlgorithmMeta[] {
  return algorithms.filter((algorithm) => algorithm.category === category)
}

export function countOf(category: CategoryId): number {
  return algorithmsOf(category).length
}

export const featuredAlgorithms = algorithms.filter((algorithm) => algorithm.featured)

export function relatedAlgorithms(algorithm: AlgorithmMeta): AlgorithmMeta[] {
  return algorithm.related
    .map((id) => algorithmMap[id])
    .filter((item): item is AlgorithmMeta => Boolean(item))
}

export function adjacency(id: string): { prev: AlgorithmMeta | null; next: AlgorithmMeta | null } {
  const index = algorithms.findIndex((algorithm) => algorithm.id === id)
  return {
    prev: index > 0 ? algorithms[index - 1]! : null,
    next: index >= 0 && index < algorithms.length - 1 ? algorithms[index + 1]! : null,
  }
}

export function searchAlgorithms(query: string): AlgorithmMeta[] {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return algorithms
  return algorithms.filter((algorithm) => {
    const haystack = [
      algorithm.name,
      algorithm.en,
      algorithm.tagline,
      algorithm.summary,
      ...algorithm.tags,
      algorithm.category,
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(keyword)
  })
}

export interface LearningPath {
  id: string
  title: string
  audience: string
  description: string
  steps: { id: string; note: string }[]
}

export interface PathStopRef {
  path: LearningPath
  index: number
  prev: string | null
  next: string | null
}

/** 把 “路线 id + 算法 id” 还原成路线上的站次；query 里的 stop 只用来校验，位置以算法 id 为准 */
export function pathStop(pathId: string, algorithmId: string): PathStopRef | null {
  const path = learningPaths.find((item) => item.id === pathId)
  if (!path) return null
  const index = path.steps.findIndex((step) => step.id === algorithmId)
  if (index < 0) return null
  return {
    path,
    index,
    prev: path.steps[index - 1]?.id ?? null,
    next: path.steps[index + 1]?.id ?? null,
  }
}

export interface PathStopProgress {
  /** 看过：进入过详情页 */
  seen: boolean
  /** 完成操作：真的拖动过参数或走过动画 */
  action: boolean
  /** 能解释：能用自己的话说明这一步在做什么 */
  explained: boolean
}

export type PathProgress = Record<string, PathStopProgress>

const PATH_PROGRESS_KEY = 'whitebox:path-progress'

const EMPTY_STOP: PathStopProgress = { seen: false, action: false, explained: false }

function progressStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null
    return window.localStorage
  } catch {
    // 隐私模式/被策略禁用时 localStorage 会抛错：进度只是锦上添花，不能拖垮页面
    return null
  }
}

export function loadPathProgress(): PathProgress {
  const storage = progressStorage()
  if (!storage) return {}
  try {
    const raw = storage.getItem(PATH_PROGRESS_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const result: PathProgress = {}
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue
      const item = value as Record<string, unknown>
      result[id] = {
        seen: item.seen === true,
        action: item.action === true,
        explained: item.explained === true,
      }
    }
    return result
  } catch {
    return {}
  }
}

export function savePathProgress(progress: PathProgress): void {
  const storage = progressStorage()
  if (!storage) return
  try {
    storage.setItem(PATH_PROGRESS_KEY, JSON.stringify(progress))
  } catch {
    // 配额满时静默放弃，页面仍可继续使用
  }
}

export function stopProgress(progress: PathProgress, id: string): PathStopProgress {
  return progress[id] ?? EMPTY_STOP
}

export function markPathStop(id: string, patch: Partial<PathStopProgress>): PathProgress {
  const progress = loadPathProgress()
  const current = stopProgress(progress, id)
  progress[id] = {
    seen: patch.seen ?? current.seen,
    action: patch.action ?? current.action,
    explained: patch.explained ?? current.explained,
  }
  savePathProgress(progress)
  return progress
}

export function clearPathProgress(): void {
  const storage = progressStorage()
  if (!storage) return
  try {
    storage.removeItem(PATH_PROGRESS_KEY)
  } catch {
    // 同上：清除失败不阻断页面
  }
}

export const learningPaths: LearningPath[] = [
  {
    id: 'basics',
    title: '从数据到第一个模型',
    audience: '第一次做数学建模',
    description: '先学会把数据补齐、降维，再跑通回归与聚类，最后用评价方法把结果讲清楚。',
    steps: [
      { id: 'interpolation', note: '缺失值怎么补，为什么高次插值会抖' },
      { id: 'pca', note: '指标太多时先降维，避免量纲主导' },
      { id: 'ols', note: '最常用的回归基线，以及残差诊断' },
      { id: 'kmeans', note: '没有标签时如何发现分群' },
      { id: 'ahp', note: '把主观判断变成可检验的权重' },
    ],
  },
  {
    id: 'optimize',
    title: '优化与智能搜索',
    audience: '要做排程、路径、资源分配',
    description: '从线性规划、整数规划与动态规划，走到能处理组合爆炸的模拟退火、遗传、蚁群与粒子群。',
    steps: [
      { id: 'lp', note: '先把线性约束的几何看明白' },
      { id: 'ip', note: '变量必须整数时，别对小数解直接取整' },
      { id: 'dp', note: '有最优子结构时，用表格换时间' },
      { id: 'sa', note: '允许暂时走坏路，跳出局部最优' },
      { id: 'ga', note: '用种群与交叉变异搜索组合空间' },
      { id: 'aco', note: '信息素如何把好路径显形' },
      { id: 'pso', note: '连续空间里的群体飞行' },
    ],
  },
  {
    id: 'evaluate-predict',
    title: '评价、预测与解释',
    audience: '要做方案评选或趋势外推',
    description: '主观赋权与客观赋权各学一手，再用 TOPSIS 排序；预测侧覆盖灰色、指数平滑、ARIMA、马尔可夫与神经网络。',
    steps: [
      { id: 'ahp', note: '判断矩阵与一致性比率' },
      { id: 'entropy', note: '让数据自己说话' },
      { id: 'topsis', note: '离理想解越近越好' },
      { id: 'gm11', note: '小样本的指数趋势' },
      { id: 'holt', note: '水平与趋势的滚动更新' },
      { id: 'arima', note: '差分去掉趋势，再用 ACF 定阶' },
      { id: 'markov', note: '状态之间按概率转移' },
      { id: 'bp', note: '非线性拟合与反向传播' },
    ],
  },
  {
    id: 'network-sim',
    title: '网络、随机与仿真',
    audience: '题目涉及路径、传播或不确定性',
    description: '图论负责找路与连网，蒙特卡洛负责不确定性，排队论负责服务能力，SIR 与微分方程负责传播和平衡。',
    steps: [
      { id: 'dijkstra', note: '非负边权下的最短路' },
      { id: 'mst', note: '用最小的代价把所有点连起来' },
      { id: 'maxflow', note: '网络最多能承载多少流量' },
      { id: 'montecarlo', note: '用随机样本估计积分与风险' },
      { id: 'queueing', note: '到达与服务都随机时，队列有多长' },
      { id: 'sir', note: '传播曲线的峰值从哪里来' },
    ],
  },
]
