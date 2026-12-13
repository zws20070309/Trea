import type { RunResult } from '@/core/validation/run'
import { combinationReference, type Verdict } from '@/core/verdict/decide'
import type { Reason } from '@/core/verdict/reasons'
import { RECOMPUTE_AGGREGATION, RECOMPUTE_SCOPE, unitSummary } from './recompute'

export type Tone = 'strict' | 'concise' | 'plain'

export interface BundleMeta {
  datasetName: string
  createdAt: string
  software: string
  /** 原始数据集（表头 + 清洗后行）的 SHA-256，用于核对复现所用数据 */
  dataSha256?: string | null
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

function num(value: number | null | undefined, digits = 4): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(digits)
}

function severityText(severity: 'high' | 'medium' | 'low'): string {
  if (severity === 'high') return '高风险'
  if (severity === 'medium') return '中风险'
  return '低风险'
}

/** 导出块的示例折真值是否为常量；R² 此时结构化为「不适用」，不伪造数值 */
function hasConstantTruth(result: RunResult): boolean {
  const values = result.exportBlock?.yTrue
  if (!values || values.length === 0) return false
  return values.every((value) => value === values[0])
}

function r2Cell(result: RunResult, value: number): string {
  if (Number.isFinite(value)) return num(value)
  return hasConstantTruth(result) ? '不适用（真值常量）' : '—'
}

/** 文件名来自用户上传，写入 Markdown 前必须转义，避免图片/链接/标题注入 */
export function escapeMarkdownInline(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/([`*_{}[\]()#+\-.!|<>])/g, '\\$1')
    .replace(/\r?\n/g, ' ')
}

export function conclusionSentence(verdict: Verdict, tone: Tone): string {
  const delta = Math.round(verdict.delta * 100)
  if (verdict.state === 'win') {
    if (tone === 'strict') {
      return `在 α=${verdict.alpha}、实用等价阈值 δ=${delta}% 下，${verdict.bestLabel} 经 Holm 校正后显著优于其余候选，主指标改善 ${percent(verdict.effect)}，可判定为明确胜出。`
    }
    if (tone === 'concise') {
      return `${verdict.bestLabel} 显著更好，主指标领先 ${percent(verdict.effect)}，差距超过实用阈值。`
    }
    return `这次可以放心用 ${verdict.bestLabel}：它不只是碰巧领先，领先幅度也够大。`
  }

  if (verdict.state === 'equivalent') {
    if (tone === 'strict') {
      return `在 α=${verdict.alpha}、δ=${delta}% 下，${verdict.bestLabel} 与次优的差异统计上可分，但仅 ${percent(verdict.effect)}，低于实用等价阈值，应视为实用等价。`
    }
    if (tone === 'concise') {
      return `${verdict.bestLabel} 统计上最好，但只领先 ${percent(verdict.effect)}，实用上等价。`
    }
    return `谁更好其实差不多，差距只有 ${percent(verdict.effect)}；真要我选，选更简单的那个。`
  }

  if (tone === 'strict') {
    return `在 α=${verdict.alpha}、δ=${delta}% 下，以当前样本量无法在可信集合内区分候选，判定为证据不足。`
  }
  if (tone === 'concise') {
    return '当前样本量不足以区分这些候选，无法给出唯一推荐。'
  }
  return '这次它不选。数据还不够多，硬选一个只会是装懂。'
}

export function renderMarkdown(
  result: RunResult,
  verdict: Verdict,
  reasons: Reason[],
  meta: BundleMeta,
): string {
  const modeLabel = result.mode === 'regression' ? '解释（重复 K 折）' : '预测（滚动原点、一步预测）'
  const protocol =
    result.mode === 'regression'
      ? `${result.repetitions} 次重复 × ${result.folds} 折`
      : '扩展窗口、训练占 70%'

  const lines: string[] = []
  lines.push('# 白箱 · 模型对比结果')
  lines.push('')
  lines.push(`- 数据：${escapeMarkdownInline(meta.datasetName)}`)
  lines.push(`- 模式：${modeLabel}`)
  lines.push(`- 协议：${protocol}`)
  lines.push(`- 样本量：${result.n}`)
  lines.push(`- 候选模型数：${result.models.length}（${result.models.map((model) => model.familyLabel).join('、')}）`)
  lines.push(`- 主指标：${result.mainMetric.toUpperCase()}`)
  lines.push(`- 聚合口径：先算每折指标，再对折取均值（${RECOMPUTE_AGGREGATION}）`)
  lines.push(
    `- 指标单位：${unitSummary(result.mode)}；R² 在真值常量时不适用`,
  )
  lines.push(
    `- 复算评测键：model × row_id，范围 ${RECOMPUTE_SCOPE.replace(',', ', ')}（示例折）；完整排名见 fold_metrics.csv`,
  )
  lines.push(`- 显著性水平：α=${verdict.alpha}`)
  lines.push(`- 实用等价阈值：δ=${Math.round(verdict.delta * 100)}%`)
  lines.push(`- 随机种子：${result.seed}`)
  lines.push(`- 生成时间：${meta.createdAt}`)
  lines.push('')
  lines.push('## 结论')
  lines.push('')
  lines.push(`**${verdict.label}** —— ${verdict.headline}`)
  lines.push('')
  lines.push(`可信集合：${verdict.credibleIds.map((id) => labelOf(result, id)).join('、') || '—'}`)
  if (verdict.excludedIds.length > 0) {
    lines.push('')
    lines.push(`已排除：${verdict.excludedIds.map((id) => labelOf(result, id)).join('、')}`)
  }
  lines.push('')
  lines.push('### 严谨表述')
  lines.push('')
  lines.push(conclusionSentence(verdict, 'strict'))
  lines.push('')
  if (verdict.nextSteps.length > 0) {
    lines.push('### 若必须选')
    lines.push('')
    verdict.nextSteps.forEach((step, index) => lines.push(`${index + 1}. ${step}`))
    lines.push('')
  }
  lines.push('## 结果表')
  lines.push('')
  const forecast = result.mode === 'forecast'
  const forecastHeader = ' | MASE | MAPE'
  lines.push(
    forecast
      ? `| 模型 | 参数（折内选择） | RMSE | MAE${forecastHeader} | R² | 主指标 | 参数规模 |`
      : '| 模型 | 参数（折内选择） | RMSE | MAE | R² | 主指标 | 参数规模 |',
  )
  lines.push(forecast ? '|---|---|---|---|---|---|---|---|---|' : '|---|---|---|---|---|---|---|')
  for (const model of result.models) {
    const extras = forecast
      ? ` | ${num(model.summary.mase)} | ${model.summary.mape === null ? '—' : `${model.summary.mape.toFixed(2)}%`}`
      : ''
    lines.push(
      `| ${model.familyLabel} | ${model.candidateLabel} | ${num(model.summary.rmse)} | ${num(model.summary.mae)}${extras} | ${r2Cell(result, model.summary.r2)} | ${num(model.loss)} | ${model.params} |`,
    )
  }
  const combo = combinationReference(result)
  if (combo) {
    lines.push(
      forecast
        ? `| 等权组合（参考） | 不参与判定 | ${num(combo.rmse)} | ${num(combo.mae)} | — | — | — | ${num(combo.loss)} | — |`
        : `| 等权组合（参考） | 不参与判定 | ${num(combo.rmse)} | ${num(combo.mae)} | — | ${num(combo.loss)} | — |`,
    )
  }
  lines.push('')
  lines.push('> 等权组合为参考行，不参与判定。')
  lines.push('')
  lines.push('## 两两检验')
  lines.push('')
  lines.push(
    `检验方法：${result.mode === 'regression' ? 'Nadeau-Bengio 校正重采样 t 检验' : 'Diebold-Mariano 检验（Newey-West 方差）'}；p 值经 Holm-Bonferroni 校正。`,
  )
  lines.push('')
  lines.push('| 对比 | 差值 | p（原始） | p（Holm） | 结论 |')
  lines.push('|---|---|---|---|---|')
  for (const item of verdict.pairwise) {
    const verdictText = item.degenerate ? '退化，不可检验' : item.significant ? '显著' : '不显著'
    lines.push(
      `| ${verdict.bestLabel} vs ${item.familyLabel} | ${num(item.meanDiff, 6)} | ${num(item.pRaw, 6)} | ${num(item.pAdjusted, 6)} | ${verdictText} |`,
    )
  }
  lines.push('')
  lines.push('## 诊断')
  lines.push('')
  if (reasons.length === 0) {
    lines.push('未触发任何诊断规则。这不等于模型正确，只说明没有发现明显的结构问题。')
  } else {
    for (const reason of reasons) {
      lines.push(`- **[${severityText(reason.severity)}] ${reason.id} ${reason.title}**：${reason.detail}`)
    }
  }
  lines.push('')
  lines.push('## 局限性')
  lines.push('')
  lines.push('1. **选择偏差**：最优模型由同一批折选出，其优势存在轻微乐观偏差；请结合「重复间最优一致性」阅读。')
  lines.push('2. **嵌套模型**：Naive 与 Drift 等嵌套比较下，Diebold-Mariano 检验偏保守，结果仅供参考。')
  lines.push('3. **独立同分布假设**：解释模式默认样本独立；分组或重复测量数据不适用随机 K 折。')
  lines.push('4. **时序定参**：Holt 的超参在初始窗口定参后固定，可能略微低估其自适应能力。')
  lines.push('5. **复现边界**：`evaluate.py` 只从 `predictions.csv` 重算导出折（repeat=0, fold=0）的 RMSE / MAE / R²，不重跑模型、不做跨语言重新训练；复现包默认不含原始数据。')
  lines.push('')
  return lines.join('\n')
}

function labelOf(result: RunResult, familyId: string): string {
  return result.models.find((model) => model.familyId === familyId)?.familyLabel ?? familyId
}

export function renderLatex(result: RunResult): string {
  const lines: string[] = []
  const forecast = result.mode === 'forecast'
  lines.push('% 需要 \\usepackage{booktabs}')
  lines.push('\\begin{table}[htbp]')
  lines.push('  \\centering')
  lines.push('  \\caption{模型对比结果（主指标为 ' + result.mainMetric.toUpperCase() + '，折均值）}')
  lines.push(forecast ? '  \\begin{tabular}{lrrrrrr}' : '  \\begin{tabular}{lrrrr}')
  lines.push('    \\toprule')
  lines.push(
    forecast
      ? '    模型 & RMSE & MAE & MASE & MAPE & $R^2$ & 主指标 \\\\'
      : '    模型 & RMSE & MAE & $R^2$ & 主指标 \\\\',
  )
  lines.push('    \\midrule')
  for (const model of result.models) {
    const extras = forecast
      ? `${num(model.summary.mase)} & ${model.summary.mape === null ? '--' : `${model.summary.mape.toFixed(2)}\\%`} & `
      : ''
    lines.push(
      `    ${escapeLatex(model.familyLabel)} & ${num(model.summary.rmse)} & ${num(model.summary.mae)} & ${extras}${num(model.summary.r2)} & ${num(model.loss)} \\\\`,
    )
  }
  const combo = combinationReference(result)
  if (combo) {
    lines.push(
      forecast
        ? `    ${escapeLatex('等权组合（参考）')} & ${num(combo.rmse)} & ${num(combo.mae)} & -- & -- & -- & ${num(combo.loss)} \\\\`
        : `    ${escapeLatex('等权组合（参考）')} & ${num(combo.rmse)} & ${num(combo.mae)} & -- & ${num(combo.loss)} \\\\`,
    )
  }
  lines.push('    \\bottomrule')
  lines.push('  \\end{tabular}')
  lines.push('\\end{table}')
  return lines.join('\n')
}

function escapeLatex(value: string): string {
  return value.replace(/([&%$#_{}])/g, '\\$1')
}

export function renderMethods(result: RunResult, verdict: Verdict): string {
  const modeLabel = result.mode === 'regression' ? '重复 K 折交叉验证' : '滚动原点一步预测'
  const test =
    result.mode === 'regression'
      ? 'Nadeau-Bengio 校正重采样 t 检验'
      : 'Diebold-Mariano 检验（Newey-West 方差估计）'

  return [
    '# 方法段落（可直接粘贴）',
    '',
    `本次模型比较采用${modeLabel}：${
      result.mode === 'regression'
        ? `共 ${result.repetitions} 次重复、每次 ${result.folds} 折，超参数在训练折内部通过内层交叉验证选择，测试折不参与任何统计量计算`
        : '训练集占比 70%，扩展窗口逐点向前推进，每次只预测下一个观测值'
    }。以 ${result.mainMetric.toUpperCase()} 作为主指标，先在每一折上计算，再对各折取均值（mean of fold metrics），不做样本池化。模型间差异采用${test}，并对全部两两比较使用 Holm-Bonferroni 方法校正（显著性水平 α=${verdict.alpha}）。当最优模型相对次优的相对改善小于实用等价阈值 δ=${Math.round(verdict.delta * 100)}% 时，判为实用等价；校正后仍无法区分的候选构成可信集合。全部计算在浏览器本地完成，随机种子为 ${result.seed}，可通过复现包重算导出折（repeat=0, fold=0）的 RMSE / MAE / R²。`,
    '',
    '需要声明的局限：最优模型由同一批折选出，存在轻微选择偏差；嵌套模型之间 Diebold-Mariano 检验偏保守；解释模式假设样本独立，分组或重复测量数据不适用随机 K 折；时序模型超参在初始窗口定参后固定。',
    '',
  ].join('\n')
}
