import { tTwoSidedP } from '@/core/math/dist'
import { mean, sd } from '@/core/math/stats'
import { cooksDistance } from '@/core/diagnose/cooks'
import { breuschPagan } from '@/core/diagnose/residual'
import { vif } from '@/core/diagnose/vif'
import { ljungBox } from '@/core/tests/ljungBox'
import { fitOls } from '@/core/models/ols'
import type { RunResult } from '@/core/validation/run'
import type { Verdict } from './decide'
import { RULES } from './thresholds'

export type Severity = 'high' | 'medium' | 'low'

export interface Reason {
  id: string
  severity: Severity
  title: string
  detail: string
}

export interface ReasonInput {
  result: RunResult
  verdict: Verdict
  x: number[][]
  y: number[]
}

function welchP(a: number[], b: number[]): number {
  if (a.length < 3 || b.length < 3) return 1
  const varianceA = sd(a) ** 2 / a.length
  const varianceB = sd(b) ** 2 / b.length
  if (varianceA + varianceB <= 1e-18) return 1
  const statistic = (mean(a) - mean(b)) / Math.sqrt(varianceA + varianceB)
  const df =
    (varianceA + varianceB) ** 2 /
    (varianceA ** 2 / (a.length - 1) + varianceB ** 2 / (b.length - 1))
  return tTwoSidedP(statistic, Math.max(1, df))
}

export function buildReasons(input: ReasonInput): Reason[] {
  const { result, verdict } = input
  const reasons: Reason[] = []
  const best = result.models.find((model) => model.familyId === verdict.bestFamilyId)

  if (result.mode === 'regression') {
    const featureCount = input.x[0]?.length ?? 0
    if (featureCount > 0 && result.n / featureCount < RULES.samplesPerParam) {
      reasons.push({
        id: 'R1',
        severity: 'high',
        title: '样本量相对参数偏少',
        detail: `样本 ${result.n} 行、特征 ${featureCount} 个，每个参数只对应 ${(result.n / featureCount).toFixed(1)} 个样本（经验阈值 ${RULES.samplesPerParam}）。复杂模型的优势可能来自过拟合。`,
      })
    }
  }

  if (best && best.folds.length > 1) {
    const values = best.folds.map((fold) => fold.rmse)
    const average = mean(values)
    const deviation = sd(values)
    if (average > 0 && deviation / average > RULES.foldVariation) {
      reasons.push({
        id: 'R2',
        severity: 'medium',
        title: '折间波动偏大',
        detail: `${best.familyLabel} 的 RMSE 在折间波动 ${((deviation / average) * 100).toFixed(0)}%（阈值 ${RULES.foldVariation * 100}%），结论对数据划分敏感。`,
      })
    }
  }

  const olsSelected = result.models.some((model) => model.familyId === 'ols')
  if (result.mode === 'regression' && olsSelected) {
    try {
      const model = fitOls(input.x, input.y)
      const predicted = input.x.map((row) => model.predict(row))
      const residuals = input.y.map((value, index) => value - predicted[index]!)

      const bp = breuschPagan(input.x, residuals)
      if (bp && bp.p < 0.05) {
        reasons.push({
          id: 'R4',
          severity: 'medium',
          title: '误差方差不恒定',
          detail: `Breusch-Pagan 检验 p=${bp.p.toFixed(4)}（χ²=${bp.statistic.toFixed(2)}，df=${bp.df}）。线性模型的标准误不可信，显著性判断需谨慎。`,
        })
      }

      const lb = ljungBox(residuals)
      if (lb && lb.p < 0.05) {
        reasons.push({
          id: 'R5',
          severity: 'medium',
          title: '残差仍有结构',
          detail: `残差 Ljung-Box 检验 p=${lb.p.toFixed(4)}（Q=${lb.statistic.toFixed(2)}，df=${lb.df}）。说明模型漏掉了可用信息，残差不是白噪声。`,
        })
      }

      const vifs = vif(input.x)
      const maxVif = Math.max(...vifs)
      if (Number.isFinite(maxVif) && maxVif > RULES.vif) {
        const worst = vifs.indexOf(maxVif)
        reasons.push({
          id: 'R6',
          severity: 'high',
          title: '存在多重共线性',
          detail: `第 ${worst + 1} 列的 VIF=${maxVif.toFixed(1)}（阈值 ${RULES.vif}）。线性模型的系数方向不可解释，删除或合并相关列后再看。`,
        })
      }

      const cooks = cooksDistance(input.x, input.y, predicted)
      const threshold = RULES.cooksMultiplier / input.y.length
      const influential = cooks.filter((value) => value > threshold)
      if (influential.length > 0) {
        const worst = cooks.indexOf(Math.max(...cooks))
        reasons.push({
          id: 'R7',
          severity: 'medium',
          title: '存在强影响点',
          detail: `第 ${worst + 1} 行的 Cook's D=${Math.max(...cooks).toFixed(3)}，超过阈值 ${threshold.toFixed(3)}。删掉它，结论可能变化。`,
        })
      }
    } catch {
      // 秩亏等情形下跳过线性诊断
    }
  }

  if (result.mode === 'forecast') {
    const initialWindow = Math.max(10, Math.floor(result.n * 0.7))
    if (initialWindow < RULES.minTrainWindow) {
      reasons.push({
        id: 'R8',
        severity: 'medium',
        title: '初始训练窗口偏短',
        detail: `滚动检验的初始训练段只有 ${initialWindow} 个点（阈值 ${RULES.minTrainWindow}）。趋势类模型的参数估计不稳，外推更接近假设而非证据。`,
      })
    }

    const errors = result.samplePredictions
      .map((sample) => sample.yTrue - (sample.predictions[verdict.bestFamilyId] ?? Number.NaN))
      .filter((value) => Number.isFinite(value))

    const lb = ljungBox(errors)
    if (lb && lb.p < 0.05) {
      reasons.push({
        id: 'R9',
        severity: 'medium',
        title: '一步误差仍有自相关',
        detail: `误差 Ljung-Box 检验 p=${lb.p.toFixed(4)}（Q=${lb.statistic.toFixed(2)}，df=${lb.df}）。模型没有吸收序列相关，仍有可利用的结构。`,
      })
    }

    const half = Math.floor(errors.length / 2)
    if (half >= 3) {
      const p = welchP(errors.slice(0, half), errors.slice(half))
      if (p < 0.05) {
        reasons.push({
          id: 'R10',
          severity: 'high',
          title: '误差存在阶段偏差',
          detail: `前后半段的平均误差差异显著（Welch t 检验 p=${p.toFixed(4)}）。可能存在结构变化，单一模型的假设不再成立。`,
        })
      }
    }
  }

  return reasons
}
