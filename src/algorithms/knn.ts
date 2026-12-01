export interface LabeledPoint {
  x: number
  y: number
  label: number
}

export interface KnnResult {
  neighbors: number[]
  distances: number[]
  votes: number[]
  prediction: number
}

export function knnClassify(
  points: LabeledPoint[],
  query: { x: number; y: number },
  k: number,
): KnnResult {
  const distances = points.map((point) =>
    Math.hypot(point.x - query.x, point.y - query.y),
  )
  const order = distances
    .map((value, index) => ({ value, index }))
    .sort((a, b) => a.value - b.value)
  const take = Math.max(1, Math.min(k, order.length))
  const neighbors = order.slice(0, take).map((item) => item.index)
  const votes = [0, 0]
  for (const index of neighbors) votes[points[index]!.label]!++
  const prediction = votes[0]! >= votes[1]! ? 0 : 1
  return {
    neighbors,
    distances: neighbors.map((index) => distances[index]!),
    votes,
    prediction,
  }
}

export function makeLabeledPoints(seed: number): LabeledPoint[] {
  const points: LabeledPoint[] = []
  let state = seed >>> 0
  const random = (): number => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
  const centers = [
    { x: 0.28, y: 0.32, label: 0 },
    { x: 0.7, y: 0.66, label: 1 },
  ]
  for (const center of centers) {
    for (let index = 0; index < 26; index++) {
      points.push({
        x: Math.max(0.04, Math.min(0.96, center.x + (random() * 2 - 1) * 0.16)),
        y: Math.max(0.04, Math.min(0.96, center.y + (random() * 2 - 1) * 0.16)),
        label: center.label,
      })
    }
  }
  return points
}
