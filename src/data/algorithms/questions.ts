import type { CategoryId } from './types'

/** 卡片与详情页共用的一句“值得问的问题”，用来替代泛泛的 tagline */
export interface AlgorithmQuestion {
  /** 用题目口吻写的提问，尽量带上具体对象与数字 */
  question: string
  /** 1–2 个真实能力标签：这个方法能替你做什么，而不是难度标签 */
  abilities: string[]
}

export const algorithmQuestions: Record<string, AlgorithmQuestion> = {
  lp: {
    question: '原料、工时和预算都有限时，产品组合怎么配才最赚？',
    abilities: ['约束下求最优', '可行域顶点'],
  },
  sa: {
    question: '改一步就变差，可又不敢停在第一个山头，怎么办？',
    abilities: ['跳出局部最优', '按温度接受劣解'],
  },
  ga: {
    question: '方案是排列而不是数字时，怎么让好方案自己繁殖？',
    abilities: ['种群搜索', '交叉与变异'],
  },
  aco: {
    question: '“路越走越熟”这件事，能不能直接变成算法？',
    abilities: ['信息素正反馈', '组合路径搜索'],
  },
  pso: {
    question: '只记得自己走过的最好位置，一群粒子也能找到谷底吗？',
    abilities: ['群体飞行', '连续参数寻优'],
  },
  dp: {
    question: '把大问题拆成一张表，怎么保证每格只算一次？',
    abilities: ['最优子结构', '表格递推'],
  },
  ip: {
    question: '排班必须是整数，直接对小数解四舍五入会错在哪？',
    abilities: ['分枝定界', '整数可行性'],
  },
  nlp: {
    question: '目标函数是弯的，梯度往哪走、步子迈多大？',
    abilities: ['梯度下降', '步长控制'],
  },
  variational: {
    question: '要选的不是一点而是一条曲线，最短时间怎么找？',
    abilities: ['泛函极值', '整条曲线最优'],
  },
  ahp: {
    question: '专家说“价格比距离重要”，这句话怎么变成 0.45 这样的权重？',
    abilities: ['主观赋权', '一致性检验'],
  },
  entropy: {
    question: '不想拍脑袋定权重，数据自己能不能说话？',
    abilities: ['客观赋权', '离散度定权'],
  },
  topsis: {
    question: '六家供应商各有强弱，怎么合成一个能解释的名次？',
    abilities: ['贴近度排序', '正负理想解'],
  },
  fuzzy: {
    question: '评价语只有“较好”“很好”，怎么算出一个总分？',
    abilities: ['隶属度聚合', '等级评价'],
  },
  game: {
    question: '对手也在算计我时，选哪个策略才不会吃大亏？',
    abilities: ['最坏情况最优', '鞍点判断'],
  },
  ols: {
    question: '散点看起来像一条线，怎么说明这条线不是随手画的？',
    abilities: ['残差最小', '趋势解释'],
  },
  gm11: {
    question: '只有四五年数据，也敢往外推未来吗？',
    abilities: ['小样本外推', '级比检验'],
  },
  holt: {
    question: '序列既有水平又有趋势，两个平滑旋钮各管什么？',
    abilities: ['水平趋势更新', '逐期滚动'],
  },
  bp: {
    question: '关系明显不是直线，网络怎么自己学会弯曲？',
    abilities: ['非线性拟合', '反向传播'],
  },
  markov: {
    question: '“下个月只和这个月有关”，这种假设什么时候能用？',
    abilities: ['状态转移', '平稳分布'],
  },
  difference: {
    question: '今年的数只由去年推出来，长期会稳定还是乱跳？',
    abilities: ['递推轨道', '周期与稳定'],
  },
  arima: {
    question: '趋势把相关性盖住了，差分之后还剩下什么？',
    abilities: ['差分平稳化', '自相关定阶'],
  },
  kmeans: {
    question: '没有标签，怎么把一堆点分成几团并说清中心？',
    abilities: ['质心迭代', '无监督分群'],
  },
  dbscan: {
    question: '形状不规则的簇，和该被剔除的噪声，能一起处理吗？',
    abilities: ['密度可达', '噪声识别'],
  },
  hierarchical: {
    question: '不知道该分几类时，能不能先把合并过程全画出来？',
    abilities: ['树状图', '不预设簇数'],
  },
  knn: {
    question: '新样本没有标签，看最近邻居投票靠谱吗？',
    abilities: ['近邻投票', '有监督分类'],
  },
  discriminant: {
    question: '已知两类，往哪个方向投影才能分得最开？',
    abilities: ['投影降维', '类间可分'],
  },
  fuzzycluster: {
    question: '两点“有点像”同一类，这种模糊关系怎么传递下去？',
    abilities: ['相似关系', 'λ 截集'],
  },
  dijkstra: {
    question: '从仓库出发，到每个点最近的路怎么一次全算完？',
    abilities: ['单源最短路', '波前扩张'],
  },
  mst: {
    question: '所有点都要连通又不想多花钱，该收哪些边？',
    abilities: ['最小代价连通', '避环选边'],
  },
  maxflow: {
    question: '网络最多能送过去多少货，瓶颈到底卡在哪条边？',
    abilities: ['增广路径', '最小割'],
  },
  montecarlo: {
    question: '积分算不出精确值时，撒随机点能不能估出来？',
    abilities: ['随机抽样', '不确定性估计'],
  },
  sir: {
    question: '传染病什么时候到峰值，加码隔离该选哪个时刻？',
    abilities: ['传播动力学', '峰值时刻'],
  },
  queueing: {
    question: '窗口开几个，才能让队长和等待时间都可接受？',
    abilities: ['到达服务建模', '稳态指标'],
  },
  ode: {
    question: '系统会停在哪里，那个平衡点经得起小扰动吗？',
    abilities: ['平衡点', '稳定性判断'],
  },
  interpolation: {
    question: '缺的那几个月，凭什么用一条曲线补出来？',
    abilities: ['穿过已知点', '缺失补齐'],
  },
  pca: {
    question: '十几个指标互相相关，能不能压成两三个方向？',
    abilities: ['方差最大方向', '降维解释'],
  },
  anova: {
    question: '几组均值看起来不同，差异是真的大还是噪声？',
    abilities: ['平方和分解', '组间差异'],
  },
  factor: {
    question: '指标背后的共同原因，能不能从相关性里反推？',
    abilities: ['潜在因子', '载荷解释'],
  },
}

export function questionOf(id: string): AlgorithmQuestion | null {
  return algorithmQuestions[id] ?? null
}

/** 一条“题目 → 任务”的词条：把用户的口语问题翻译成子问题与候选方法 */
export interface TaskBranch {
  /** 子问题，例如“权重从哪来” */
  question: string
  /** 能回答这个子问题的方法 id */
  methods: string[]
  /** 这些方法怎么分工 */
  division: string
}

export interface TaskEntry {
  id: string
  title: string
  /** 题面里可能出现的说法；越具体的词越靠前 */
  keywords: string[]
  category: CategoryId
  /** 把题面翻译成任务的一句话 */
  framing: string
  branches: TaskBranch[]
}

export const taskEntries: TaskEntry[] = [
  {
    id: 'rank',
    title: '给方案或对象打分排序',
    keywords: ['供应商', '打分', '评分', '评价', '评选', '排名', '排序', '选优', '方案比较', '指标体系', '权重', '综合评价'],
    category: 'evaluation',
    framing: '把多项指标合成一个总分，再排出可解释的名次。',
    branches: [
      {
        question: '权重从哪来',
        methods: ['ahp', 'entropy'],
        division: 'AHP 把专家的两两比较变成权重，并检查一致性；熵权法让指标的离散程度决定权重。两套权重可以并排对照。',
      },
      {
        question: '怎么排',
        methods: ['topsis', 'fuzzy', 'game'],
        division: 'TOPSIS 用与正负理想解的距离排序；模糊综合评价处理“较好/很好”这类语言等级；对策论用于对手会反制的选择。',
      },
    ],
  },
  {
    id: 'forecast',
    title: '预测未来几期',
    keywords: ['预测', '外推', '未来', '趋势', '销量', '下个月', '明年', '时间序列', '走势', '增长率'],
    category: 'prediction',
    framing: '用历史序列外推下一段，并说清它依赖的趋势假设。',
    branches: [
      {
        question: '趋势怎么抓',
        methods: ['ols', 'holt', 'arima', 'difference'],
        division: 'OLS 拟合直线趋势；Holt 逐期更新水平与趋势；ARIMA 先差分再做自相关建模；差分方程描述递推轨道。',
      },
      {
        question: '样本少或关系弯曲怎么办',
        methods: ['gm11', 'markov', 'bp'],
        division: 'GM(1,1) 适合四五个点的指数趋势；马尔可夫适合状态之间的转移；BP 网络拟合非线性关系，但需要更多数据。',
      },
    ],
  },
  {
    id: 'group',
    title: '把对象分组或识别',
    keywords: ['分类', '聚类', '分组', '分群', '客户分群', '相似', '识别', '判别', '没有标签', '有标签'],
    category: 'clustering',
    framing: '先看有没有标签，再决定是找结构还是划边界。',
    branches: [
      {
        question: '没有标签怎么分',
        methods: ['kmeans', 'dbscan', 'hierarchical', 'fuzzycluster'],
        division: 'K-means 给出球形簇与中心；DBSCAN 处理不规则形状并识别噪声；层次聚类不预设簇数；模糊聚类回答“有多像”。',
      },
      {
        question: '有标签怎么划边界',
        methods: ['knn', 'discriminant'],
        division: 'KNN 看最近的 k 个邻居投票；判别分析找类间最可分的投影方向。',
      },
    ],
  },
  {
    id: 'arrange',
    title: '在约束下安排资源',
    keywords: ['安排', '排班', '调度', '分配', '最优', '成本最低', '利润最大', '路径规划', '选址', '装箱', '组合优化', '约束'],
    category: 'optimization',
    framing: '先写清目标与约束，再决定求解器。',
    branches: [
      {
        question: '能写成线性关系吗',
        methods: ['lp', 'ip', 'dp'],
        division: 'LP 解连续变量；IP 要求整数，用分枝定界而不是四舍五入；DP 适合有最优子结构的阶段决策。',
      },
      {
        question: '关系是弯的或解空间太大',
        methods: ['nlp', 'sa', 'ga', 'aco', 'pso', 'variational'],
        division: 'NLP 用梯度与步长；SA/GA/ACO/PSO 用随机搜索应对组合爆炸；变分法选的是整条曲线。',
      },
    ],
  },
  {
    id: 'network',
    title: '在网络上找路、连网或算容量',
    keywords: ['最短路', '路线', '网络', '连通', '流量', '管道', '运输', '最小生成树', '路径'],
    category: 'graph',
    framing: '把关系画成点与边，再问最短、最省或最多。',
    branches: [
      {
        question: '怎么走最近',
        methods: ['dijkstra'],
        division: 'Dijkstra 在非负边权下从起点一圈圈向外确定距离。',
      },
      {
        question: '怎么连最省、最多能送多少',
        methods: ['mst', 'maxflow'],
        division: '最小生成树按边权从小到大收边，只要不成环；最大流反复找增广路径，瓶颈由最小割决定。',
      },
    ],
  },
  {
    id: 'risk',
    title: '估计风险、排队与传播',
    keywords: ['风险', '不确定', '随机', '模拟', '传播', '传染', '排队', '等待', '平衡', '稳定性', '概率'],
    category: 'simulation',
    framing: '当精确解写不出来时，用随机样本或动力学方程逼近。',
    branches: [
      {
        question: '不确定性怎么量化',
        methods: ['montecarlo'],
        division: '蒙特卡洛用大量随机样本估计分布、积分与风险区间。',
      },
      {
        question: '服务能力够不够、会传播到哪里',
        methods: ['queueing', 'sir', 'ode'],
        division: '排队论算队长与等待时间；SIR 给出传播峰值；微分方程找平衡点并判断稳定性。',
      },
    ],
  },
  {
    id: 'prepare',
    title: '先把数据整理成能建模的样子',
    keywords: ['缺失', '补数据', '插值', '降维', '指标太多', '方差分析', '差异显著', '因子', '数据预处理', '异常'],
    category: 'data',
    framing: '先补齐、降维、拆波动，再谈模型。',
    branches: [
      {
        question: '缺的值怎么补',
        methods: ['interpolation'],
        division: '插值用已知点补未知点；高次插值会抖动，节点越多不等于越准。',
      },
      {
        question: '指标太多或要比较组间差异',
        methods: ['pca', 'anova', 'factor'],
        division: 'PCA 把相关指标压成几个主方向；ANOVA 把总波动拆成组间与组内；因子分析从相关性反推潜在因子。',
      },
    ],
  },
]

export interface TaskMatch {
  entry: TaskEntry
  /** 命中的词，用于告诉用户“为什么给出这条任务” */
  term: string
  /** true 表示只按近似词命中，界面要允许清除这个近似词 */
  approximate: boolean
}

const PUNCTUATION = /[\s，。、；：！？…—·,.;:!?()[\]{}"'“”‘’「」『』【】]/g

function normalize(raw: string): string {
  return raw.toLowerCase().replace(PUNCTUATION, '')
}

function bigrams(text: string): string[] {
  if (text.length < 2) return text ? [text] : []
  const result: string[] = []
  for (let index = 0; index < text.length - 1; index++) {
    result.push(text.slice(index, index + 2))
  }
  return result
}

function overlap(query: string, term: string): { shared: number; score: number } {
  const queryBigrams = new Set(bigrams(query))
  const termBigrams = bigrams(term)
  if (termBigrams.length === 0) return { shared: 0, score: 0 }
  let shared = 0
  for (const gram of termBigrams) {
    if (queryBigrams.has(gram)) shared++
  }
  return { shared, score: shared / termBigrams.length }
}

/**
 * 把一句题面匹配到任务词条。
 * 先找包含关系（“供应商”出现在题面里），再退回二字近似（打错一两个字也能落到同一任务）。
 */
export function matchTask(raw: string): TaskMatch | null {
  const query = normalize(raw)
  if (!query) return null

  let best: TaskMatch | null = null
  let bestScore = 0

  for (const entry of taskEntries) {
    const terms = [entry.title, ...entry.keywords].sort((a, b) => b.length - a.length)
    for (const term of terms) {
      const normalizedTerm = normalize(term)
      if (!normalizedTerm) continue
      if (query.includes(normalizedTerm)) {
        return { entry, term, approximate: false }
      }
      const { shared, score } = overlap(query, normalizedTerm)
      if (shared >= 2 && score >= 0.5 && score > bestScore) {
        best = { entry, term, approximate: true }
        bestScore = score
      }
    }
  }

  return best
}

/** 词表没命中时，给用户一组可点的任务入口，而不是一句“没有匹配” */
export function taskSuggestions(): TaskEntry[] {
  return taskEntries
}
