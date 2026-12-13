import type { FoldMetrics, RunResult } from '@/core/validation/run'

/** 复算只覆盖导出块：repeat=0 × fold=0（示例折）；完整排名见 fold_metrics.csv。 */
export const RECOMPUTE_SCOPE = 'repeat=0,fold=0'
export const RECOMPUTE_AGGREGATION = 'mean_of_fold_metrics'
export const RECOMPUTE_TOLERANCE = 1e-9

export interface MetricSpec {
  key: 'rmse' | 'mae' | 'r2' | 'mase' | 'mape'
  label: string
  unit: string
  aggregation: string
  direction: 'lower_is_better' | 'descriptive'
}

/** 指标名、单位与聚合方式；bundle 清单与 markdown 表头共用同一份，避免口径漂移。 */
export function metricSpecs(mode: RunResult['mode']): MetricSpec[] {
  const specs: MetricSpec[] = [
    {
      key: 'rmse',
      label: 'RMSE',
      unit: '目标变量单位',
      aggregation: RECOMPUTE_AGGREGATION,
      direction: 'lower_is_better',
    },
    {
      key: 'mae',
      label: 'MAE',
      unit: '目标变量单位',
      aggregation: RECOMPUTE_AGGREGATION,
      direction: 'lower_is_better',
    },
    {
      key: 'r2',
      label: 'R²',
      unit: '无量纲',
      aggregation: RECOMPUTE_AGGREGATION,
      direction: 'descriptive',
    },
  ]
  if (mode === 'forecast') {
    specs.push(
      {
        key: 'mase',
        label: 'MASE',
        unit: '无量纲',
        aggregation: RECOMPUTE_AGGREGATION,
        direction: 'lower_is_better',
      },
      {
        key: 'mape',
        label: 'MAPE',
        unit: '%',
        aggregation: RECOMPUTE_AGGREGATION,
        direction: 'lower_is_better',
      },
    )
  }
  return specs
}

export function unitSummary(mode: RunResult['mode']): string {
  return metricSpecs(mode)
    .map((spec) => `${spec.label}=${spec.unit}`)
    .join('；')
}

export function scopeLabel(mode: RunResult['mode']): string {
  return mode === 'forecast'
    ? '示例折（全部滚动原点合并为 1 折）'
    : '示例折（每个重复的第 1 折）'
}

export interface ReferenceRow {
  model: string
  repeat: number
  fold: number
  /** false 表示该模型没有 repeat=0、fold=0 的折指标，evaluate.py 会直接报错 */
  found: boolean
  rmse: number | null
  mae: number | null
  r2: number | null
  mase: number | null
  mape: number | null
}

export interface RecomputeChecklist {
  version: number
  scope: string
  scope_label: string
  full_scope: string
  keys: string[]
  columns: string[]
  models: string[]
  row_ids: number[]
  y_true: number[]
  counts: { rows: number; models: number; predictions: number }
  metrics: MetricSpec[]
  aggregation: string
  tolerance: number
  reference: ReferenceRow[]
  notes: string[]
}

/** NaN / Infinity 在 JSON 里会变成 null；这里显式转换，保证清单可被 Python 严格读取。 */
function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function referenceRow(model: string, fold: FoldMetrics | undefined): ReferenceRow {
  return {
    model,
    repeat: 0,
    fold: 0,
    found: Boolean(fold),
    rmse: fold ? finiteOrNull(fold.rmse) : null,
    mae: fold ? finiteOrNull(fold.mae) : null,
    r2: fold ? finiteOrNull(fold.r2) : null,
    mase: fold ? finiteOrNull(fold.mase) : null,
    mape: fold ? finiteOrNull(fold.mape) : null,
  }
}

/**
 * 预期模型清单 + 评测键 + 预测数量 + 参考指标与口径。
 * 模型集合取「导出块里确实有预测行的模型」，与 predictions.csv 写出的内容一一对应。
 */
export function buildRecomputeChecklist(result: RunResult): RecomputeChecklist {
  const block = result.exportBlock
  const rowIds = block ? block.indices.slice() : []
  const yTrue = block ? block.yTrue.slice() : []
  const models = block
    ? result.models.filter((model) => Array.isArray(block.predictions[model.familyId]))
    : []
  const reference = models.map((model) =>
    referenceRow(
      model.familyId,
      model.folds.find((fold) => fold.repeat === 0 && fold.fold === 0),
    ),
  )

  return {
    version: 1,
    scope: RECOMPUTE_SCOPE,
    scope_label: scopeLabel(result.mode),
    full_scope: '全部重复与折的排名见 fold_metrics.csv；本清单只覆盖示例折',
    keys: ['repeat', 'fold', 'row_id', 'model'],
    columns: ['model', 'row_id', 'y_true', 'y_pred'],
    models: models.map((model) => model.familyId),
    row_ids: rowIds,
    y_true: yTrue,
    counts: {
      rows: rowIds.length,
      models: models.length,
      predictions: rowIds.length * models.length,
    },
    metrics: metricSpecs(result.mode),
    aggregation: RECOMPUTE_AGGREGATION,
    tolerance: RECOMPUTE_TOLERANCE,
    reference,
    notes: [
      'keys 中的 repeat、fold 在示例折固定为 0，predictions.csv 的列即 columns。',
      'y_true 按 row_ids 顺序给出，用于核对每条真值与跨模型一致性。',
      'reference 是 fold_metrics.csv 中 repeat=0、fold=0 的参考指标，evaluate.py 会同时核对两处一致。',
      'R² 在真值常量时记为 null（不适用），不伪造数值。',
    ],
  }
}
