import { describe, expect, it } from 'vitest'
import { runBenchmark } from '@/core/compare'
import { benchmarkDatasets, datasetById } from '@/data/benchmarks'

describe('算法对比数据集', () => {
  it('四个大类都至少有一份内置数据集', () => {
    const categories = ['optimization', 'evaluation', 'clustering', 'forecast'] as const
    for (const category of categories) {
      expect(benchmarkDatasets.some((dataset) => dataset.category === category)).toBe(true)
    }
  })

  it('每份数据集都提供至少两个可对比算法', () => {
    for (const dataset of benchmarkDatasets) {
      expect(dataset.algorithms.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('Iris 数据完整解析为 150 条并保留三类标签', () => {
    const payload = datasetById('iris-petal')!.payload
    expect(payload.kind).toBe('cluster')
    if (payload.kind !== 'cluster') return
    expect(payload.points).toHaveLength(150)
    expect(new Set(payload.truth).size).toBe(3)
  })
})

describe('同一份数据上的算法对比', () => {
  it('TSP 对比按巡回长度升序排名，收敛曲线只包含迭代算法', () => {
    const dataset = datasetById('tsp-14')!
    const outcome = runBenchmark(dataset, ['aco', 'ga', 'sa', 'baseline'], 20261202)
    const lengths = outcome.rows.map((row) => Number(row.cells[0]))
    expect(outcome.rows).toHaveLength(4)
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b))
    expect(outcome.chart?.series).toHaveLength(3)
  })

  it('评价方法在同一份决策矩阵上给出三种不同首选', () => {
    const dataset = datasetById('supplier-mcdm')!
    const outcome = runBenchmark(
      dataset,
      ['entropy-topsis', 'equal-topsis', 'ahp-topsis', 'fuzzy'],
      7,
    )
    const tops = new Set(outcome.rows.map((row) => row.cells[0]))
    expect(tops.size).toBe(3)
    for (const row of outcome.rows) {
      const rho = row.cells[3]!
      if (rho === '基准') continue
      expect(Number(rho)).toBeGreaterThanOrEqual(-1)
      expect(Number(rho)).toBeLessThanOrEqual(1)
    }
  })

  it('聚类轮廓系数落在 [-1, 1]，DBSCAN 会标出噪声点', () => {
    const dataset = datasetById('iris-petal')!
    const outcome = runBenchmark(dataset, ['kmeans', 'dbscan', 'hierarchical'], 20261202)
    for (const row of outcome.rows) {
      const score = Number(row.cells[0])
      expect(score).toBeGreaterThanOrEqual(-1)
      expect(score).toBeLessThanOrEqual(1)
    }
    expect(Number(outcome.rows.find((row) => row.id === 'dbscan')?.cells[2])).toBeGreaterThan(0)
  })

  it('预测对比的 RMSE 随排名单调不减，留出期长度为 12', () => {
    const dataset = datasetById('sales-60')!
    const outcome = runBenchmark(
      dataset,
      ['naive', 'mean', 'drift', 'holt', 'ols-trend'],
      20261202,
    )
    const values = outcome.rows.map((row) => Number(row.cells[0]))
    expect(values).toEqual([...values].sort((a, b) => a - b))
    expect(outcome.chart?.guide?.points).toHaveLength(12)
  })
})

describe('对比表格的名次与摘要只描述本次选中的算法', () => {
  it('TSP 巡回长度相同的算法必须并列同一名次', () => {
    const dataset = datasetById('tsp-14')!
    const outcome = runBenchmark(dataset, ['aco', 'ga', 'sa', 'baseline'], 20261202)

    // 按巡回长度分组，长度相同的行名次必须一致
    const rankByLength = new Map<string, number[]>()
    for (const row of outcome.rows) {
      const length = row.cells[0]!
      const ranks = rankByLength.get(length) ?? []
      ranks.push(row.rank ?? 0)
      rankByLength.set(length, ranks)
    }
    const ties = [...rankByLength.values()].filter((ranks) => ranks.length > 1)
    expect(ties.length, '这组数据里应当出现同值巡回，否则用例失效').toBeGreaterThan(0)
    for (const ranks of ties) {
      expect(new Set(ranks).size, `同值巡回被排成了不同名次：${ranks.join(' / ')}`).toBe(1)
    }

    // 不同长度之间名次必须严格递增，且从 1 开始
    const distinct = [...rankByLength.entries()]
      .map(([length, ranks]) => ({ length: Number(length), rank: ranks[0]! }))
      .sort((a, b) => a.length - b.length)
    expect(distinct[0]!.rank).toBe(1)
    for (let i = 1; i < distinct.length; i++) {
      expect(distinct[i]!.rank).toBeGreaterThan(distinct[i - 1]!.rank)
    }
  })

  it('取消 DBSCAN 后摘要不再提 DBSCAN', () => {
    const dataset = datasetById('iris-petal')!
    const outcome = runBenchmark(dataset, ['kmeans', 'hierarchical'], 20261202)
    expect(outcome.rows.map((row) => row.id)).not.toContain('dbscan')
    // 旧实现把「DBSCAN 识别出 0 个簇、0 个噪声点」写死在摘要里
    expect(outcome.summary).not.toContain('DBSCAN')
  })

  it('取消熵权法后参照列改为跟踪实际选中的基准方法', () => {
    const dataset = datasetById('supplier-mcdm')!
    const outcome = runBenchmark(dataset, ['equal-topsis', 'ahp-topsis'], 7)

    // 摘要只描述本次选中的方法
    expect(outcome.summary).not.toContain('熵权')

    // 参照列不能再叫「与熵权版 ρ」，也不能整列都是「基准」
    expect(outcome.columns[3]).not.toContain('熵权')
    expect(outcome.columns[3]).toContain('等权')
    const numeric = outcome.rows.filter((row) => Number.isFinite(Number(row.cells[3])))
    expect(numeric, '参照方法以外的方法都应给出 ρ').toHaveLength(outcome.rows.length - 1)
  })
})
