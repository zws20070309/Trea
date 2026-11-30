import { lstsq } from '@/core/math/matrix'
import { mean } from '@/core/math/stats'
import type { Predictor } from '@/core/types'
import { fitScaler } from './scale'

/**
 * 岭回归：标准化后用增广最小二乘求解，λ 越大收缩越强。
 * λ→0 时与 OLS 等价（数值上受 QR 精度限制）。
 */
export function fitRidge(x: number[][], y: number[], lambda: number): Predictor {
  const scaler = fitScaler(x)
  const z = x.map(scaler.transform)
  const ybar = mean(y)
  const centered = y.map((value) => value - ybar)

  const p = z[0]?.length ?? 0
  const rootLambda = Math.sqrt(Math.max(0, lambda))

  const design = z.slice()
  const target = centered.slice()
  for (let j = 0; j < p; j++) {
    const row = new Array<number>(p).fill(0)
    row[j] = rootLambda
    design.push(row)
    target.push(0)
  }

  const beta = lstsq(design, target)
  if (!beta) {
    throw new Error('岭回归求解失败：λ 过大或特征矩阵退化')
  }

  return {
    predict: (row) => {
      const scaled = scaler.transform(row)
      let value = ybar
      for (let j = 0; j < scaled.length; j++) value += beta[j]! * scaled[j]!
      return value
    },
  }
}
