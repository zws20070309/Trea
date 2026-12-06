import type { AlgorithmMeta } from './types'

export const simulation: AlgorithmMeta[] = [
  {
    id: 'montecarlo',
    name: '蒙特卡洛方法',
    en: 'Monte Carlo Method',
    category: 'simulation',
    tagline: '随机撒点，用频率逼近概率，用样本逼近积分。',
    summary:
      '当解析解很难求时，按已知分布大量采样，用样本均值估计期望或积分。误差随样本数按 1/√N 收敛，简单但对随机数质量敏感。',
    difficulty: '入门',
    tags: ['随机采样', '数值积分', '误差估计'],
    formula: String.raw`\int f(x)\,dx\approx\frac{1}{N}\sum_{i=1}^{N}f(x_i)`,
    steps: [
      { title: '定义域与分布', text: '明确采样范围和概率分布，保证样本落在有效区域。' },
      { title: '采样', text: '用可复现的伪随机数生成大量样本。' },
      { title: '统计', text: '对样本求均值、频率或分位数，得到估计值。' },
      { title: '估收敛', text: '估计值会随 N 增大而收敛；正式报告时应另行给出标准误或置信区间，而不是只报一个点估计。' },
    ],
    pseudocode: [
      '设定采样次数 N 与随机种子',
      'for i in 1…N:',
      '  x_i ← 从目标分布采样',
      '  y_i ← f(x_i)',
      '估计 ← mean(y)',
      '返回估计值',
    ],
    complexity: {
      time: 'O(N)',
      space: 'O(1)（在线统计）',
      note: '误差 O(1/√N)，与维数无关，这是它相对网格法的优势。',
    },
    useCases: [
      '积分或期望没有解析解且维数较高：误差按根号 N 收敛且与维数无关，比网格法更适合高维。',
      '需要把输入的不确定性传播到输出分布：对输入按分布抽样，就能得到输出的区间与分位数。',
      '系统含随机排队、库存或故障过程：用大量随机样本模拟，可估计平均等待时间与缺货概率。',
    ],
    avoid: [
      '需要极高精度而样本预算有限：误差按根号 N 下降，多一位精度要四倍样本，应改用数值积分。',
      '稀有事件概率极小又没有方差缩减：直接抽样几乎采不到目标事件，应改用重要性采样。',
      '随机种子不可复现或样本量不足：结果无法重现且误差偏大，应固定种子并同时报告标准误。',
    ],
    pitfalls: ['伪随机种子不可复现', '样本量不足', '不报误差棒'],
    related: ['sir'],
    featured: true,
  },
  {
    id: 'sir',
    name: 'SIR 传染病模型',
    en: 'Susceptible–Infectious–Recovered Model',
    category: 'simulation',
    tagline: '把人群分成 S/I/R 三格，用两条箭头描述传播。',
    summary:
      '易感者被感染者按接触率转化为感染者，感染者按恢复率转为移出者。两条微分方程就能解释峰值、达峰时间与最终规模。',
    difficulty: '进阶',
    tags: ['微分方程', '传播动力学', '仓室模型'],
    formula: String.raw`\begin{aligned}\frac{dS}{dt}&=-\beta SI\\ \frac{dI}{dt}&=\beta SI-\gamma I\\ \frac{dR}{dt}&=\gamma I\end{aligned}`,
    steps: [
      { title: '分仓', text: '把人群分为易感 S、感染 I、移出 R，先假设均匀混合。' },
      { title: '写方程', text: '新感染与 S·I 成正比，移出与 I 成正比。' },
      { title: '数值积分', text: '用欧拉或 RK4 按小步长推进，保证 $S+I+R$ 守恒。' },
      { title: '读结果', text: '关注峰值、达峰时间与 R₀ = β/γ 对传播的影响。' },
    ],
    pseudocode: [
      '初始化 S, I, R 与 β, γ',
      'for t in 0…T step dt:',
      '  new ← β·S·I·dt',
      '  rec ← γ·I·dt',
      '  S ← S − new',
      '  I ← I + new − rec',
      '  R ← R + rec',
      '记录曲线与峰值',
    ],
    complexity: {
      time: 'O(T/dt)',
      space: 'O(T/dt)',
      note: '时间步长过大可能让 S 变负或总量漂移。',
    },
    useCases: [
      '人群规模大、混合相对均匀且只关注总体趋势：三个仓室就能刻画峰值与达峰时间。',
      '传播机制能用接触率与恢复率概括：参数少、方程简单，便于做情景对比与干预分析。',
      '需要解释最终感染规模与基本再生数：R₀ 比值直接决定是否爆发，结论直观易懂。',
    ],
    avoid: [
      '群体很小或存在强空间结构：均匀混合假设失效，应改用个体级网络模型或元胞自动机。',
      '需要刻画个体接触与超级传播：仓室模型抹平个体差异，应改用基于接触网络的微观模拟。',
      '存在潜伏期且感染后不立即具传染性：SIR 没有潜伏仓室，应改用 SEIR 等扩展模型。',
    ],
    pitfalls: ['把 R₀ 当成最终感染比例', '时间步长过大', '忽略人口流动与干预'],
    related: ['montecarlo'],
    featured: false,
  },
]
