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
import { algorithms, categories } from '@/data/algorithms'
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

describe('算法图鉴完整性', () => {
  it('25 个算法全部有分类、有可视化、无重复 id', () => {
    expect(algorithms).toHaveLength(25)
    expect(new Set(algorithms.map((algorithm) => algorithm.id)).size).toBe(25)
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

  it('25 个核心式子都能被 KaTeX 解析', () => {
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
