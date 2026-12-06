import { mulberry32 } from '@/core/math/prng'

export interface OlsResult {
  slope: number
  intercept: number
  r2: number
  rmse: number
  sse: number
  residuals: number[]
}

export function simpleOls(x: number[], y: number[]): OlsResult {
  const n = Math.min(x.length, y.length)
  const meanX = x.slice(0, n).reduce((sum, value) => sum + value, 0) / Math.max(1, n)
  const meanY = y.slice(0, n).reduce((sum, value) => sum + value, 0) / Math.max(1, n)
  let numerator = 0
  let denominator = 0
  for (let index = 0; index < n; index++) {
    numerator += (x[index]! - meanX) * (y[index]! - meanY)
    denominator += (x[index]! - meanX) ** 2
  }
  const slope = denominator > 0 ? numerator / denominator : 0
  const intercept = meanY - slope * meanX
  const residuals = y.slice(0, n).map((value, index) => value - (intercept + slope * x[index]!))
  const sse = residuals.reduce((sum, value) => sum + value * value, 0)
  const total = y.slice(0, n).reduce((sum, value) => sum + (value - meanY) ** 2, 0)
  return {
    slope,
    intercept,
    r2: total > 0 ? 1 - sse / total : 0,
    rmse: Math.sqrt(sse / Math.max(1, n)),
    sse,
    residuals,
  }
}

export interface ScatterPoint {
  x: number
  y: number
}

export function makeScatter(count: number, seed: number): ScatterPoint[] {
  const random = mulberry32(seed)
  const points: ScatterPoint[] = []
  for (let index = 0; index < count; index++) {
    const x = 0.05 + (index / Math.max(1, count - 1)) * 0.9 + (random() - 0.5) * 0.03
    const y = 0.18 + 0.62 * x + (random() - 0.5) * 0.12
    points.push({ x, y: Math.max(0.03, Math.min(0.97, y)) })
  }
  return points
}

export interface HoltResult {
  level: number
  trend: number
  fitted: number[]
  forecast: number[]
  mse: number
}

export function holtForecast(
  values: number[],
  alpha: number,
  beta: number,
  horizon: number,
): HoltResult {
  if (values.length < 2) {
    return {
      level: values[0] ?? 0,
      trend: 0,
      fitted: [...values],
      forecast: [],
      mse: 0,
    }
  }
  let level = values[0]!
  let trend = values[1]! - values[0]!
  const fitted: number[] = [level]
  let squared = 0
  for (let index = 1; index < values.length; index++) {
    const prediction = level + trend
    fitted.push(prediction)
    squared += (values[index]! - prediction) ** 2
    const previousLevel = level
    level = alpha * values[index]! + (1 - alpha) * (level + trend)
    trend = beta * (level - previousLevel) + (1 - beta) * trend
  }
  const forecast = Array.from({ length: horizon }, (_, index) => level + (index + 1) * trend)
  return {
    level,
    trend,
    fitted,
    forecast,
    mse: squared / Math.max(1, values.length - 1),
  }
}

export function makeTrendSeries(count: number, seed: number): number[] {
  const random = mulberry32(seed)
  return Array.from({ length: count }, (_, index) => 22 + index * 1.35 + (random() - 0.5) * 2.6)
}
