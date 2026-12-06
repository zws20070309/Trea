import type { Predictor } from '@/core/types'

type Node =
  | { kind: 'leaf'; value: number }
  | { kind: 'split'; feature: number; threshold: number; left: Node; right: Node }

function build(
  x: number[][],
  y: number[],
  rows: number[],
  depth: number,
  maxDepth: number,
  minLeaf: number,
): Node {
  const count = rows.length
  let sum = 0
  let sumSquares = 0
  for (const index of rows) {
    const value = y[index]!
    sum += value
    sumSquares += value * value
  }

  if (count < 2 * minLeaf || depth >= maxDepth) {
    return { kind: 'leaf', value: sum / count }
  }

  const baseSse = sumSquares - (sum * sum) / count
  let bestGain = 1e-12
  let bestFeature = -1
  let bestThreshold = 0

  const featureCount = x[0]?.length ?? 0
  for (let feature = 0; feature < featureCount; feature++) {
    const sorted = [...rows].sort((a, b) => x[a]![feature]! - x[b]![feature]!)
    let leftSum = 0
    let leftSquares = 0

    for (let position = 0; position < count - 1; position++) {
      const index = sorted[position]!
      const value = y[index]!
      leftSum += value
      leftSquares += value * value

      const leftCount = position + 1
      const rightCount = count - leftCount
      if (leftCount < minLeaf || rightCount < minLeaf) continue

      const leftValue = x[index]![feature]!
      const rightValue = x[sorted[position + 1]!]![feature]!
      if (leftValue === rightValue) continue

      const leftSse = leftSquares - (leftSum * leftSum) / leftCount
      const rightSse =
        sumSquares - leftSquares - ((sum - leftSum) * (sum - leftSum)) / rightCount
      const gain = baseSse - leftSse - rightSse

      if (gain > bestGain) {
        bestGain = gain
        bestFeature = feature
        bestThreshold = (leftValue + rightValue) / 2
      }
    }
  }

  if (bestFeature < 0) return { kind: 'leaf', value: sum / count }

  const leftRows: number[] = []
  const rightRows: number[] = []
  for (const index of rows) {
    if (x[index]![bestFeature]! <= bestThreshold) leftRows.push(index)
    else rightRows.push(index)
  }

  if (leftRows.length === 0 || rightRows.length === 0) {
    return { kind: 'leaf', value: sum / count }
  }

  return {
    kind: 'split',
    feature: bestFeature,
    threshold: bestThreshold,
    left: build(x, y, leftRows, depth + 1, maxDepth, minLeaf),
    right: build(x, y, rightRows, depth + 1, maxDepth, minLeaf),
  }
}

function walk(node: Node, row: number[]): number {
  if (node.kind === 'leaf') return node.value
  return (row[node.feature] ?? 0) <= node.threshold
    ? walk(node.left, row)
    : walk(node.right, row)
}

export function fitTree(
  x: number[][],
  y: number[],
  maxDepth: number,
  minLeaf: number,
): Predictor {
  const rows = x.map((_, index) => index)
  const leaf = Math.max(2, Math.floor(minLeaf))
  const root = build(x, y, rows, 0, Math.max(0, maxDepth), leaf)
  return { predict: (row) => walk(root, row) }
}
