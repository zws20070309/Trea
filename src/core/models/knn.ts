import type { Predictor } from '@/core/types'
import { fitScaler } from './scale'

/** 训练点超过该值时按等距抽样，控制浏览器内计算量 */
export const KNN_MAX_TRAIN = 1000

export function fitKnn(x: number[][], y: number[], k: number): Predictor {
  const scaler = fitScaler(x)
  const stride = Math.max(1, Math.ceil(x.length / KNN_MAX_TRAIN))

  const points: number[][] = []
  const values: number[] = []
  for (let i = 0; i < x.length; i += stride) {
    points.push(scaler.transform(x[i]!))
    values.push(y[i]!)
  }

  const neighbours = Math.max(1, Math.min(k, points.length))

  return {
    predict: (row) => {
      const query = scaler.transform(row)
      const best: { distance: number; value: number }[] = []

      for (let i = 0; i < points.length; i++) {
        const point = points[i]!
        let distance = 0
        for (let j = 0; j < query.length; j++) {
          const diff = query[j]! - (point[j] ?? 0)
          distance += diff * diff
        }

        if (best.length < neighbours) {
          best.push({ distance, value: values[i]! })
          if (best.length === neighbours) best.sort((a, b) => a.distance - b.distance)
        } else if (distance < best[neighbours - 1]!.distance) {
          best[neighbours - 1] = { distance, value: values[i]! }
          best.sort((a, b) => a.distance - b.distance)
        }
      }

      let sum = 0
      for (const item of best) sum += item.value
      return sum / best.length
    },
  }
}
