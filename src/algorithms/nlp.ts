export interface NlpPoint {
  x: number
  y: number
  value: number
}

/** 一个光滑的二次目标：等值线是椭圆，便于观察迭代方向与步长 */
export function nlpObjective(x: number, y: number): number {
  return (x - 2) ** 2 + 2 * (y - 1) ** 2
}

export function nlpGradient(x: number, y: number): [number, number] {
  return [2 * (x - 2), 4 * (y - 1)]
}

/**
 * 固定步长的梯度下降：x_{k+1} = x_k − α∇f(x_k)。
 * 返回每一步的位置、目标值与梯度，供动画逐帧回放。
 */
export function gradientDescentPath(
  start: { x: number; y: number } = { x: -2.4, y: 2.6 },
  stepSize = 0.18,
  iterations = 42,
): NlpPoint[] {
  const points: NlpPoint[] = []
  let x = start.x
  let y = start.y
  for (let index = 0; index <= iterations; index++) {
    const [gx, gy] = nlpGradient(x, y)
    points.push({ x, y, value: nlpObjective(x, y) })
    x -= stepSize * gx
    y -= stepSize * gy
  }
  return points
}
