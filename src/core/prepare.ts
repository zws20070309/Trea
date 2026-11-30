import type { Dataset } from '@/core/types'
import { toNumber } from '@/core/io/profile'

export interface PreparedData {
  mode: 'regression' | 'forecast'
  x: number[][]
  y: number[]
  dropped: number
  merged: number
}

function parseTime(raw: string): number | null {
  const text = raw.trim()
  if (text === '') return null
  if (/^\d+$/.test(text)) return Number(text)
  const parsed = Date.parse(text.replace(/\//g, '-'))
  return Number.isNaN(parsed) ? null : parsed
}

/** 协议按样本量自适应，控制浏览器内计算量 */
export function protocolFor(n: number): {
  repetitions: number
  folds: number
  innerFolds: number
} {
  if (n <= 2000) return { repetitions: 10, folds: 5, innerFolds: 5 }
  if (n <= 5000) return { repetitions: 10, folds: 5, innerFolds: 3 }
  return { repetitions: 5, folds: 5, innerFolds: 3 }
}

export function prepareData(
  dataset: Dataset,
  target: string,
  features: string[],
  timeColumn: string | null,
): PreparedData | null {
  const targetIndex = dataset.headers.indexOf(target)
  if (targetIndex < 0) return null

  if (timeColumn) {
    const timeIndex = dataset.headers.indexOf(timeColumn)
    if (timeIndex < 0) return null

    const buckets = new Map<number, { sum: number; count: number }>()
    let dropped = 0
    let merged = 0

    for (const row of dataset.rows) {
      const time = parseTime(row[timeIndex] ?? '')
      const value = toNumber(row[targetIndex] ?? '')
      if (time === null || value === null) {
        dropped++
        continue
      }
      const bucket = buckets.get(time)
      if (bucket) {
        bucket.sum += value
        bucket.count++
        merged++
      } else {
        buckets.set(time, { sum: value, count: 1 })
      }
    }

    if (buckets.size < 20) return null
    const times = [...buckets.keys()].sort((a, b) => a - b)
    const y = times.map((time) => {
      const bucket = buckets.get(time)!
      return bucket.sum / bucket.count
    })

    return { mode: 'forecast', x: [], y, dropped, merged }
  }

  const featureIndexes = features
    .map((name) => dataset.headers.indexOf(name))
    .filter((index) => index >= 0)
  if (featureIndexes.length === 0) return null

  const x: number[][] = []
  const y: number[] = []
  let dropped = 0

  for (const row of dataset.rows) {
    const targetValue = toNumber(row[targetIndex] ?? '')
    if (targetValue === null) {
      dropped++
      continue
    }
    const values: number[] = []
    let valid = true
    for (const index of featureIndexes) {
      const value = toNumber(row[index] ?? '')
      if (value === null) {
        valid = false
        break
      }
      values.push(value)
    }
    if (!valid) {
      dropped++
      continue
    }
    x.push(values)
    y.push(targetValue)
  }

  if (y.length < 12) return null
  return { mode: 'regression', x, y, dropped, merged: 0 }
}
