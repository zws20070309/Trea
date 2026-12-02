import type { BenchmarkDataset } from '@/data/benchmarks'
import { runOptimization } from './optimization'
import { runEvaluation } from './evaluation'
import { runClustering } from './clustering'
import { runForecast } from './forecast'
import type { CompareOutcome } from './types'

export type { CompareOutcome, CompareRow, CompareChartData, CompareScatterData } from './types'
export { ROW_COLORS } from './optimization'

/** 同一份数据、同一组算法，一次性跑完并给出可比的结论 */
export function runBenchmark(
  dataset: BenchmarkDataset,
  algorithmIds: string[],
  seed: number,
): CompareOutcome {
  switch (dataset.category) {
    case 'optimization':
      return runOptimization(dataset, algorithmIds, seed)
    case 'evaluation':
      return runEvaluation(dataset, algorithmIds)
    case 'clustering':
      return runClustering(dataset, algorithmIds, seed)
    case 'forecast':
      return runForecast(dataset, algorithmIds)
  }
}
