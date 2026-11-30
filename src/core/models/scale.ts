export interface Scaler {
  means: number[]
  sds: number[]
  transform(row: number[]): number[]
}

/** 用训练集的均值与标准差做标准化；标准差为 0 的列按 1 处理 */
export function fitScaler(x: number[][]): Scaler {
  const p = x[0]?.length ?? 0
  const means = new Array<number>(p).fill(0)
  const sds = new Array<number>(p).fill(1)
  const n = x.length
  if (n === 0) {
    return { means, sds, transform: (row) => row.slice() }
  }

  for (let j = 0; j < p; j++) {
    let sum = 0
    for (const row of x) sum += row[j] ?? 0
    means[j] = sum / n
  }

  for (let j = 0; j < p; j++) {
    let sum = 0
    for (const row of x) sum += ((row[j] ?? 0) - means[j]!) ** 2
    const value = Math.sqrt(sum / Math.max(1, n - 1))
    sds[j] = value > 1e-12 ? value : 1
  }

  return {
    means,
    sds,
    transform: (row) => row.map((value, j) => (value - means[j]!) / sds[j]!),
  }
}
