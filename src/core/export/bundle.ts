import type { RunResult } from '@/core/validation/run'
import type { Verdict } from '@/core/verdict/decide'
import type { Reason } from '@/core/verdict/reasons'
import { EVALUATE_PY } from './evaluatePy'
import { renderLatex, renderMarkdown, renderMethods, type BundleMeta } from './markdown'
import {
  buildRecomputeChecklist,
  RECOMPUTE_AGGREGATION,
  RECOMPUTE_SCOPE,
  RECOMPUTE_TOLERANCE,
  scopeLabel,
  unitSummary,
} from './recompute'
import { createZip } from './zip'

export interface BundleFile {
  name: string
  content: string
}

/** 固定文件清单：测试与 evaluate.py 都依赖它，不新增文件以免破坏兼容。 */
const BUNDLE_FILES = [
  'manifest.json',
  'predictions.csv',
  'fold_metrics.csv',
  'metrics.md',
  'metrics.tex',
  'methods.md',
  'evaluate.py',
  'README.txt',
]

export function buildBundle(
  result: RunResult,
  verdict: Verdict,
  reasons: Reason[],
  meta: BundleMeta,
): BundleFile[] {
  const checklist = buildRecomputeChecklist(result)
  const foldRows = result.models.reduce((sum, model) => sum + model.folds.length, 0)

  const manifest = {
    tool: 'whitebox',
    software: meta.software,
    created_at: meta.createdAt,
    dataset: meta.datasetName,
    data_sha256: meta.dataSha256 ?? null,
    n: result.n,
    mode: result.mode,
    main_metric: result.mainMetric,
    aggregation: RECOMPUTE_AGGREGATION,
    protocol:
      result.mode === 'regression'
        ? { repetitions: result.repetitions, folds: result.folds }
        : { train_ratio: 0.7, rolling_origin: true, one_step: true },
    alpha: verdict.alpha,
    delta: verdict.delta,
    seed: result.seed,
    recompute_scope: RECOMPUTE_SCOPE,
    recompute: checklist,
    content_summary: {
      files: BUNDLE_FILES,
      evaluation_models: checklist.counts.models,
      evaluation_rows: checklist.counts.rows,
      evaluation_predictions: checklist.counts.predictions,
      fold_rows: foldRows,
      includes_raw_data: false,
      retrains_models: false,
      note: `predictions.csv 只含${scopeLabel(result.mode)}的真值与预测；完整排名以 fold_metrics.csv 为准。本包不含原始数据，evaluate.py 只复算指标，不重新训练模型。`,
    },
    verdict: verdict.state,
    credible_set: verdict.credibleIds,
    excluded_set: verdict.excludedIds,
    effect: verdict.effect,
    consistency: verdict.consistency,
    families: result.models.map((model) => ({
      id: model.familyId,
      label: model.familyLabel,
      candidate: model.candidateLabel,
      params: model.params,
    })),
    pairwise: verdict.pairwise,
    reasons: reasons.map((reason) => ({
      id: reason.id,
      severity: reason.severity,
      title: reason.title,
      detail: reason.detail,
    })),
  }

  const predictionLines = ['model,row_id,y_true,y_pred']
  const block = result.exportBlock
  if (block) {
    for (const model of result.models) {
      const values = block.predictions[model.familyId]
      if (!values) continue
      for (let i = 0; i < block.indices.length; i++) {
        predictionLines.push(
          `${model.familyId},${block.indices[i]},${block.yTrue[i]},${values[i]}`,
        )
      }
    }
  }

  const foldLines = ['model,repeat,fold,rmse,mae,r2,mase,mape']
  for (const model of result.models) {
    for (const fold of model.folds) {
      foldLines.push(
        [
          model.familyId,
          fold.repeat,
          fold.fold,
          fold.rmse,
          fold.mae,
          fold.r2,
          fold.mase ?? '',
          fold.mape ?? '',
        ].join(','),
      )
    }
  }

  const readme = [
    '白箱 · 复现包',
    '',
    '内容摘要：',
    `- 模型 ${checklist.counts.models} 个：${checklist.models.join('、') || '—'}`,
    `- 评测键：${checklist.keys.join(' × ')}；predictions.csv 列为 ${checklist.columns.join(', ')}`,
    `- 复算范围：${checklist.scope_label}；共 ${checklist.counts.rows} 行 × ${checklist.counts.models} 模型 = ${checklist.counts.predictions} 条预测`,
    `- 主指标：${result.mainMetric.toUpperCase()}；聚合口径：${RECOMPUTE_AGGREGATION}`,
    `- 指标单位：${unitSummary(result.mode)}`,
    `- 完整排名：fold_metrics.csv（${foldRows} 行折指标，覆盖全部重复与折）`,
    '',
    '1. 打开终端，进入本目录（需要 Python 3.8+，只用标准库）。',
    '2. 执行：python evaluate.py',
    `3. 脚本先读 manifest.json 的 recompute 清单，核对模型集合、行标识、重复键、每条真值、数值有限性与覆盖范围，再复算 RMSE / MAE / R²，并与 fold_metrics.csv 中 repeat=0、fold=0 的行比对（容差 ${RECOMPUTE_TOLERANCE}）。`,
    '',
    '边界：',
    '- evaluate.py 只复算示例折的指标，不重新训练模型，也不做跨语言重跑。',
    '- 本包默认不打包原始数据；predictions.csv 是本次复算的唯一真值来源。',
    '- R² 在真值常量时记为 null（不适用），复算脚本会说明原因后跳过该项。',
    '- 任一模型缺失、行缺失、键重复、预测为空、真值不符或数值非有限，脚本都会非零退出并指出位置。',
    '',
    '文件说明：',
    '- manifest.json     运行参数、种子、判定证据与 recompute 复算清单',
    '- predictions.csv   导出块的逐行预测（唯一真值来源）',
    '- fold_metrics.csv  全部折的全部指标（完整排名）',
    '- metrics.md        结果表、结论、检验与诊断',
    '- metrics.tex       LaTeX 结果表（booktabs）',
    '- methods.md        方法段落（含局限声明）',
    '',
  ].join('\n')

  return [
    { name: 'manifest.json', content: JSON.stringify(manifest, null, 2) },
    { name: 'predictions.csv', content: `${predictionLines.join('\n')}\n` },
    { name: 'fold_metrics.csv', content: `${foldLines.join('\n')}\n` },
    { name: 'metrics.md', content: renderMarkdown(result, verdict, reasons, meta) },
    { name: 'metrics.tex', content: renderLatex(result) },
    { name: 'methods.md', content: renderMethods(result, verdict) },
    { name: 'evaluate.py', content: EVALUATE_PY },
    { name: 'README.txt', content: readme },
  ]
}

export function bundleToZip(files: BundleFile[]): Blob {
  const encoder = new TextEncoder()
  return createZip(files.map((file) => ({ name: file.name, data: encoder.encode(file.content) })))
}
