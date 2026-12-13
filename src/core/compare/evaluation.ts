import { ahpWeights, entropyWeights, fuzzyEvaluate, topsis } from '@/algorithms/evaluation'
import type { BenchmarkDataset, McdmPayload } from '@/data/benchmarks'
import type { CompareOutcome, CompareRow } from './types'
import { ROW_COLORS } from './optimization'

interface MethodRun {
  id: string
  name: string
  top: string
  ranking: number[]
  weightLabel: string
}

/** 名次数组的斯皮尔曼秩相关：完全一致为 1，完全相反接近 -1 */
function spearman(a: number[], b: number[]): number {
  const n = a.length
  if (n < 2) return 1
  let sum = 0
  for (let i = 0; i < n; i++) sum += (a[i]! - b[i]!) ** 2
  return 1 - (6 * sum) / (n * (n * n - 1))
}

function rankOf(ranking: number[]): number[] {
  const ranks = new Array<number>(ranking.length).fill(0)
  ranking.forEach((alternative, position) => {
    ranks[alternative] = position
  })
  return ranks
}

function minMaxScores(payload: McdmPayload): number[][] {
  const { matrix, directions } = payload
  const columns = matrix[0]?.length ?? 0
  const lows = new Array<number>(columns).fill(Infinity)
  const highs = new Array<number>(columns).fill(-Infinity)
  for (const row of matrix) {
    for (let c = 0; c < columns; c++) {
      lows[c] = Math.min(lows[c]!, row[c]!)
      highs[c] = Math.max(highs[c]!, row[c]!)
    }
  }
  return matrix.map((row) =>
    row.map((value, c) => {
      const span = highs[c]! - lows[c]!
      const ratio = span > 0 ? (value - lows[c]!) / span : 0.5
      return (directions[c]! >= 0 ? ratio : 1 - ratio) * 100
    }),
  )
}

export function runEvaluation(
  dataset: BenchmarkDataset,
  algorithmIds: string[],
): CompareOutcome {
  const payload = dataset.payload as McdmPayload
  const { matrix, directions, alternatives, criteria } = payload
  const entropy = entropyWeights(matrix, directions)
  const equalWeights = new Array<number>(criteria.length).fill(1 / criteria.length)
  const ahp = ahpWeights(payload.ahp)
  const scores = minMaxScores(payload)

  const methods: MethodRun[] = []
  for (const id of algorithmIds) {
    if (id === 'entropy-topsis') {
      const result = topsis(matrix, entropy.weights, directions)
      methods.push({
        id,
        name: '熵权 + TOPSIS',
        top: alternatives[result.ranking[0]!] ?? '',
        ranking: result.ranking,
        weightLabel: '数据离散度',
      })
    } else if (id === 'equal-topsis') {
      const result = topsis(matrix, equalWeights, directions)
      methods.push({
        id,
        name: '等权 TOPSIS',
        top: alternatives[result.ranking[0]!] ?? '',
        ranking: result.ranking,
        weightLabel: '各指标等权',
      })
    } else if (id === 'ahp-topsis') {
      const result = topsis(matrix, ahp.weights, directions)
      methods.push({
        id,
        name: 'AHP + TOPSIS',
        top: alternatives[result.ranking[0]!] ?? '',
        ranking: result.ranking,
        weightLabel: `判断矩阵 · CR=${ahp.cr.toFixed(3)}`,
      })
    } else if (id === 'fuzzy') {
      const scored = scores.map((row) => ({
        index: row,
        result: fuzzyEvaluate(row, entropy.weights),
      }))
      const ranking = [...scored]
        .sort((a, b) => b.result.score - a.result.score)
        .map((item) => scored.indexOf(item))
      methods.push({
        id,
        name: '模糊综合评价',
        top: alternatives[ranking[0]!] ?? '',
        ranking,
        weightLabel: `5 级隶属度 · 熵权`,
      })
    }
  }

  const baseline = methods.find((method) => method.id === 'entropy-topsis') ?? methods[0]
  const baselineRanks = baseline ? rankOf(baseline.ranking) : []
  const baselineLabel = !baseline
    ? '与基准 ρ'
    : baseline.id === 'entropy-topsis'
      ? '与熵权版 ρ'
      : baseline.id === 'equal-topsis'
        ? '与等权版 ρ'
        : baseline.id === 'ahp-topsis'
          ? '与 AHP 版 ρ'
          : '与模糊版 ρ'

  const rows: CompareRow[] = methods.map((method, index) => ({
    id: method.id,
    name: method.name,
    colorVar: ROW_COLORS[index % ROW_COLORS.length]!,
    cells: [
      method.top,
      method.weightLabel,
      method.ranking.map((item) => alternatives[item]).join(' › '),
      baseline && method.id !== baseline.id
        ? spearman(baselineRanks, rankOf(method.ranking)).toFixed(2)
        : '基准',
    ],
  }))

  const byTop = new Map<string, string[]>()
  for (const method of methods) {
    const list = byTop.get(method.top) ?? []
    list.push(method.name)
    byTop.set(method.top, list)
  }
  const tops = [...byTop.entries()]
  const summary =
    tops.length === 0
      ? '请选择至少两个评价方法。'
      : tops.length === 1
        ? `${methods.length} 种方法都把 ${tops[0]![0]} 排在首位，说明这个首选对赋权方式不敏感。`
        : `同一份决策矩阵，${methods.length} 种方法给出 ${tops.length} 个不同的首选：${tops
            .map(([top, names]) => `${top}（${names.join('、')}）`)
            .join('；')}。排序差异见下表。`

  const notes = [
    `成本型指标（价格、售后响应）已按方向反向处理；效益型指标越大越好。`,
    `AHP 判断矩阵一致性比率 CR = ${ahp.cr.toFixed(3)}${ahp.cr < 0.1 ? '，通过一致性检验。' : '，超过 0.1，结果仅作参考。'}`,
    '熵权完全由数据离散度决定；AHP 注入的是决策偏好；等权是没有先验的对照。排序差异本身就是结论的一部分。',
  ]
  if (entropy.degenerate) notes.push('熵权退化为等权：各指标差异系数之和为 0。')

  /**
   * 评价方法之间没有自然顺序：横坐标只是本次所选方法的序号，
   * 每条曲线是一个方案在这些方法下的名次（1 = 首选），名次越小越好。
   */
  const methodXs = methods.map((_, index) => index + 1)
  const ranksByMethod = methods.map((method) => rankOf(method.ranking))
  const series = alternatives
    .map((name, index) => ({ name, index }))
    .filter((item) => ranksByMethod.every((ranks) => Number.isFinite(ranks[item.index])))
    .map((item) => ({
      name: item.name,
      colorVar: ROW_COLORS[item.index % ROW_COLORS.length]!,
      points: ranksByMethod.map((ranks) => ranks[item.index]! + 1),
      x: methodXs,
    }))
  if (methods.length > 0) {
    notes.push(
      `名次图的横坐标是本次所选方法的序号（${methods
        .map((method, index) => `${index + 1} = ${method.name}`)
        .join('、')}），纵轴是该方案在这些方法下的名次，1 表示被排在首位。`,
    )
  }

  return {
    summary,
    columns: ['首选方案', '权重来源', '完整排序', baselineLabel],
    rows,
    chart: series.length > 0 ? { xLabel: '方法序号', yLabel: '名次', series } : undefined,
    notes,
  }
}
