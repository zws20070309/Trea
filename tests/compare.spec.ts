// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { createApp, nextTick } from 'vue'
import CompareScatter from '@/components/lab/CompareScatter.vue'
import { runBenchmark } from '@/core/compare'
import {
  groupOverlappingPoints,
  matchClusterIdentities,
  silhouetteScore,
} from '@/core/compare/clustering'
import type { CompareScatterData } from '@/core/compare/types'
import { benchmarkDatasets, datasetById, type BenchmarkDataset } from '@/data/benchmarks'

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

describe('聚类散点：跨算法簇身份、重叠点与不适用分数', () => {
  it('按最大重叠把簇编号对齐到参考算法，未匹配簇拿新身份、噪声保持 -1', () => {
    const reference = [0, 0, 0, 1, 1, 1, 2, 2]
    // 编号与参考算法完全不同，但实际分组一一对应
    const aligned = matchClusterIdentities(reference, [7, 7, 7, 3, 3, 3, 9, 9])
    expect(aligned.identityByLabel.get(7)).toBe(0)
    expect(aligned.identityByLabel.get(3)).toBe(1)
    expect(aligned.identityByLabel.get(9)).toBe(2)
    expect(aligned.identities).toEqual([0, 0, 0, 1, 1, 1, 2, 2])
    expect(aligned.matched).toBe(3)
    expect(aligned.unaligned).toBe(0)

    // 本算法多出一个簇：参考算法的三个身份被占完后，剩下的簇拿新身份
    const extra = matchClusterIdentities(reference, [0, 0, 1, 1, 2, 2, 3, 3])
    expect(extra.matched).toBe(3)
    expect(extra.unaligned).toBe(1)
    const fresh = [...extra.identityByLabel.entries()].filter(([, identity]) => identity >= 3)
    expect(fresh).toHaveLength(1)
    const freshIdentity = fresh[0]![1]
    expect(extra.identities.filter((identity) => identity === freshIdentity)).toHaveLength(2)

    // 噪声不参与匹配，也不占用身份
    const noisy = matchClusterIdentities(reference, [7, 7, -1, 3, 3, 3, -1, 9])
    expect(noisy.identityByLabel.has(-1)).toBe(false)
    expect(noisy.identities.filter((identity) => identity < 0)).toHaveLength(2)
    expect(noisy.matched).toBe(3)
  })

  it('Iris 的 150 条样本只有 102 个不同坐标，分组只读原始坐标', () => {
    const payload = datasetById('iris-petal')!.payload
    if (payload.kind !== 'cluster') throw new Error('Iris 应当是聚类数据')
    const groups = groupOverlappingPoints(payload.points)
    expect(groups).toHaveLength(102)
    expect(groups.reduce((sum, group) => sum + group.members.length, 0)).toBe(150)
    // 分组成员仍指回原始坐标，没有抖动偏移
    for (const group of groups) {
      for (const member of group.members) {
        expect(payload.points[member]).toEqual({ x: group.x, y: group.y })
      }
    }
  })

  it('有效簇不足两个或全噪声时轮廓系数不适用，而不是记作 0', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 0.1, y: 0 },
      { x: 0.2, y: 0 },
      { x: 0.9, y: 0 },
      { x: 1, y: 0 },
      { x: 1.1, y: 0 },
    ]
    expect(silhouetteScore(points, [0, 0, 0, 0, 0, 0])).toBeNull()
    expect(silhouetteScore(points, [-1, -1, -1, -1, -1, -1])).toBeNull()
    const score = silhouetteScore(points, [0, 0, 0, 1, 1, 1])
    expect(score).not.toBeNull()
    expect(score!).toBeGreaterThan(0)
  })

  it('全部是噪声时表格显示「轮廓系数不适用」，摘要不写成 0', () => {
    const points = Array.from({ length: 12 }, (_, index) => ({ x: index * 0.5, y: 0.5 }))
    const dataset: BenchmarkDataset = {
      id: 'synthetic-all-noise',
      category: 'clustering',
      name: '全噪声点云（测试）',
      subtitle: '间距远大于 eps，DBSCAN 会把每个点都判成噪声',
      size: '12 条 · 2 维',
      source: '测试内置',
      description: '用于验证轮廓系数不适用的展示规则。',
      goal: '看轮廓系数是否被 0 冒充',
      algorithms: [
        { id: 'dbscan', name: 'DBSCAN', note: '', params: 'eps = 0.07 · minPts = 4' },
        { id: 'kmeans', name: 'K-means', note: '', params: 'k = 3' },
      ],
      payload: { kind: 'cluster', points, truth: points.map(() => -1) },
    }
    const outcome = runBenchmark(dataset, ['dbscan'], 7)
    expect(outcome.rows).toHaveLength(1)
    expect(outcome.rows[0]!.cells[0]).toBe('轮廓系数不适用')
    expect(outcome.rows[0]!.cells[2]).toBe('12')
    // 算不出来就不排名，避免「不适用」被当成一个分数
    expect(outcome.rows[0]!.rank).toBeUndefined()
    expect(outcome.summary).toContain('轮廓系数不适用')
    expect(outcome.notes.some((note) => note.includes('轮廓系数不适用'))).toBe(true)
  })
})

describe('CompareScatter 的结构与交互', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  function mountScatter(data: CompareScatterData): { host: HTMLElement; unmount: () => void } {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(CompareScatter, { data })
    app.mount(host)
    return {
      host,
      unmount: () => {
        app.unmount()
        host.remove()
      },
    }
  }

  function findPanel(host: HTMLElement, name: string): HTMLElement {
    const panel = [...host.querySelectorAll<HTMLElement>('.scatter-panel')].find((item) =>
      item.querySelector('figcaption')?.textContent?.includes(name),
    )
    expect(panel, `找不到 ${name} 面板`).toBeTruthy()
    return panel!
  }

  it('DBSCAN 面板画出 3 个噪声叉号，重叠坐标带外圈与数量标注', async () => {
    const outcome = runBenchmark(datasetById('iris-petal')!, ['kmeans', 'dbscan', 'hierarchical'], 20261202)
    const data = outcome.scatter!
    const { host, unmount } = mountScatter(data)
    await nextTick()

    const dbscan = findPanel(host, 'DBSCAN')
    const noiseGlyphs = [...dbscan.querySelectorAll<SVGGElement>('g.glyph-noise')]
    const noiseSamples = noiseGlyphs.reduce(
      (sum, glyph) => sum + Number(glyph.getAttribute('data-count')),
      0,
    )
    // DBSCAN 在 eps = 0.07 / minPts = 4 下恰好标出 3 个噪声点
    expect(noiseSamples).toBe(3)
    expect(noiseGlyphs.every((glyph) => glyph.getAttribute('data-identity') === '-1')).toBe(true)
    // 噪声用叉号，不用簇的圆/方块
    expect(dbscan.querySelectorAll('.glyph-cross')).toHaveLength(noiseGlyphs.length)

    const groups = groupOverlappingPoints(data.points)
    const multi = groups.filter((group) => group.members.length > 1)
    expect(multi.length).toBeGreaterThan(0)
    const rings = dbscan.querySelectorAll('.overlap-ring')
    expect(rings).toHaveLength(multi.length)

    // 数量标注必须等于该坐标上的样本数：×n 之和能还原「叠掉的样本」
    const counts = [...dbscan.querySelectorAll<SVGTextElement>('.count-label')].map((label) =>
      Number((label.textContent ?? '').replace('×', '').trim()),
    )
    expect(counts).toHaveLength(multi.length)
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(
      150 - (groups.length - multi.length),
    )

    unmount()
  })

  it('悬停标签列出样本 ID，点开后仍能看到编号', async () => {
    const outcome = runBenchmark(datasetById('iris-petal')!, ['kmeans', 'dbscan', 'hierarchical'], 20261202)
    const data = outcome.scatter!
    const { host, unmount } = mountScatter(data)
    await nextTick()

    const dbscan = findPanel(host, 'DBSCAN')
    const titles = [...dbscan.querySelectorAll<SVGTitleElement>('g.glyph > title')].map(
      (title) => title.textContent ?? '',
    )
    const ids = new Set(titles.flatMap((title) => title.match(/#\d+/g) ?? []))
    expect(ids.size).toBe(150)

    const multiTitle = titles.find((title) => (title.match(/#\d+/g) ?? []).length > 1)
    expect(multiTitle, '应当有重叠坐标一次列出多个样本 ID').toBeTruthy()
    expect(multiTitle).toMatch(/花瓣长 .* cm × 花瓣宽 .* cm/)

    const glyph = dbscan.querySelector<SVGGElement>('g.glyph-multi')!
    glyph.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()
    const detail = dbscan.querySelector('.glyph-detail')
    expect(detail).not.toBeNull()
    expect(detail!.textContent).toMatch(/#\d+\D+#\d+/)

    unmount()
  })

  it('抖动只改显示位置：坐标属性与指标都不变，轴标注用原始厘米', async () => {
    const outcome = runBenchmark(datasetById('iris-petal')!, ['kmeans', 'dbscan', 'hierarchical'], 20261202)
    const data = outcome.scatter!
    const before = outcome.rows.map((row) => row.cells.join('/'))
    const { host, unmount } = mountScatter(data)
    await nextTick()

    const raw = data.points[0]!
    const glyphs = [...host.querySelectorAll<SVGGElement>('g.glyph')]
    const index = glyphs.findIndex(
      (glyph) =>
        glyph.getAttribute('data-x') === String(raw.x) &&
        glyph.getAttribute('data-y') === String(raw.y),
    )
    expect(index, '显示位置必须来自原始坐标').toBeGreaterThanOrEqual(0)
    expect(glyphs[index]!.getAttribute('transform')).toBe('translate(0 0)')

    const checkbox = host.querySelector<HTMLInputElement>('.legend-jitter input')!
    checkbox.checked = true
    checkbox.dispatchEvent(new Event('change'))
    await nextTick()

    const jittered = [...host.querySelectorAll<SVGGElement>('g.glyph')][index]!
    expect(jittered.getAttribute('transform')).not.toBe('translate(0 0)')
    expect(jittered.getAttribute('data-x')).toBe(String(raw.x))
    expect(jittered.getAttribute('data-y')).toBe(String(raw.y))
    // 抖动只发生在组件内部，指标与配图前的数值完全一致
    expect(outcome.rows.map((row) => row.cells.join('/'))).toEqual(before)

    // 轴标注原始厘米，并写明除以 7 / 2.6 的标准化方式
    expect(host.textContent).toContain('花瓣长（cm）')
    expect(host.textContent).toContain('花瓣宽（cm）')
    expect(host.textContent).toContain('除以 7 与 2.6')
    expect(host.textContent).toContain('颜色仅为便于阅读，跨算法簇编号无固定含义')

    unmount()
  })

  it('三个面板共用同一套簇身份色与标记', async () => {
    const outcome = runBenchmark(datasetById('iris-petal')!, ['kmeans', 'dbscan', 'hierarchical'], 20261202)
    const { host, unmount } = mountScatter(outcome.scatter!)
    await nextTick()

    const identityOf = (panel: HTMLElement): Map<string, string> =>
      new Map(
        [...panel.querySelectorAll<SVGGElement>('g.glyph')].map((glyph) => {
          const mark = glyph.querySelector('.glyph-mark')
          return [
            glyph.getAttribute('data-identity')!,
            mark?.getAttribute('fill') ?? mark?.getAttribute('stroke') ?? '',
          ]
        }),
      )

    const kmeans = findPanel(host, 'K-means')
    const dbscan = findPanel(host, 'DBSCAN')
    const hierarchical = findPanel(host, '层次聚类')
    const reference = identityOf(kmeans)
    expect(new Set(reference.keys())).toEqual(new Set(['0', '1', '2']))

    // 噪声的 data-identity 是 -1，不参与簇身份对齐
    const clusterIds = (panel: HTMLElement): Set<string> =>
      new Set([...identityOf(panel).keys()].filter((identity) => identity !== '-1'))
    const dbscanIds = clusterIds(dbscan)
    const hierarchicalIds = clusterIds(hierarchical)
    expect(dbscanIds.size).toBe(2)
    expect(hierarchicalIds.size).toBe(3)
    // 对齐到同一身份的簇必须共用同一个颜色与标记
    for (const panel of [dbscan, hierarchical]) {
      for (const [identity, color] of identityOf(panel)) {
        if (!reference.has(identity)) continue
        expect(color, `身份 ${identity} 应使用同一颜色`).toBe(reference.get(identity))
      }
    }
    const shared = [...new Set([...dbscanIds, ...hierarchicalIds])].filter((id) =>
      reference.has(id),
    )
    expect(shared.length, '两个算法的簇应当对齐到参考算法的身份').toBeGreaterThanOrEqual(2)

    unmount()
  })
})

describe('对比图的显式横坐标', () => {
  const cases = [
    { id: 'tsp-14', ids: ['aco', 'ga', 'sa', 'baseline'] },
    { id: 'supplier-mcdm', ids: ['entropy-topsis', 'equal-topsis', 'ahp-topsis', 'fuzzy'] },
    { id: 'iris-petal', ids: ['kmeans', 'dbscan', 'hierarchical'] },
    { id: 'sales-60', ids: ['naive', 'mean', 'drift', 'holt', 'ols-trend'] },
  ] as const

  it('四类数据的每条曲线与真值都带等长的 x', () => {
    for (const item of cases) {
      const chart = runBenchmark(datasetById(item.id)!, [...item.ids], 20261202).chart
      expect(chart, `${item.id} 缺少对比图`).toBeDefined()
      expect(chart!.series.length, item.id).toBeGreaterThan(0)
      for (const serie of chart!.series) {
        expect(serie.x, `${item.id} / ${serie.name} 缺少显式横坐标`).toBeDefined()
        expect(serie.x!.length, `${item.id} / ${serie.name} 的 x 与 points 不等长`).toBe(
          serie.points.length,
        )
        expect(serie.x!.every((value) => Number.isFinite(value))).toBe(true)
      }
      if (chart!.guide) {
        expect(chart!.guide.x, `${item.id} 的真实值缺少横坐标`).toBeDefined()
        expect(chart!.guide.x!.length).toBe(chart!.guide.points.length)
      }
    }
  })

  it('优化曲线按累计评估次数定位：严格递增且保留各自真实预算', () => {
    const chart = runBenchmark(datasetById('tsp-14')!, ['aco', 'ga', 'sa'], 20261202).chart!
    for (const serie of chart.series) {
      const xs = serie.x!
      expect(xs[0], `${serie.name} 应从 0 次评估开始`).toBe(0)
      for (let index = 1; index < xs.length; index++) {
        expect(xs[index]!, `${serie.name} 的 x 必须严格递增`).toBeGreaterThan(xs[index - 1]!)
      }
    }
    const byName = new Map(chart.series.map((serie) => [serie.name, serie]))
    // ACO 24 只蚂蚁 × 90 代、GA 60 个体 × 90 代、SA 6000 步
    expect(byName.get('蚁群算法')!.x![byName.get('蚁群算法')!.x!.length - 1]).toBe(2160)
    expect(byName.get('遗传算法')!.x![byName.get('遗传算法')!.x!.length - 1]).toBe(5400)
    expect(byName.get('模拟退火')!.x![byName.get('模拟退火')!.x!.length - 1]).toBe(6000)
    // 采样密度不同：长度不同是真实预算差异，不能按数组长度对齐
    expect(byName.get('模拟退火')!.x!.length).not.toBe(byName.get('蚁群算法')!.x!.length)
  })

  it('预测图与真实值共用原始期号，覆盖留出段的完整时间轴', () => {
    const dataset = datasetById('sales-60')!
    const payload = dataset.payload
    if (payload.kind !== 'series') throw new Error('sales-60 必须是序列数据')
    const chart = runBenchmark(
      dataset,
      ['naive', 'mean', 'drift', 'holt', 'ols-trend'],
      20261202,
    ).chart!
    const start = payload.values.length - payload.horizon + 1
    const expected = Array.from({ length: payload.horizon }, (_, index) => start + index)
    expect(chart.guide!.x).toEqual(expected)
    for (const serie of chart.series) {
      expect(serie.x).toEqual(expected)
      expect(serie.points).toHaveLength(payload.horizon)
    }
  })

  it('评价与聚类没有自然顺序：x 用方法序号与样本序号', () => {
    const evaluation = runBenchmark(
      datasetById('supplier-mcdm')!,
      ['entropy-topsis', 'equal-topsis', 'ahp-topsis', 'fuzzy'],
      7,
    ).chart!
    expect(evaluation.xLabel).toBe('方法序号')
    expect(evaluation.series[0]!.x).toEqual([1, 2, 3, 4])
    for (const serie of evaluation.series) expect(serie.points).toHaveLength(4)

    const payload = datasetById('iris-petal')!.payload
    if (payload.kind !== 'cluster') throw new Error('iris-petal 必须是聚类数据')
    const sampleXs = Array.from({ length: payload.points.length }, (_, index) => index + 1)
    const clustering = runBenchmark(
      datasetById('iris-petal')!,
      ['kmeans', 'dbscan', 'hierarchical'],
      20261202,
    ).chart!
    expect(clustering.xLabel).toBe('样本序号')
    for (const serie of clustering.series) {
      expect(serie.x).toEqual(sampleXs)
      expect(serie.points).toHaveLength(sampleXs.length)
    }
  })

  it('缺测点保留横坐标、用非有限值断开，不拉成直线', () => {
    const chart = runBenchmark(datasetById('iris-petal')!, ['kmeans', 'dbscan'], 20261202).chart!
    const dbscan = chart.series.find((serie) => serie.name === 'DBSCAN')!
    const gaps = dbscan.points
      .map((value, index) => ({ value, index }))
      .filter((item) => !Number.isFinite(item.value))
    expect(gaps.length, 'DBSCAN 的噪声点应当记成缺测').toBeGreaterThan(0)
    for (const gap of gaps) expect(dbscan.x![gap.index]).toBe(gap.index + 1)
  })
})
