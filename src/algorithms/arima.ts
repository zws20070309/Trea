import { mulberry32 } from '@/core/math/prng'

export interface ArimaSeries {
  /** 原始非平稳序列 */
  values: number[]
  /** 一阶差分后的平稳序列 */
  differences: number[]
  /** 差分序列的自相关函数，下标即滞后阶数 */
  acf: number[]
}

function gaussian(random: () => number): number {
  const u = Math.max(1e-9, random())
  const v = Math.max(1e-9, random())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

export function firstDifference(values: number[]): number[] {
  const result: number[] = []
  for (let index = 1; index < values.length; index++) {
    result.push(values[index]! - values[index - 1]!)
  }
  return result
}

/** 样本自相关：lag=0 恒为 1，滞后越大通常越接近 0 */
export function autocorrelation(series: number[], maxLag = 8): number[] {
  const mean = series.reduce((sum, value) => sum + value, 0) / Math.max(1, series.length)
  let denominator = 0
  for (const value of series) denominator += (value - mean) ** 2
  const result: number[] = []
  for (let lag = 0; lag <= maxLag; lag++) {
    let numerator = 0
    for (let index = lag; index < series.length; index++) {
      numerator += (series[index]! - mean) * (series[index - lag]! - mean)
    }
    result.push(denominator > 1e-12 ? numerator / denominator : lag === 0 ? 1 : 0)
  }
  return result
}

/**
 * 用 ARMA(1,1) 生成平稳扰动，再积分成带趋势的非平稳序列（d=1）。
 * 生成器内部有一个不可见的初值，但对外只暴露 48 个观测；
 * `differences` 一律取这 48 个观测的一阶差分（47 个），与预测时使用的差分完全一致。
 */
export function makeArimaSeries(
  count = 48,
  phi = 0.6,
  theta = 0.3,
  drift = 0.15,
  seed = 20261217,
): ArimaSeries {
  const random = mulberry32(seed)
  const stationary: number[] = []
  let previousNoise = 0
  let previousValue = 0
  for (let index = 0; index < count; index++) {
    const noise = gaussian(random)
    const value = phi * previousValue + noise + theta * previousNoise
    stationary.push(value)
    previousNoise = noise
    previousValue = value
  }

  const values: number[] = []
  let level = 24
  for (let index = 0; index < count; index++) {
    level += drift + stationary[index]!
    values.push(level)
  }
  // 只保留可观测的差分：48 个观测 → 47 个一阶差分
  const differences = firstDifference(values)

  return {
    values,
    differences,
    acf: autocorrelation(differences, 8),
  }
}

export interface ArimaForecast {
  /** 未来 h 步的点预测 */
  forecast: number[]
  /** 随步长扩大的示意带半宽（按 1.96·σ̂·√h 计算，不是正式的 95% 预测区间） */
  band: number[]
  /** 残差标准差 */
  residualStd: number
  /** 用于检验的一步残差（与 differences 等长） */
  residuals: number[]
  /** 残差自相关，用来和差分 ACF 分开标注 */
  residualAcf: number[]
}

/**
 * 固定 ARIMA(1,1,1)：先差分并中心化，重建残差，
 * 再逐期递推 z_{n+h}=φz_{n+h-1}+θε_{n+h-1}，最后累加回原尺度。
 */
export function arimaForecast(
  values: number[],
  phi: number,
  theta: number,
  horizon: number,
): ArimaForecast {
  const differences = firstDifference(values)
  const mean = differences.reduce((sum, value) => sum + value, 0) / Math.max(1, differences.length)
  const centered = differences.map((value) => value - mean)

  const residuals: number[] = []
  for (let index = 0; index < centered.length; index++) {
    const previousCentered = index > 0 ? centered[index - 1]! : 0
    const previousResidual = index > 0 ? residuals[index - 1]! : 0
    const prediction = phi * previousCentered + theta * previousResidual
    residuals.push(centered[index]! - prediction)
  }

  let previousCentered = centered[centered.length - 1] ?? 0
  let previousResidual = residuals[residuals.length - 1] ?? 0
  let level = values[values.length - 1] ?? 0
  const forecast: number[] = []
  const band: number[] = []

  const residualStd = Math.sqrt(
    residuals.reduce((sum, value) => sum + value * value, 0) / Math.max(1, residuals.length),
  )

  for (let step = 1; step <= horizon; step++) {
    const nextCentered = phi * previousCentered + theta * previousResidual
    level += mean + nextCentered
    forecast.push(level)
    band.push(1.96 * residualStd * Math.sqrt(step))
    previousCentered = nextCentered
    previousResidual = 0
  }

  return { forecast, band, residualStd, residuals, residualAcf: autocorrelation(residuals, 8) }
}