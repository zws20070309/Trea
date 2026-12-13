import { mulberry32 } from '@/core/math/prng'

/** 算法对比的四个大类：同一份数据，换算法看差异 */
export type BenchmarkCategoryId = 'optimization' | 'evaluation' | 'clustering' | 'forecast'

export interface BenchmarkAlgorithm {
  id: string
  name: string
  note: string
  params: string
}

export interface TspPayload {
  kind: 'tsp'
  cities: { x: number; y: number }[]
}

export interface McdmPayload {
  kind: 'mcdm'
  criteria: string[]
  /** 1 = 越大越好，-1 = 越小越好 */
  directions: number[]
  ahp: number[][]
  alternatives: string[]
  matrix: number[][]
}

export interface ClusterPayload {
  kind: 'cluster'
  points: { x: number; y: number }[]
  /** 生成时的真实分组，-1 表示人为噪声点 */
  truth: number[]
}

export interface SeriesPayload {
  kind: 'series'
  values: number[]
  /** 留出最后多少期作为评测集 */
  horizon: number
  unit: string
}

export type BenchmarkPayload = TspPayload | McdmPayload | ClusterPayload | SeriesPayload

export interface BenchmarkDataset {
  id: string
  category: BenchmarkCategoryId
  name: string
  subtitle: string
  size: string
  source: string
  description: string
  goal: string
  algorithms: BenchmarkAlgorithm[]
  payload: BenchmarkPayload
}

export const benchmarkCategories: {
  id: BenchmarkCategoryId
  label: string
  hint: string
}[] = [
  { id: 'optimization', label: '优化', hint: '同一张地图，不同搜索策略' },
  { id: 'evaluation', label: '评价', hint: '同一份决策矩阵，不同赋权与排序' },
  { id: 'clustering', label: '聚类', hint: '同一片点云，不同分组方式' },
  { id: 'forecast', label: '预测', hint: '同一条序列，不同外推模型' },
]

/* ---------------------------------- 优化 ---------------------------------- */

/** 14 个配送点，坐标固定；灵感来自 TSPLIB 的 burma14 规模，方便在浏览器里秒级跑完 */
const TSP_CITIES = [
  { x: 0.12, y: 0.2 },
  { x: 0.24, y: 0.11 },
  { x: 0.3, y: 0.29 },
  { x: 0.17, y: 0.44 },
  { x: 0.34, y: 0.54 },
  { x: 0.48, y: 0.37 },
  { x: 0.59, y: 0.17 },
  { x: 0.71, y: 0.25 },
  { x: 0.63, y: 0.49 },
  { x: 0.79, y: 0.45 },
  { x: 0.85, y: 0.66 },
  { x: 0.66, y: 0.82 },
  { x: 0.45, y: 0.76 },
  { x: 0.23, y: 0.72 },
]

/* ---------------------------------- 评价 ---------------------------------- */

const SUPPLIER_MATRIX = [
  [120, 93.0, 90.0, 6, 55],
  [210, 99.5, 99.0, 30, 92],
  [165, 97.0, 96.0, 12, 78],
  [185, 98.0, 94.0, 24, 88],
  [150, 95.0, 92.0, 9, 65],
  [175, 96.0, 98.0, 15, 70],
]

/** AHP 判断矩阵：代表一家把环保合规放在首位的采购方（CR < 0.1） */
const AHP_MATRIX = [
  [1, 2, 3, 4, 1 / 5],
  [1 / 2, 1, 2, 3, 1 / 6],
  [1 / 3, 1 / 2, 1, 2, 1 / 7],
  [1 / 4, 1 / 3, 1 / 2, 1, 1 / 8],
  [5, 6, 7, 8, 1],
]

/* ---------------------------------- 聚类 ---------------------------------- */

/**
 * UCI Iris（Fisher, 1936），取自 GitHub 上的 seaborn-data 镜像（raw CSV）。
 * 只保留花瓣长、花瓣宽两维，并映射到 0–1 平面；species 仅用于预览着色，不参与聚类指标。
 */
const IRIS_CSV = `5.1,3.5,1.4,0.2,setosa
4.9,3.0,1.4,0.2,setosa
4.7,3.2,1.3,0.2,setosa
4.6,3.1,1.5,0.2,setosa
5.0,3.6,1.4,0.2,setosa
5.4,3.9,1.7,0.4,setosa
4.6,3.4,1.4,0.3,setosa
5.0,3.4,1.5,0.2,setosa
4.4,2.9,1.4,0.2,setosa
4.9,3.1,1.5,0.1,setosa
5.4,3.7,1.5,0.2,setosa
4.8,3.4,1.6,0.2,setosa
4.8,3.0,1.4,0.1,setosa
4.3,3.0,1.1,0.1,setosa
5.8,4.0,1.2,0.2,setosa
5.7,4.4,1.5,0.4,setosa
5.4,3.9,1.3,0.4,setosa
5.1,3.5,1.4,0.3,setosa
5.7,3.8,1.7,0.3,setosa
5.1,3.8,1.5,0.3,setosa
5.4,3.4,1.7,0.2,setosa
5.1,3.7,1.5,0.4,setosa
4.6,3.6,1.0,0.2,setosa
5.1,3.3,1.7,0.5,setosa
4.8,3.4,1.9,0.2,setosa
5.0,3.0,1.6,0.2,setosa
5.0,3.4,1.6,0.4,setosa
5.2,3.5,1.5,0.2,setosa
5.2,3.4,1.4,0.2,setosa
4.7,3.2,1.6,0.2,setosa
4.8,3.1,1.6,0.2,setosa
5.4,3.4,1.5,0.4,setosa
5.2,4.1,1.5,0.1,setosa
5.5,4.2,1.4,0.2,setosa
4.9,3.1,1.5,0.2,setosa
5.0,3.2,1.2,0.2,setosa
5.5,3.5,1.3,0.2,setosa
4.9,3.6,1.4,0.1,setosa
4.4,3.0,1.3,0.2,setosa
5.1,3.4,1.5,0.2,setosa
5.0,3.5,1.3,0.3,setosa
4.5,2.3,1.3,0.3,setosa
4.4,3.2,1.3,0.2,setosa
5.0,3.5,1.6,0.6,setosa
5.1,3.8,1.9,0.4,setosa
4.8,3.0,1.4,0.3,setosa
5.1,3.8,1.6,0.2,setosa
4.6,3.2,1.4,0.2,setosa
5.3,3.7,1.5,0.2,setosa
5.0,3.3,1.4,0.2,setosa
7.0,3.2,4.7,1.4,versicolor
6.4,3.2,4.5,1.5,versicolor
6.9,3.1,4.9,1.5,versicolor
5.5,2.3,4.0,1.3,versicolor
6.5,2.8,4.6,1.5,versicolor
5.7,2.8,4.5,1.3,versicolor
6.3,3.3,4.7,1.6,versicolor
4.9,2.4,3.3,1.0,versicolor
6.6,2.9,4.6,1.3,versicolor
5.2,2.7,3.9,1.4,versicolor
5.0,2.0,3.5,1.0,versicolor
5.9,3.0,4.2,1.5,versicolor
6.0,2.2,4.0,1.0,versicolor
6.1,2.9,4.7,1.4,versicolor
5.6,2.9,3.6,1.3,versicolor
6.7,3.1,4.4,1.4,versicolor
5.6,3.0,4.5,1.5,versicolor
5.8,2.7,4.1,1.0,versicolor
6.2,2.2,4.5,1.5,versicolor
5.6,2.5,3.9,1.1,versicolor
5.9,3.2,4.8,1.8,versicolor
6.1,2.8,4.0,1.3,versicolor
6.3,2.5,4.9,1.5,versicolor
6.1,2.8,4.7,1.2,versicolor
6.4,2.9,4.3,1.3,versicolor
6.6,3.0,4.4,1.4,versicolor
6.8,2.8,4.8,1.4,versicolor
6.7,3.0,5.0,1.7,versicolor
6.0,2.9,4.5,1.5,versicolor
5.7,2.6,3.5,1.0,versicolor
5.5,2.4,3.8,1.1,versicolor
5.5,2.4,3.7,1.0,versicolor
5.8,2.7,3.9,1.2,versicolor
6.0,2.7,5.1,1.6,versicolor
5.4,3.0,4.5,1.5,versicolor
6.0,3.4,4.5,1.6,versicolor
6.7,3.1,4.7,1.5,versicolor
6.3,2.3,4.4,1.3,versicolor
5.6,3.0,4.1,1.3,versicolor
5.5,2.5,4.0,1.3,versicolor
5.5,2.6,4.4,1.2,versicolor
6.1,3.0,4.6,1.4,versicolor
5.8,2.6,4.0,1.2,versicolor
5.0,2.3,3.3,1.0,versicolor
5.6,2.7,4.2,1.3,versicolor
5.7,3.0,4.2,1.2,versicolor
5.7,2.9,4.2,1.3,versicolor
6.2,2.9,4.3,1.3,versicolor
5.1,2.5,3.0,1.1,versicolor
5.7,2.8,4.1,1.3,versicolor
6.3,3.3,6.0,2.5,virginica
5.8,2.7,5.1,1.9,virginica
7.1,3.0,5.9,2.1,virginica
6.3,2.9,5.6,1.8,virginica
6.5,3.0,5.8,2.2,virginica
7.6,3.0,6.6,2.1,virginica
4.9,2.5,4.5,1.7,virginica
7.3,2.9,6.3,1.8,virginica
6.7,2.5,5.8,1.8,virginica
7.2,3.6,6.1,2.5,virginica
6.5,3.2,5.1,2.0,virginica
6.4,2.7,5.3,1.9,virginica
6.8,3.0,5.5,2.1,virginica
5.7,2.5,5.0,2.0,virginica
5.8,2.8,5.1,2.4,virginica
6.4,3.2,5.3,2.3,virginica
6.5,3.0,5.5,1.8,virginica
7.7,3.8,6.7,2.2,virginica
7.7,2.6,6.9,2.3,virginica
6.0,2.2,5.0,1.5,virginica
6.9,3.2,5.7,2.3,virginica
5.6,2.8,4.9,2.0,virginica
7.7,2.8,6.7,2.0,virginica
6.3,2.7,4.9,1.8,virginica
6.7,3.3,5.7,2.1,virginica
7.2,3.2,6.0,1.8,virginica
6.2,2.8,4.8,1.8,virginica
6.1,3.0,4.9,1.8,virginica
6.4,2.8,5.6,2.1,virginica
7.2,3.0,5.8,1.6,virginica
7.4,2.8,6.1,1.9,virginica
7.9,3.8,6.4,2.0,virginica
6.4,2.8,5.6,2.2,virginica
6.3,2.8,5.1,1.5,virginica
6.1,2.6,5.6,1.4,virginica
7.7,3.0,6.1,2.3,virginica
6.3,3.4,5.6,2.4,virginica
6.4,3.1,5.5,1.8,virginica
6.0,3.0,4.8,1.8,virginica
6.9,3.1,5.4,2.1,virginica
6.7,3.1,5.6,2.4,virginica
6.9,3.1,5.1,2.3,virginica
5.8,2.7,5.1,1.9,virginica
6.8,3.2,5.9,2.3,virginica
6.7,3.3,5.7,2.5,virginica
6.7,3.0,5.2,2.3,virginica
6.3,2.5,5.0,1.9,virginica
6.5,3.0,5.2,2.0,virginica
6.2,3.4,5.4,2.3,virginica
5.9,3.0,5.1,1.8,virginica`

const IRIS_CLASSES: Record<string, number> = { setosa: 0, versicolor: 1, virginica: 2 }

function parseIris(): { points: { x: number; y: number }[]; truth: number[] } {
  const points: { x: number; y: number }[] = []
  const truth: number[] = []
  for (const line of IRIS_CSV.split('\n')) {
    const [, , petalLength, petalWidth, species] = line.trim().split(',')
    const x = Number(petalLength)
    const y = Number(petalWidth)
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    points.push({ x: x / 7, y: y / 2.6 })
    truth.push(IRIS_CLASSES[species ?? ''] ?? -1)
  }
  return { points, truth }
}

const IRIS = parseIris()

/* ------------------------------- 销量 A 生成器 ------------------------------- */

/** 生成器 ID 与版本：公式、噪声种子或取整规则变化时必须升版，旧记录按旧版本复现 */
export const SALES_GENERATOR = 'sales-a'
export const SALES_GENERATOR_VERSION = 'sales-a/1'
export const SALES_DATA_ID = 'sales-60'
export const SALES_DATA_SEED = 20260303
export const SALES_MONTHS = 60
export const SALES_DEFAULT_AMPLITUDE = 9.5
export const SALES_SERIES_FORMULA = 'y_t = round_0.1(118 + 1.55t + A·sin(2πt/12) + 6(u_t − 0.5))'

export interface SalesSeriesOptions {
  /** 季节振幅 A；关闭季节只把 A 改为 0，噪声向量与其余参数不变 */
  amplitude?: number
  /** 噪声种子；每月按顺序取一个 u */
  seed?: number
  /** 期数，默认 60 */
  length?: number
}

export interface SalesSeries {
  values: number[]
  /** 每月均匀随机数 u（未乘噪声幅度 6），用于核对“关闭季节沿用同一噪声” */
  noise: number[]
  amplitude: number
  seed: number
  generator: string
  generatorVersion: string
}

/** 逐月生成销量 A；同一 seed 下改用不同 A 时噪声向量逐项相同 */
export function generateSalesSeries(options: SalesSeriesOptions = {}): SalesSeries {
  const amplitude = options.amplitude ?? SALES_DEFAULT_AMPLITUDE
  const seed = options.seed ?? SALES_DATA_SEED
  const length = options.length ?? SALES_MONTHS
  if (!Number.isFinite(amplitude)) throw new RangeError('季节振幅 A 必须是有限数')
  if (!Number.isInteger(length) || length < 1) throw new RangeError('序列期数必须是正整数')

  const random = mulberry32(seed)
  const values: number[] = []
  const noise: number[] = []
  for (let t = 1; t <= length; t++) {
    const u = random()
    noise.push(u)
    const trend = 118 + 1.55 * t
    const season = amplitude * Math.sin((2 * Math.PI * t) / 12)
    const perturbation = (u - 0.5) * 6
    values.push(Number((trend + season + perturbation).toFixed(1)))
  }
  return {
    values,
    noise,
    amplitude,
    seed,
    generator: SALES_GENERATOR,
    generatorVersion: SALES_GENERATOR_VERSION,
  }
}

/* ---------------------------------- 预测 ---------------------------------- */

function buildMonthlySeries(): number[] {
  return generateSalesSeries().values
}

/* --------------------------------- 数据集 --------------------------------- */

export const benchmarkDatasets: BenchmarkDataset[] = [
  {
    id: 'tsp-14',
    category: 'optimization',
    name: '城市配送巡回（TSP-14）',
    subtitle: '14 个配送点，找一条总路程最短的闭环路线',
    size: '14 个点 · 91 条可能边',
    source: '内置合成实例（固定坐标）；规模参考 TSPLIB burma14，数据离线可复现',
    description:
      '同一张地图，最近邻 + 2-opt 给出一个确定性的下界参考，三种元启发式各自用不同的搜索策略找更短的回路。优化问题的差别不在“能不能算”，而在“同样的迭代预算下谁更接近最优”。',
    goal: '巡回长度越短越好；同时看收敛速度与稳定性',
    algorithms: [
      { id: 'aco', name: '蚁群算法', note: '信息素 + 启发式因子，正反馈逐步收敛', params: '24 只蚂蚁 · 90 代' },
      { id: 'ga', name: '遗传算法', note: '顺序交叉 + 交换变异，靠种群多样性探索', params: '60 个体 · 90 代' },
      { id: 'sa', name: '模拟退火', note: '随机段反转，按温度概率接受更差的解', params: '6000 步 · 几何降温' },
      { id: 'baseline', name: '最近邻 + 2-opt', note: '确定性构造 + 局部改进，作为基线', params: '40 轮局部搜索' },
    ],
    payload: { kind: 'tsp', cities: TSP_CITIES },
  },
  {
    id: 'supplier-mcdm',
    category: 'evaluation',
    name: '供应商综合评价（MCDM）',
    subtitle: '6 家供应商 × 5 项指标，看不同赋权与排序方法的分歧',
    size: '6 个方案 · 5 项指标',
    source: '内置教学案例（合成数据）；结构参考多准则决策公开数据集，指标方向与量纲已标注',
    description:
      '价格与售后响应是成本型指标，质量、交付、环保是效益型指标。熵权只看数据自身的离散度；AHP 的判断矩阵代表一家把环保合规放在首位的采购方，权重会明显偏向环保；等权是不带先验的对照；模糊综合评价先把指标映射成语言等级再聚合。四种做法未必给同一个第一名，这正是评价类方法必须并列对比的原因。',
    goal: '看首选方案是否一致、完整排序差多少',
    algorithms: [
      { id: 'entropy-topsis', name: '熵权 + TOPSIS', note: '权重完全由数据离散度决定', params: 'TOPSIS 距离排序' },
      { id: 'equal-topsis', name: '等权 TOPSIS', note: '不带先验的对照基线', params: '各指标 0.2' },
      { id: 'ahp-topsis', name: 'AHP + TOPSIS', note: '用成对比较矩阵注入决策偏好', params: '5×5 判断矩阵' },
      { id: 'fuzzy', name: '模糊综合评价', note: '把指标得分映射为语言等级再聚合', params: '5 级隶属度' },
    ],
    payload: {
      kind: 'mcdm',
      criteria: ['价格（万元/年）', '质量合格率（%）', '交付准时率（%）', '售后响应（小时）', '环保评分'],
      directions: [-1, 1, 1, -1, 1],
      ahp: AHP_MATRIX,
      alternatives: ['S1 华辰', 'S2 恒信', 'S3 远航', 'S4 中科', 'S5 瑞丰', 'S6 博远'],
      matrix: SUPPLIER_MATRIX,
    },
  },
  {
    id: 'iris-petal',
    category: 'clustering',
    name: '鸢尾花花瓣（Iris）',
    subtitle: '150 朵花，取花瓣长 × 花瓣宽两维',
    size: '150 条 · 2 维',
    source:
      'UCI Iris（Fisher, 1936），经 GitHub 的 seaborn-data raw CSV 获取；只保留花瓣长/花瓣宽并归一化到 0–1',
    description:
      'setosa 在花瓣尺度上和另外两类明显分开，versicolor 与 virginica 在边界处互相重叠。K-means 假设簇是凸的、且必须把所有点归类；DBSCAN 靠密度连通，允许把稀疏点标成噪声；层次聚类按平均连接逐步合并，不需要预设初始化。真实数据的重叠会让三者的簇数、噪声与轮廓系数明显不同。',
    goal: '轮廓系数越高越好；同时看簇数与噪声处理',
    algorithms: [
      { id: 'kmeans', name: 'K-means', note: 'k-means++ 初始化，迭代 60 轮', params: 'k = 3' },
      { id: 'dbscan', name: 'DBSCAN', note: '密度可达，噪声点不强行归类', params: 'eps = 0.07 · minPts = 4' },
      { id: 'hierarchical', name: '层次聚类', note: '平均连接自底向上合并', params: '平均连接 · 切 3 簇' },
    ],
    payload: { kind: 'cluster', points: IRIS.points, truth: IRIS.truth },
  },
  {
    id: 'sales-60',
    category: 'forecast',
    name: '月度销量（60 期）',
    subtitle: '趋势 + 季节 + 噪声，留出最后 12 期做评测',
    size: '60 期 · 留出 12 期',
    source: '内置合成序列（固定种子）；结构参考公开零售月度销量数据',
    description:
      '序列同时有线性趋势和 12 期季节波动。朴素法与均值法只捕捉水平，漂移法加斜率，Holt 同时平滑水平与趋势，OLS 趋势只拟合一条直线。用前 48 期拟合、后 12 期算 RMSE，才能看出模型是不是真的在“预测”。',
    goal: '留出期 RMSE 越低越好',
    algorithms: [
      { id: 'naive', name: 'Naive 末值', note: '下一期等于最后一期', params: '无参数' },
      { id: 'mean', name: 'Mean 均值', note: '下一期等于训练期均值', params: '无参数' },
      { id: 'drift', name: 'Drift 漂移', note: '沿首尾连线继续外推', params: '无参数' },
      { id: 'holt', name: 'Holt 趋势', note: '水平与趋势分别做指数平滑', params: 'α = 0.35 · β = 0.12' },
      { id: 'ols-trend', name: 'OLS 趋势', note: '最小二乘直线外推', params: '一次多项式' },
    ],
    payload: { kind: 'series', values: buildMonthlySeries(), horizon: 12, unit: '件' },
  },
]

export function datasetsFor(category: BenchmarkCategoryId): BenchmarkDataset[] {
  return benchmarkDatasets.filter((dataset) => dataset.category === category)
}

export function datasetById(id: string): BenchmarkDataset | undefined {
  return benchmarkDatasets.find((dataset) => dataset.id === id)
}
