import type { RunResult } from '@/core/validation/run'
import type { Verdict } from '@/core/verdict/decide'
import type { Reason } from '@/core/verdict/reasons'
import { EVALUATE_PY } from './evaluatePy'
import { renderLatex, renderMarkdown, renderMethods, type BundleMeta } from './markdown'
import { createZip } from './zip'

export interface BundleFile {
  name: string
  content: string
}

export function buildBundle(
  result: RunResult,
  verdict: Verdict,
  reasons: Reason[],
  meta: BundleMeta,
): BundleFile[] {
  const manifest = {
    tool: 'whitebox',
    software: meta.software,
    created_at: meta.createdAt,
    dataset: meta.datasetName,
    data_sha256: meta.dataSha256 ?? null,
    n: result.n,
    mode: result.mode,
    main_metric: result.mainMetric,
    aggregation: 'mean_of_fold_metrics',
    protocol:
      result.mode === 'regression'
        ? { repetitions: result.repetitions, folds: result.folds }
        : { train_ratio: 0.7, rolling_origin: true, one_step: true },
    alpha: verdict.alpha,
    delta: verdict.delta,
    seed: result.seed,
    recompute_scope: 'repeat=0,fold=0',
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

  const predictionLines = ['row_id,model,y_true,y_pred']
  const block = result.exportBlock
  if (block) {
    for (const model of result.models) {
      const values = block.predictions[model.familyId]
      if (!values) continue
      for (let i = 0; i < block.indices.length; i++) {
        predictionLines.push(
          `${block.indices[i]},${model.familyId},${block.yTrue[i]},${values[i]}`,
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
    '1. 打开终端，进入本目录。',
    '2. 执行：python evaluate.py',
    '3. 脚本只从 predictions.csv 重算 RMSE / MAE / R²，并与 fold_metrics.csv 中 repeat=0、fold=0 的行比对。',
    '',
    '文件说明：',
    '- manifest.json     运行参数、种子、判定与候选清单',
    '- predictions.csv   导出块的逐行预测（唯一真值来源）',
    '- fold_metrics.csv  全部折的全部指标',
    '- metrics.md        结果表、结论、检验与诊断',
    '- metrics.tex       LaTeX 结果表（booktabs）',
    '- methods.md        方法段落（含局限声明）',
    '',
    '边界：evaluate.py 不重跑模型，只证明 RMSE / MAE / R² 可独立复算。',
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
