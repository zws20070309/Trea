export interface VariationalPoint {
  x: number
  y: number
}

/**
 * 最速降线（Brachistochrone）：从 (0,0) 滑到 (endX,endY) 的摆线解。
 * x = a(θ − sinθ)，y = a(1 − cosθ)；用二分法解出终点对应的 θ。
 */
export function brachistochroneCurve(
  endY = 1,
  endX = 1,
  samples = 96,
): VariationalPoint[] {
  const target = Math.max(0.65, endY / Math.max(1e-9, endX))
  let low = 1e-4
  let high = Math.PI
  for (let iteration = 0; iteration < 80; iteration++) {
    const mid = (low + high) / 2
    const ratio = (1 - Math.cos(mid)) / Math.max(1e-12, mid - Math.sin(mid))
    if (ratio > target) low = mid
    else high = mid
  }
  const theta = (low + high) / 2
  const scale = endX / Math.max(1e-12, theta - Math.sin(theta))

  const points: VariationalPoint[] = []
  for (let index = 0; index <= samples; index++) {
    const angle = (theta * index) / samples
    points.push({
      x: scale * (angle - Math.sin(angle)),
      y: scale * (1 - Math.cos(angle)),
    })
  }
  return points
}

export function straightLineCurve(endY = 1, endX = 1, samples = 32): VariationalPoint[] {
  return Array.from({ length: samples + 1 }, (_, index) => ({
    x: (endX * index) / samples,
    y: (endY * index) / samples,
  }))
}

/**
 * 沿折线逐段累加下滑时间，返回与 points 对齐的累计时间：
 * 第 k 项是「从起点走到第 k 个点」共用掉的时间，用来按同一时钟推进小球。
 * 每一小段的 y 按线性变化，对 1/√y 做解析积分，避免起点 y=0 附近用中点近似带来的系统偏差。
 */
export function cumulativeTravelTimes(
  points: VariationalPoint[],
  gravity = 9.8,
): number[] {
  const cumulative = [0]
  let total = 0
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1]!
    const current = points[index]!
    const distance = Math.hypot(current.x - previous.x, current.y - previous.y)
    const y0 = Math.max(0, previous.y)
    const y1 = Math.max(0, current.y)
    const delta = y1 - y0
    if (Math.abs(delta) < 1e-12) {
      total += distance / Math.sqrt(2 * gravity * Math.max(1e-9, (y0 + y1) / 2))
    } else {
      total +=
        (distance / (Math.sqrt(2 * gravity) * delta)) * 2 * (Math.sqrt(y1) - Math.sqrt(y0))
    }
    cumulative.push(total)
  }
  return cumulative
}

export function travelTime(points: VariationalPoint[], gravity = 9.8): number {
  const cumulative = cumulativeTravelTimes(points, gravity)
  return cumulative[cumulative.length - 1] ?? 0
}
