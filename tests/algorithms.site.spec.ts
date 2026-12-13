import { describe, expect, it } from 'vitest'
import { AcoSolver } from '@/algorithms/aco'
import { GeneticTsp } from '@/algorithms/ga'
import { SimulatedAnnealing } from '@/algorithms/sa'
import { PsoSolver } from '@/algorithms/pso'
import { makeCities, tourLength } from '@/algorithms/tsp'
import {
  assignPoints,
  kmeansPlusPlus,
  kmeansStep,
  makeBlobs,
  moveCentroids,
} from '@/algorithms/kmeans'
import { dbscan } from '@/algorithms/dbscan'
import { hierarchicalMerge, labelsAfterMerges } from '@/algorithms/hierarchical'
import { knnClassify, makeLabeledPoints } from '@/algorithms/knn'
import { DijkstraRunner, sampleGraph, shortestDistance } from '@/algorithms/dijkstra'
import { kruskalSteps, mstGraph } from '@/algorithms/mst'
import { edmondsKarp, flowGraph } from '@/algorithms/maxflow'
import { solveTwoVariableLp } from '@/algorithms/lp'
import { knapsack, sampleItems } from '@/algorithms/dp'
import {
  ahpWeights,
  entropyWeights,
  fuzzyEvaluate,
  topsis,
} from '@/algorithms/evaluation'
import { holtForecast, simpleOls } from '@/algorithms/regression'
import { gm11 } from '@/algorithms/gm11'
import { TinyMlp, makeNonlinearData, mlpLoss } from '@/algorithms/bp'
import { monteCarloPi } from '@/algorithms/montecarlo'
import { simulateSir } from '@/algorithms/sir'
import { lagrange, linearInterpolate, rungePoints } from '@/algorithms/interpolation'
import { makePcaPoints, pca2d } from '@/algorithms/pca'
import { sampleIpModel, solveIntegerLp } from '@/algorithms/ip'
import { gradientDescentPath } from '@/algorithms/nlp'
import { brachistochroneCurve, straightLineCurve, travelTime } from '@/algorithms/variational'
import { analyzeMatrixGame, noSaddleGameMatrix, saddleGameMatrix } from '@/algorithms/game'
import { mm1Metrics } from '@/algorithms/queueing'
import { sampleTransition, simulateMarkov, stationaryDistribution } from '@/algorithms/markov'
import { logisticFixedPoints, logisticStability, detectPeriod } from '@/algorithms/difference'
import { arimaForecast, autocorrelation, firstDifference, makeArimaSeries } from '@/algorithms/arima'
import { makeAnovaGroups, oneWayAnova } from '@/algorithms/anova'
import { fisherDiscriminant, makeTwoClassData } from '@/algorithms/discriminant'
import { factorAnalysis, makeFactorCorrelation } from '@/algorithms/factor'
import { fuzzyClusterPoints, lambdaClusters, similarityMatrix, transitiveClosure } from '@/algorithms/fuzzycluster'
import { logisticEquilibria } from '@/algorithms/ode'
import { algorithmMap, algorithms, categories, learningPaths } from '@/data/algorithms'
import { verificationMaterials, verificationOf } from '@/data/algorithms/verification'
import { datasetById } from '@/data/benchmarks'
import { vizRegistry } from '@/components/viz/registry'
import katex from 'katex'

describe('优化与搜索', () => {
  it('蚁群每次构造合法路径，并且不劣于初始解', () => {
    const cities = makeCities(10, 7)
    const solver = new AcoSolver(cities, {
      ants: 12,
      alpha: 1,
      beta: 3,
      rho: 0.2,
      q: 100,
      seed: 11,
    })
    const initial = solver.bestLength
    for (let index = 0; index < 30; index++) solver.step()
    expect(solver.bestLength).toBeLessThanOrEqual(initial + 1e-9)
    expect(new Set(solver.bestTour).size).toBe(cities.length)
    expect(solver.bestLength).toBeCloseTo(tourLength(solver.bestTour, solver.dist), 9)
  })

  it('模拟退火会降温，且历史最优不劣于起点', () => {
    const solver = new SimulatedAnnealing(
      (x, y) => x * x + y * y,
      { temperature: 5, cooling: 0.99, stepSize: 0.4, seed: 3, domain: 3, start: { x: 2, y: 2 } },
    )
    const initial = solver.bestEnergy
    for (let index = 0; index < 120; index++) solver.step()
    expect(solver.temperature).toBeLessThan(5)
    expect(solver.bestEnergy).toBeLessThanOrEqual(initial)
  })

  it('遗传算法逐代变好，且所有个体都是合法排列', () => {
    const cities = makeCities(9, 9)
    const solver = new GeneticTsp(cities, { population: 20, mutation: 0.3, seed: 5 })
    const initial = solver.bestLength
    for (let index = 0; index < 40; index++) solver.step()
    expect(solver.bestLength).toBeLessThanOrEqual(initial + 1e-9)
    for (const tour of solver.population) {
      expect(new Set(tour).size).toBe(cities.length)
    }
  })

  it('粒子群在球面函数上收敛到原点附近', () => {
    const solver = new PsoSolver((x, y) => x * x + y * y, {
      particles: 24,
      inertia: 0.72,
      cognitive: 1.4,
      social: 1.4,
      seed: 2,
      domain: 3,
    })
    for (let index = 0; index < 160; index++) solver.step()
    expect(solver.bestValue).toBeLessThan(0.1)
  })

  it('线性规划的最优顶点与目标值正确', () => {
    const result = solveTwoVariableLp(
      { c1: 2, c2: 3 },
      [
        { a: 1, b: 2, c: 8 },
        { a: 3, b: 1, c: 9 },
      ],
    )
    expect(result.best?.x).toBeCloseTo(2, 6)
    expect(result.best?.y).toBeCloseTo(3, 6)
    expect(result.bestValue).toBeCloseTo(13, 6)
  })

  it('0-1 背包选出的物品不超容量且价值等于最优值', () => {
    const result = knapsack(sampleItems, 10)
    const weight = result.chosen.reduce((sum, index) => sum + sampleItems[index]!.weight, 0)
    const value = result.chosen.reduce((sum, index) => sum + sampleItems[index]!.value, 0)
    expect(weight).toBeLessThanOrEqual(10)
    expect(value).toBe(result.best)
    expect(result.best).toBe(14)
  })
})

describe('评价与预测', () => {
  it('完全一致的判断矩阵通过一致性检验并还原权重', () => {
    const weights = [0.5, 0.3, 0.2]
    const matrix = weights.map((row) => weights.map((column) => row / column))
    const result = ahpWeights(matrix)
    result.weights.forEach((value, index) => expect(value).toBeCloseTo(weights[index]!, 6))
    expect(result.weights.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 9)
    expect(result.cr).toBeLessThan(0.1)
  })

  it('熵权法给常数指标零权重', () => {
    const result = entropyWeights(
      [
        [1, 5],
        [2, 5],
        [3, 5],
      ],
      [1, 1],
    )
    expect(result.weights[1]).toBeCloseTo(0, 9)
    expect(result.weights[0]).toBeCloseTo(1, 9)
  })

  it('TOPSIS 按贴近度排序', () => {
    const result = topsis(
      [
        [1, 1],
        [2, 2],
        [3, 3],
      ],
      [0.5, 0.5],
      [1, 1],
    )
    expect(result.ranking).toEqual([2, 1, 0])
    expect(result.closeness[2]).toBeGreaterThan(result.closeness[1]!)
    expect(result.degenerate).toBe(false)
  })

  it('熵权法在全常数输入下回退等权并标记退化', () => {
    const result = entropyWeights(
      [
        [1, 1],
        [1, 1],
        [1, 1],
      ],
      [1, 1],
    )
    expect(result.degenerate).toBe(true)
    expect(result.weights).toEqual([0.5, 0.5])
  })

  it('TOPSIS 在全零输入下标记退化并统一贴近度', () => {
    const result = topsis(
      [
        [0, 0],
        [0, 0],
        [0, 0],
      ],
      [0.5, 0.5],
      [1, 1],
    )
    expect(result.degenerate).toBe(true)
    expect(result.degenerateColumns).toEqual([0, 1])
    expect(result.closeness).toEqual([0.5, 0.5, 0.5])
    expect(result.ranking).toEqual([0, 1, 2])
  })

  it('TOPSIS 只有部分指标列无差异时仍正常排序', () => {
    const result = topsis(
      [
        [0, 1],
        [0, 2],
        [0, 3],
      ],
      [0.5, 0.5],
      [1, 1],
    )
    expect(result.degenerate).toBe(false)
    expect(result.degenerateColumns).toEqual([0])
    expect(result.ranking).toEqual([2, 1, 0])
  })

  it('模糊综合评价的隶属向量归一且峰值在中档', () => {
    const result = fuzzyEvaluate([50, 50, 50], [0.4, 0.3, 0.3])
    expect(result.aggregated.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 9)
    expect(result.level).toBe(2)
    expect(result.score).toBeCloseTo(50, 4)
  })

  it('最小二乘能还原精确直线', () => {
    const x = [0, 1, 2, 3, 4]
    const y = x.map((value) => 2 * value + 1)
    const result = simpleOls(x, y)
    expect(result.slope).toBeCloseTo(2, 9)
    expect(result.intercept).toBeCloseTo(1, 9)
    expect(result.r2).toBeCloseTo(1, 9)
  })

  it('Holt 对线性趋势给出高于末尾的预测', () => {
    const values = Array.from({ length: 10 }, (_, index) => index + 1)
    const result = holtForecast(values, 0.5, 0.5, 3)
    expect(result.fitted).toHaveLength(values.length)
    expect(result.forecast[0]).toBeGreaterThan(values[values.length - 1]!)
  })

  it('GM(1,1) 在指数序列上给出递增预测', () => {
    const result = gm11([10, 12, 14.4, 17.28], 2)
    expect(result.forecast[0]).toBeGreaterThan(17.28)
    expect(result.meanRelativeError).toBeLessThan(0.05)
  })

  it('BP 网络训练后损失下降且预测有限', () => {
    const data = makeNonlinearData()
    const model = new TinyMlp(6, 12)
    const before = mlpLoss(model, data)
    for (let epoch = 0; epoch < 500; epoch++) model.trainEpoch(data, 0.06)
    expect(model.loss).toBeLessThan(before)
    expect(Number.isFinite(model.predict(0.3))).toBe(true)
  })
})

describe('聚类与分类', () => {
  it('K-means 在三个团上收敛到三个中心', () => {
    const points = makeBlobs(
      [
        { x: 0.2, y: 0.2 },
        { x: 0.8, y: 0.2 },
        { x: 0.5, y: 0.8 },
      ],
      40,
      0.06,
      4,
    )
    let centroids = kmeansPlusPlus(points, 3, 4)
    const initial = assignPoints(points, centroids).inertia
    for (let index = 0; index < 15; index++) {
      centroids = kmeansStep(points, centroids).centroids
    }
    const final = assignPoints(points, centroids)
    expect(final.inertia).toBeLessThan(initial)
    expect(final.counts.every((count) => count > 0)).toBe(true)
  })

  it('K-means 质心更新为簇内均值，而不是旧质心加坐标和', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 10, y: 10 },
    ]
    const result = moveCentroids(points, [1, 1, 0, 0], [
      { x: 10, y: 10 },
      { x: 0, y: 0 },
    ])
    expect(result.centroids).toEqual([
      { x: 10, y: 10 },
      { x: 0, y: 0 },
    ])
    expect(result.moved).toBeCloseTo(0, 12)
  })

  it('K-means 空簇保留旧质心且不产生 NaN', () => {
    const result = moveCentroids([{ x: 3, y: 4 }], [0], [
      { x: 0, y: 0 },
      { x: 5, y: 5 },
    ])
    expect(result.centroids[0]).toEqual({ x: 3, y: 4 })
    expect(result.centroids[1]).toEqual({ x: 5, y: 5 })
    expect(
      result.centroids.every(
        (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
      ),
    ).toBe(true)
    expect(result.moved).toBeCloseTo(5, 12)
  })

  it('DBSCAN 分出两个簇并识别一个噪声点', () => {
    const points = [
      { x: 0.2, y: 0.2 },
      { x: 0.22, y: 0.21 },
      { x: 0.21, y: 0.23 },
      { x: 0.19, y: 0.22 },
      { x: 0.8, y: 0.8 },
      { x: 0.82, y: 0.79 },
      { x: 0.81, y: 0.82 },
      { x: 0.79, y: 0.81 },
      { x: 0.5, y: 0.5 },
    ]
    const result = dbscan(points, 0.06, 3)
    expect(result.clusters).toBe(2)
    expect(result.labels.filter((label) => label === -1)).toHaveLength(1)
  })

  it('层次聚类产生 n−1 次合并，切分标签正确', () => {
    const points = [
      { x: 0.1, y: 0.1 },
      { x: 0.2, y: 0.1 },
      { x: 0.8, y: 0.8 },
      { x: 0.9, y: 0.8 },
    ]
    const result = hierarchicalMerge(points, 'single')
    expect(result.merges).toHaveLength(3)
    expect(new Set(labelsAfterMerges(4, result.merges, 0)).size).toBe(4)
    expect(new Set(labelsAfterMerges(4, result.merges, 3)).size).toBe(1)
  })

  it('KNN 在明显分开的两类中返回正确类别', () => {
    const points = makeLabeledPoints(8)
    const result = knnClassify(points, { x: 0.25, y: 0.28 }, 5)
    expect(result.prediction).toBe(0)
    expect(result.neighbors).toHaveLength(5)
  })
})

describe('图论与仿真', () => {
  it('Dijkstra 找到已知最短路径与距离', () => {
    expect(shortestDistance(sampleGraph, 0, 9)).toBe(12)
    const runner = new DijkstraRunner(sampleGraph, 0, 9)
    while (!runner.done) runner.step()
    expect(runner.path()).toEqual([0, 2, 5, 7, 9])
  })

  it('Kruskal 选出 7 条边，总权重为 17', () => {
    const steps = kruskalSteps(mstGraph.nodes.length, mstGraph.edges)
    const last = steps[steps.length - 1]!
    expect(last.selected).toHaveLength(mstGraph.nodes.length - 1)
    expect(last.total).toBe(17)
    expect(last.components).toBe(1)
  })

  it('Edmonds-Karp 在示例网络上得到最大流 15', () => {
    const result = edmondsKarp(flowGraph.nodes.length, flowGraph.edges, 0, 5)
    expect(result.maxFlow).toBe(15)
    const sum = result.steps.reduce((total, step) => total + step.bottleneck, 0)
    expect(sum).toBe(15)
  })

  it('蒙特卡洛估计 π 的误差在合理范围', () => {
    const result = monteCarloPi(20000, 42)
    expect(Math.abs(result.estimate - Math.PI)).toBeLessThan(0.05)
  })

  it('SIR 三仓守恒，峰值高于初始感染比例', () => {
    const result = simulateSir(0.35, 0.12, 160)
    for (const point of result.points) {
      expect(point.s + point.i + point.r).toBeCloseTo(1, 6)
    }
    expect(result.peakInfected).toBeGreaterThan(0.01)
    expect(result.finalSusceptible).toBeLessThan(0.99)
  })

  it('插值曲线穿过节点', () => {
    const points = rungePoints(7)
    for (const point of points) {
      expect(lagrange(points, point.x)).toBeCloseTo(point.y, 6)
    }
    const midpoint = (points[0]!.x + points[1]!.x) / 2
    expect(linearInterpolate(points, midpoint)).toBeCloseTo(
      (points[0]!.y + points[1]!.y) / 2,
      6,
    )
  })

  it('PCA 在强相关点云上第一主成分解释大部分方差', () => {
    const result = pca2d(makePcaPoints(0.9))
    expect(result.explained).toBeGreaterThan(0.8)
    expect(result.eigenvalues[0]).toBeGreaterThan(result.eigenvalues[1])
  })
})

describe('教材拓展模型', () => {
  it('整数规划：松弛解是分数，整数最优不会简单取整', () => {
    const result = solveIntegerLp(sampleIpModel)
    expect(result.lp.best?.x).toBeCloseTo(7 / 3, 6)
    expect(result.lp.best?.y).toBeCloseTo(7 / 3, 6)
    expect(result.lp.bestValue).toBeCloseTo(35 / 3, 6)
    expect(result.best).toEqual({ x: 3, y: 1, value: 11 })
  })

  it('非线性规划：梯度下降收敛到二次目标的最优点', () => {
    const path = gradientDescentPath({ x: -2.4, y: 2.6 }, 0.18, 42)
    const last = path[path.length - 1]!
    expect(last.x).toBeCloseTo(2, 4)
    expect(last.y).toBeCloseTo(1, 4)
    expect(last.value).toBeLessThan(1e-4)
  })

  it('变分法：不同终点深度下摆线都比直线更快', () => {
    for (const endY of [0.7, 1.2, 1.6, 2]) {
      const cycloid = brachistochroneCurve(endY, 1, 96)
      const straight = straightLineCurve(endY, 1, 32)
      expect(travelTime(cycloid), `endY=${endY}`).toBeLessThan(travelTime(straight))
    }
  })

  it('对策论：有鞍点时最大最小等于最小最大，猜硬币没有纯策略鞍点', () => {
    const saddle = analyzeMatrixGame(saddleGameMatrix)
    expect(saddle.maximin).toBe(3)
    expect(saddle.minimax).toBe(3)
    expect(saddle.saddle).toEqual({ row: 2, column: 1 })
    const coin = analyzeMatrixGame(noSaddleGameMatrix)
    expect(coin.maximin).toBe(-1)
    expect(coin.minimax).toBe(1)
    expect(coin.saddle).toBeNull()
  })

  it('排队论：M/M/1 稳态指标符合公式', () => {
    const metrics = mm1Metrics(0.5, 1)
    expect(metrics.rho).toBeCloseTo(0.5, 9)
    expect(metrics.L).toBeCloseTo(1, 9)
    expect(metrics.Lq).toBeCloseTo(0.5, 9)
    expect(metrics.W).toBeCloseTo(2, 9)
    expect(metrics.Wq).toBeCloseTo(1, 9)
  })

  it('马尔可夫：转移保持概率和，平稳分布归一', () => {
    const trace = simulateMarkov(sampleTransition, [1, 0, 0], 6)
    for (const distribution of trace) {
      expect(distribution.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 9)
    }
    const stationary = stationaryDistribution(sampleTransition)
    expect(stationary.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 9)
    expect(stationary.every((value) => value > 0)).toBe(true)
  })

  it('差分方程：Logistic 平衡点与稳定性判断正确', () => {
    expect(logisticFixedPoints(2.5)).toEqual([0, 0.6])
    const stability = logisticStability(2.5)
    expect(stability[0]?.stable).toBe(false)
    expect(stability[1]?.stable).toBe(true)
  })

  it('ARIMA：差分、自相关与预测区间都正确', () => {
    expect(firstDifference([1, 3, 6])).toEqual([2, 3])
    const series = makeArimaSeries(40, 0.6, 0.3)
    expect(series.values).toHaveLength(40)
    expect(series.differences).toHaveLength(series.values.length - 1)
    expect(series.acf[0]).toBeCloseTo(1, 9)
    const forecast = arimaForecast(series.values, 0.6, 0.3, 6)
    expect(forecast.forecast).toHaveLength(6)
    expect(forecast.band[5]).toBeGreaterThan(forecast.band[0]!)
    expect(forecast.forecast.every((value) => Number.isFinite(value))).toBe(true)
    expect(autocorrelation([1, 2, 3, 4])[0]).toBeCloseTo(1, 9)
  })

  it('方差分析：总平方和等于组间加组内', () => {
    const result = oneWayAnova(makeAnovaGroups(1))
    expect(result.ssa + result.sse).toBeCloseTo(result.sst, 6)
    expect(result.f).toBeGreaterThan(1)
  })

  it('判别分析：可分数据上的 Fisher 判别准确率足够高', () => {
    const points = makeTwoClassData(0.8)
    const result = fisherDiscriminant(points)
    expect(result.accuracy).toBeGreaterThan(0.75)
    expect(Math.hypot(result.direction.x, result.direction.y)).toBeCloseTo(1, 6)
  })

  it('因子分析：特征值降序且前两因子有解释力', () => {
    const result = factorAnalysis(makeFactorCorrelation(0.8))
    expect(result.eigenvalues[0]).toBeGreaterThan(result.eigenvalues[1]!)
    expect(result.cumulative[1]).toBeGreaterThan(0.6)
  })

  it('模糊聚类：传递闭包对称，λ 阈值控制分类粒度', () => {
    const { closure } = transitiveClosure(similarityMatrix(fuzzyClusterPoints))
    for (let i = 0; i < closure.length; i++) {
      for (let j = 0; j < closure.length; j++) {
        expect(closure[i]![j]).toBeCloseTo(closure[j]![i]!, 9)
      }
    }
    expect(new Set(lambdaClusters(closure, 0.99)).size).toBe(fuzzyClusterPoints.length)
    expect(new Set(lambdaClusters(closure, 0.01)).size).toBe(1)
  })

  it('微分方程：Logistic 的 K 稳定、0 不稳定', () => {
    const equilibria = logisticEquilibria(0.9, 100)
    expect(equilibria[0]?.stable).toBe(false)
    expect(equilibria[1]?.stable).toBe(true)
  })
})

describe('算法图鉴完整性', () => {
  it('全部算法有分类、有可视化、无重复 id', () => {
    expect(algorithms).toHaveLength(38)
    expect(new Set(algorithms.map((algorithm) => algorithm.id)).size).toBe(38)
    const categoryIds = new Set(categories.map((category) => category.id))
    for (const algorithm of algorithms) {
      expect(categoryIds.has(algorithm.category)).toBe(true)
      expect(vizRegistry[algorithm.id]).toBeTruthy()
      expect(algorithm.pseudocode.length).toBeGreaterThanOrEqual(4)
      expect(algorithm.steps.length).toBeGreaterThanOrEqual(3)
      for (const related of algorithm.related) {
        expect(algorithms.some((item) => item.id === related)).toBe(true)
        expect(related).not.toBe(algorithm.id)
      }
    }
  })

  it('每个分类都至少有两个算法', () => {
    for (const category of categories) {
      expect(algorithms.filter((algorithm) => algorithm.category === category.id).length).toBeGreaterThanOrEqual(2)
    }
  })

  it('学习路径的每个节点都指向真实算法，且路线 id 不重复', () => {
    expect(new Set(learningPaths.map((path) => path.id)).size).toBe(learningPaths.length)
    for (const path of learningPaths) {
      expect(path.steps.length, path.id).toBeGreaterThanOrEqual(3)
      for (const step of path.steps) {
        expect(algorithmMap[step.id], `${path.id} → ${step.id}`).toBeTruthy()
        expect(step.note.length, `${path.id} → ${step.id} 缺少说明`).toBeGreaterThan(0)
      }
    }
  })

  it('全部核心式子都能被 KaTeX 解析', () => {
    for (const algorithm of algorithms) {
      expect(() =>
        katex.renderToString(algorithm.formula, {
          displayMode: true,
          throwOnError: true,
          strict: false,
        }),
      ).not.toThrow()
    }
  })

  it('多行核心式子都放在 aligned / gathered / cases 环境中', () => {
    for (const algorithm of algorithms) {
      if (algorithm.formula.includes('\\\\')) {
        expect(algorithm.formula, algorithm.id).toMatch(
          /\\begin\{(aligned|gathered|cases|array)\}/,
        )
      }
    }
  })

  it('原理步骤中的行内公式都能被 KaTeX 解析', () => {
    for (const algorithm of algorithms) {
      for (const step of algorithm.steps) {
        const pattern = /\$([^$]+)\$/g
        let match: RegExpExecArray | null
        while ((match = pattern.exec(step.text)) !== null) {
          expect(
            () =>
              katex.renderToString(match![1]!, {
                displayMode: false,
                throwOnError: true,
                strict: false,
              }),
            `${algorithm.id}: ${match![1]}`,
          ).not.toThrow()
        }
      }
    }
  })
})

describe('一致性比率与长期行为的数值口径', () => {
  // 与 AhpViz 的「价格 vs 距离」滑块一致：4 阶判断矩阵，把 a12 拉到 8.0
  it('AHP 四阶矩阵在 8.0 边界上 CR≈0.1106，越过了 0.1 需要建议调整', () => {
    const baseWeights = [0.45, 0.25, 0.18, 0.12]
    const matrix = baseWeights.map((rowWeight) =>
      baseWeights.map((columnWeight) => rowWeight / columnWeight),
    )
    matrix[0]![1] = 8
    matrix[1]![0] = 1 / 8

    const result = ahpWeights(matrix)
    // RI(4) = 0.90 → CR = CI / 0.90；旧实现用 RI[n] 取到 1.12，把 CR 压成 0.0889 误判为通过
    expect(result.ci).toBeCloseTo(0.0995, 4)
    expect(result.cr).toBeCloseTo(0.1106, 4)
    expect(result.cr).toBeGreaterThanOrEqual(0.1)
  })

  it('AHP 五阶供应商判断矩阵 CR≈0.0313', () => {
    const payload = datasetById('supplier-mcdm')!.payload
    if (payload.kind !== 'mcdm') throw new Error('供应商数据集应为 MCDM 载荷')
    const result = ahpWeights(payload.ahp)
    // RI(5) = 1.12；旧实现按 RI[5] = 1.24 计算，会给出偏小的 0.0283
    expect(result.cr).toBeCloseTo(0.0313, 4)
    expect(result.cr).toBeLessThan(0.1)
  })

  it('差分方程在 r=3.50 的长期轨道是 4 周期，不能笼统归为混沌', () => {
    expect(detectPeriod(3.5).period).toBe(4)
    // 4 周期窗口内取邻近参数也应是 4 周期
    expect(detectPeriod(3.5, 0.2, { steps: 4096 }).period).toBe(4)
  })
})

describe('验证材料完整性', () => {
  const PLACEHOLDER = /TODO|TBD|FIXME|占位|待补|待填|XXX|lorem/i
  const keys = ['normal', 'boundary', 'explanation'] as const

  it('38 个算法每个都有正常、边界、解释三项材料', () => {
    expect(Object.keys(verificationMaterials)).toHaveLength(algorithms.length)
    for (const algorithm of algorithms) {
      const material = verificationMaterials[algorithm.id]
      expect(material, `${algorithm.id} 缺少验证材料`).toBeTruthy()
      expect(Object.keys(material!).sort()).toEqual(['boundary', 'explanation', 'normal'])
      for (const key of keys) {
        const text = material![key]
        expect(text.trim().length, `${algorithm.id}.${key} 为空`).toBeGreaterThanOrEqual(8)
        expect(text, `${algorithm.id}.${key} 含占位词`).not.toMatch(PLACEHOLDER)
      }
    }
  })

  it('正常轨迹都带可核对的数值，缺材料时查询回退为 null', () => {
    for (const algorithm of algorithms) {
      expect(verificationMaterials[algorithm.id]!.normal, `${algorithm.id} 缺少可核对数值`).toMatch(/\d/)
    }
    expect(verificationOf('not-an-algorithm')).toBeNull()
    expect(verificationOf('ahp')).toBe(verificationMaterials.ahp)
  })
})
