import { mulberry32 } from '@/core/math/prng'
import { invert } from '@/core/math/matrix'

export interface LabeledPoint {
  x: number
  y: number
  label: 0 | 1
}

export function makeTwoClassData(
  separation = 0.8,
  count = 60,
  seed = 20261216,
): LabeledPoint[] {
  const random = mulberry32(seed)
  const points: LabeledPoint[] = []
  for (let index = 0; index < count; index++) {
    const label = index % 2 === 0 ? 0 : 1
    const baseX = label === 0 ? 0.3 : 0.5 + separation * 0.22
    const baseY = label === 0 ? 0.32 : 0.45 + separation * 0.16
    const noiseX = (random() - 0.5) * 0.24
    const noiseY = (random() - 0.5) * 0.24
    points.push({
      x: Math.max(0.03, Math.min(0.97, baseX + noiseX)),
      y: Math.max(0.03, Math.min(0.97, baseY + noiseY)),
      label,
    })
  }
  return points
}

export interface FisherResult {
  direction: { x: number; y: number }
  mean0: { x: number; y: number }
  mean1: { x: number; y: number }
  threshold: number
  projected0: number[]
  projected1: number[]
  accuracy: number
  /** 类内散度矩阵是否接近奇异 */
  degenerate: boolean
  scatterDeterminant: number
}

/**
 * Fisher 线性判别：w ∝ S_w⁻¹(μ₁ − μ₀)，
 * 把二维样本投影到一维后取两类投影均值的中点作为阈值。
 */
export function fisherDiscriminant(points: LabeledPoint[]): FisherResult {
  const class0 = points.filter((point) => point.label === 0)
  const class1 = points.filter((point) => point.label === 1)
  const mean0 = meanOf(class0)
  const mean1 = meanOf(class1)

  const scatter = [
    [0, 0],
    [0, 0],
  ]
  for (const point of [...class0, ...class1]) {
    const mean = point.label === 0 ? mean0 : mean1
    const dx = point.x - mean.x
    const dy = point.y - mean.y
    scatter[0]![0]! += dx * dx
    scatter[0]![1]! += dx * dy
    scatter[1]![0]! += dx * dy
    scatter[1]![1]! += dy * dy
  }

  const determinant = scatter[0]![0]! * scatter[1]![1]! - scatter[0]![1]! * scatter[1]![0]!
  const inverted = invert(scatter)
  const degenerate = !inverted || Math.abs(determinant) < 1e-10
  // 退化时不能声称用了 S_w⁻¹；回退到「沿均值差方向」，并在界面里说明
  const inverse = inverted ?? [
    [1, 0],
    [0, 1],
  ]
  const diffX = mean1.x - mean0.x
  const diffY = mean1.y - mean0.y
  let wx = inverse[0]![0]! * diffX + inverse[0]![1]! * diffY
  let wy = inverse[1]![0]! * diffX + inverse[1]![1]! * diffY
  const norm = Math.hypot(wx, wy)
  if (norm > 1e-12) {
    wx /= norm
    wy /= norm
  } else {
    wx = 1
    wy = 0
  }

  const projected0 = class0.map((point) => (point.x - mean0.x) * wx + (point.y - mean0.y) * wy)
  const projected1 = class1.map((point) => (point.x - mean0.x) * wx + (point.y - mean0.y) * wy)
  const center0 = projected0.reduce((sum, value) => sum + value, 0) / Math.max(1, projected0.length)
  const center1 = projected1.reduce((sum, value) => sum + value, 0) / Math.max(1, projected1.length)
  const threshold = (center0 + center1) / 2

  let correct = 0
  for (const point of points) {
    const projection = (point.x - mean0.x) * wx + (point.y - mean0.y) * wy
    const predicted = projection >= threshold ? 1 : 0
    if (predicted === point.label) correct++
  }

  return {
    direction: { x: wx, y: wy },
    mean0,
    mean1,
    threshold,
    projected0,
    projected1,
    accuracy: correct / Math.max(1, points.length),
    degenerate,
    scatterDeterminant: determinant,
  }
}

function meanOf(points: LabeledPoint[]): { x: number; y: number } {
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / Math.max(1, points.length),
    y: points.reduce((sum, point) => sum + point.y, 0) / Math.max(1, points.length),
  }
}
