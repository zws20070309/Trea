export interface AnovaGroup {
  label: string
  values: number[]
}

export interface AnovaResult {
  grandMean: number
  sst: number
  ssa: number
  sse: number
  dfA: number
  dfE: number
  msA: number
  msE: number
  f: number
  eta2: number
}

/** 单因素方差分析：总平方和 = 组间平方和 + 组内平方和 */
export function oneWayAnova(groups: AnovaGroup[]): AnovaResult {
  const all = groups.flatMap((group) => group.values)
  const grandMean = all.reduce((sum, value) => sum + value, 0) / Math.max(1, all.length)
  let sst = 0
  for (const value of all) sst += (value - grandMean) ** 2

  let ssa = 0
  let sse = 0
  for (const group of groups) {
    const mean =
      group.values.reduce((sum, value) => sum + value, 0) / Math.max(1, group.values.length)
    ssa += group.values.length * (mean - grandMean) ** 2
    for (const value of group.values) sse += (value - mean) ** 2
  }

  const dfA = groups.length - 1
  const dfE = all.length - groups.length
  const msA = dfA > 0 ? ssa / dfA : 0
  const msE = dfE > 0 ? sse / dfE : 0
  return {
    grandMean,
    sst,
    ssa,
    sse,
    dfA,
    dfE,
    msA,
    msE,
    f: msE > 0 ? msA / msE : Infinity,
    eta2: sst > 0 ? ssa / sst : 0,
  }
}

const withinPattern = [-3.2, -1.1, 0.4, 2.8, -2.4, 1.6, -0.6, 2.5]
const labels = ['A 班', 'B 班', 'C 班']
const centers = [-9, 0, 9]

/** effect 控制组间均值差异，组内波动保持不变 */
export function makeAnovaGroups(effect: number): AnovaGroup[] {
  const base = 68
  return labels.map((label, groupIndex) => ({
    label,
    values: withinPattern.map(
      (noise, index) => base + centers[groupIndex]! * effect + noise + ((index % 3) - 1) * 0.4,
    ),
  }))
}
