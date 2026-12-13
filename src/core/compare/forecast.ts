import { holtForecast, simpleOls } from '@/algorithms/regression'
import type { BenchmarkDataset, SeriesPayload } from '@/data/benchmarks'
import type { CompareOutcome, CompareRow } from './types'
import { ROW_COLORS } from './optimization'

interface ForecastRun {
  id: string
  name: string
  rmse: number
  mae: number
  forecast: number[]
}

function errors(forecast: number[], actual: number[]): { rmse: number; mae: number } {
  const size = Math.min(forecast.length, actual.length)
  let squared = 0
  let absolute = 0
  for (let i = 0; i < size; i++) {
    const error = forecast[i]! - actual[i]!
    squared += error * error
    absolute += Math.abs(error)
  }
  return {
    rmse: size ? Math.sqrt(squared / size) : Number.NaN,
    mae: size ? absolute / size : Number.NaN,
  }
}

function pad(values: number[], size: number, fallback: number): number[] {
  if (values.length >= size) return values.slice(0, size)
  return [...values, ...new Array<number>(size - values.length).fill(fallback)]
}

export function runForecast(
  dataset: BenchmarkDataset,
  algorithmIds: string[],
): CompareOutcome {
  const payload = dataset.payload as SeriesPayload
  const values = payload.values
  const horizon = payload.horizon
  const train = values.slice(0, values.length - horizon)
  const actual = values.slice(values.length - horizon)
  /** 沿用原始期号（1 起）：训练段与留出段共用同一条时间轴，留出段不从 1 重新编号 */
  const timeline = actual.map((_, index) => train.length + index + 1)
  const last = train[train.length - 1] ?? 0
  const first = train[0] ?? last
  const mean = train.reduce((sum, value) => sum + value, 0) / Math.max(1, train.length)
  const drift = train.length > 1 ? (last - first) / (train.length - 1) : 0

  const runs: ForecastRun[] = []
  for (const id of algorithmIds) {
    let forecast: number[] = []
    let name = ''
    if (id === 'naive') {
      name = 'Naive 末值'
      forecast = new Array<number>(horizon).fill(last)
    } else if (id === 'mean') {
      name = 'Mean 均值'
      forecast = new Array<number>(horizon).fill(mean)
    } else if (id === 'drift') {
      name = 'Drift 漂移'
      forecast = Array.from({ length: horizon }, (_, index) => last + drift * (index + 1))
    } else if (id === 'holt') {
      name = 'Holt 趋势'
      forecast = pad(holtForecast(train, 0.35, 0.12, horizon).forecast, horizon, last)
    } else if (id === 'ols-trend') {
      name = 'OLS 趋势'
      const xs = train.map((_, index) => index + 1)
      const fit = simpleOls(xs, train)
      forecast = Array.from(
        { length: horizon },
        (_, index) => fit.intercept + fit.slope * (train.length + index + 1),
      )
    } else {
      continue
    }
    const error = errors(forecast, actual)
    runs.push({ id, name, rmse: error.rmse, mae: error.mae, forecast })
  }

  const sorted = [...runs].sort((a, b) => a.rmse - b.rmse)
  const colorFor = (id: string): string => {
    const index = dataset.algorithms.findIndex((algorithm) => algorithm.id === id)
    return ROW_COLORS[Math.max(0, index) % ROW_COLORS.length]!
  }
  const rows: CompareRow[] = sorted.map((run, index) => ({
    id: run.id,
    name: run.name,
    rank: index + 1,
    colorVar: colorFor(run.id),
    cells: [run.rmse.toFixed(2), run.mae.toFixed(2)],
  }))

  const best = sorted[0]
  const worst = sorted[sorted.length - 1]
  const summary =
    best && worst
      ? `留出的 12 期里，${best.name} 的 RMSE 最低（${best.rmse.toFixed(2)} ${payload.unit}），${worst.name} 最高（${worst.rmse.toFixed(2)} ${payload.unit}）。`
      : '请选择至少两个预测模型。'

  return {
    summary,
    columns: ['RMSE', 'MAE'],
    rows,
    chart: {
      xLabel: '时间轴',
      xUnit: '期',
      yLabel: `销量（${payload.unit}）`,
      guide: { name: '真实值', points: actual, x: timeline },
      series: runs.map((run) => ({
        name: run.name,
        points: run.forecast,
        colorVar: colorFor(run.id),
        x: timeline,
      })),
    },
    notes: [
      `前 ${train.length} 期用于拟合，最后 ${horizon} 期只用于计算误差，不参与拟合。`,
      `横坐标沿用原始期号（1–${values.length}），留出段从第 ${train.length + 1} 期开始，与训练段共用同一条时间坐标；图上只画留出段，训练段不重复绘制。`,
      'RMSE 对大幅偏差更敏感，MAE 更接近平均绝对误差；两者一起看，避免被单一大误差主导判断。',
      '序列为固定种子生成的合成数据，含线性趋势、12 期季节波动与随机噪声。',
    ],
  }
}
