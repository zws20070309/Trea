<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { entropyWeights } from '@/algorithms/evaluation'
import type { MetricItem } from './types'

const palette = readPalette()
const indicators = ['人均 GDP', '绿化率', '通勤时间', '房价']
const samples = ['A 市', 'B 市', 'C 市', 'D 市', 'E 市', 'F 市']
const directions = [1, 1, -1, -1]
const base: number[][] = [
  [82, 61, 38, 72],
  [74, 70, 45, 58],
  [91, 52, 52, 88],
  [68, 76, 31, 49],
  [85, 64, 41, 66],
  [77, 69, 36, 55],
]

/** 0–3 拉平单个指标；4 表示同时拉平全部指标，用来观察等权回退 */
const flatTarget = ref(0)
const flatness = ref(0)
const stepIndex = ref(0)
const codeLine = ref(0)

/**
 * 拉平 = 把列内「中间值」按比例挪向列均值，保留最小值和最大值。
 * 只做整体线性压缩会被极差归一化抵消（归一化后形状不变），所以这里保留极值、只压缩中间；
 * 拉到 100% 时整列变成常数，差异系数才真正归零。
 */
function buildMatrix(flat: number): number[][] {
  const ratio = flat / 100
  if (ratio <= 0) return base.map((row) => [...row])
  const columns = base[0]!.map((_, column) => {
    const values = base.map((row) => row[column]!)
    if (flatTarget.value !== 4 && flatTarget.value !== column) return values
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length
    if (ratio >= 1) return values.map(() => mean)
    const min = Math.min(...values)
    const max = Math.max(...values)
    return values.map((value) =>
      value === min || value === max ? value : value + (mean - value) * ratio,
    )
  })
  return base.map((_, row) => columns.map((columnValues) => columnValues[row]!))
}

const matrix = computed(() => buildMatrix(flatness.value))
const result = computed(() => entropyWeights(matrix.value, directions))
/** 未拉平的权重，作为刻度对照，说明「权重变化」而不是只看绝对值 */
const baseline = computed(() => entropyWeights(base, directions))
const differences = computed(() => result.value.entropies.map((value) => 1 - value))
const baselineDifferences = computed(() => baseline.value.entropies.map((value) => 1 - value))
const maxDifference = computed(() => Math.max(0.02, ...differences.value))
const maxWeight = computed(() =>
  Math.max(0.4, ...result.value.weights, ...baseline.value.weights),
)

function meanAbsDeviation(values: number[]): number {
  const mean = values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
  return values.reduce((sum, value) => sum + Math.abs(value - mean), 0) / Math.max(1, values.length)
}

const columnSpread = computed(() =>
  base[0]!.map((_, column) => {
    const current = matrix.value.map((row) => row[column]!)
    const raw = base.map((row) => row[column]!)
    return {
      before: meanAbsDeviation(raw),
      after: meanAbsDeviation(current),
    }
  }),
)
const targetName = computed(() =>
  flatTarget.value === 4 ? '全部指标' : indicators[flatTarget.value]!,
)
const targetSpread = computed(() =>
  flatTarget.value === 4 ? null : columnSpread.value[flatTarget.value]!,
)
const targetDelta = computed(() => {
  if (flatTarget.value === 4) return null
  return result.value.weights[flatTarget.value]! - baseline.value.weights[flatTarget.value]!
})
/** 分布图固定展示一列：选「全部」时用第一个指标做代表 */
const distributionColumn = computed(() => (flatTarget.value === 4 ? 0 : flatTarget.value))
const distribution = computed(() => {
  const index = distributionColumn.value
  const share = (normalized: number[][]): number[] => {
    const sum = normalized.reduce((total, row) => total + row[index]!, 0)
    return normalized.map((row) => row[index]! / Math.max(1e-9, sum))
  }
  return {
    index,
    uniform: 1 / Math.max(1, samples.length),
    before: share(baseline.value.normalized),
    after: share(result.value.normalized),
  }
})
/** d、w 随拉平程度的变化轨迹：每个采样点都用同一套 entropyWeights 计算 */
const trajectory = computed(() => {
  const points: { flat: number; difference: number; weight: number }[] = []
  for (let flat = 0; flat <= 100; flat += 5) {
    const probe = entropyWeights(buildMatrix(flat), directions)
    if (flatTarget.value === 4) {
      points.push({
        flat,
        difference:
          probe.entropies.reduce((sum, value) => sum + (1 - value), 0) / probe.entropies.length,
        weight: probe.weights.reduce((sum, value) => sum + value, 0) / probe.weights.length,
      })
    } else {
      points.push({
        flat,
        difference: 1 - probe.entropies[flatTarget.value]!,
        weight: probe.weights[flatTarget.value]!,
      })
    }
  }
  return points
})
const mostDispersed = computed(() => {
  const index = baselineDifferences.value.indexOf(Math.max(...baselineDifferences.value))
  return indicators[index] ?? indicators[0]!
})

const narration = ref(
  '六个城市、四个指标。拖动「拉平程度」，被选中的那一列中间值会向均值靠拢，小分布图与差异系数、权重会一起变化。',
)

const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => {
  const weights = result.value.weights
  const maxIndex = weights.indexOf(Math.max(...weights))
  const spread = targetSpread.value
  const delta = targetDelta.value
  return [
    { label: '最大权重', value: `${indicators[maxIndex]} ${(weights[maxIndex]! * 100).toFixed(1)}%` },
    {
      label: '最小差异系数',
      value: Math.min(...differences.value).toFixed(3),
    },
    {
      label: '列内平均偏离',
      value: spread ? `${spread.before.toFixed(1)} → ${spread.after.toFixed(1)}` : '全部列同时',
    },
    {
      label: '目标权重变化',
      value:
        delta === null
          ? result.value.degenerate
            ? '回退等权'
            : '多列同时'
          : `${delta >= 0 ? '+' : ''}${(delta * 100).toFixed(1)} pt`,
    },
    {
      label: '当前 dⱼ / wⱼ',
      value:
        flatTarget.value === 4
          ? '全部列'
          : `${differences.value[flatTarget.value]!.toFixed(3)} / ${(weights[flatTarget.value]! * 100).toFixed(1)}%`,
    },
  ]
})

function step(): boolean {
  if (stepIndex.value >= 4) {
    const detail =
      flatTarget.value === 4
        ? result.value.degenerate
          ? '所有列都成了常数，差异系数全为 0，算法回退为等权。'
          : '所有列同时向均值靠拢，权重随差异系数一起重排。'
        : `「${targetName.value}」列内平均偏离从 ${targetSpread.value!.before.toFixed(1)} 压到 ${targetSpread.value!.after.toFixed(1)}，权重从 ${(baseline.value.weights[flatTarget.value]! * 100).toFixed(1)}% 变成 ${(result.value.weights[flatTarget.value]! * 100).toFixed(1)}%。`
    narration.value = `权重计算完成：${indicators
      .map((label, index) => `${label} ${(result.value.weights[index]! * 100).toFixed(1)}%`)
      .join('，')}。${detail} 差异系数只衡量这一列在各城市之间的离散程度：${
      result.value.degenerate ? '整列变成常数时没有区分力，算法回退为等权。' : `离散度最大的列是「${mostDispersed.value}」，但这不等于它最重要。`
    }`
    codeLine.value = 6
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = `第 1 步：负向指标（通勤时间、房价）先取反，再对所有指标做极差归一化，把所有列压到 0–1。${flatness.value > 0 ? `当前「${targetName.value}」的中间值已向均值压平 ${flatness.value}%，列内平均偏离 ${targetSpread.value ? targetSpread.value.after.toFixed(1) : '—'}。` : ''}`
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = '第 2 步：每个样本在每个指标下的占比 pᵢⱼ = xᵢⱼ / Σxᵢⱼ，得到一列「分布」。'
  } else if (stepIndex.value === 3) {
    codeLine.value = 3
    narration.value = `第 3 步：按 eⱼ = −k Σ p ln p 计算信息熵，再取差异系数 dⱼ = 1 − eⱼ。${flatness.value > 0 ? `「${targetName.value}」的 dⱼ 从 ${baselineDifferences.value[flatTarget.value === 4 ? 0 : flatTarget.value]!.toFixed(3)} 收缩到 ${differences.value[flatTarget.value === 4 ? 0 : flatTarget.value]!.toFixed(3)}；右侧小分布图里，各城市的 pᵢⱼ 正向均匀值 1/6 靠拢。` : '熵越低，说明该列分布越不均匀、区分度越高。'}`
  } else {
    codeLine.value = 5
    narration.value = '第 4 步：用差异系数归一化得到权重。条形上的竖刻度是「未拉平」时的基准权重：越过刻度说明这一列被拉平后权重反而升了，因为别的列分走了更多份额。'
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  if (flatTarget.value === 4) {
    const baseAvg =
      baselineDifferences.value.reduce((sum, value) => sum + value, 0) / indicators.length
    const currentAvg =
      differences.value.reduce((sum, value) => sum + value, 0) / indicators.length
    narration.value = `全部指标同时压平 ${flatness.value}%：平均 dⱼ ${baseAvg.toFixed(3)} → ${currentAvg.toFixed(3)}。${result.value.degenerate ? '所有列都成了常数，权重回退为等权。' : '小分布图以人均 GDP 为代表，d/w 曲线显示平均值。'}`
  } else {
    narration.value = `「${targetName.value}」拉平 ${flatness.value}%：列内平均偏离 ${targetSpread.value!.before.toFixed(1)} → ${targetSpread.value!.after.toFixed(1)}；dⱼ ${baselineDifferences.value[flatTarget.value]!.toFixed(3)} → ${differences.value[flatTarget.value]!.toFixed(3)}，权重 ${(baseline.value.weights[flatTarget.value]! * 100).toFixed(1)}% → ${(result.value.weights[flatTarget.value]! * 100).toFixed(1)}%。小分布图与 d/w 曲线同步更新。`
  }
  frame.drawNow()
}

watch([flatTarget, flatness], reset)

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const compact = stage.width < 560
  const originX = compact ? 56 : 62
  const cellW = compact
    ? Math.max(22, Math.min(56, (stage.width - originX - 8) / indicators.length))
    : 52
  const cellH = compact ? 20 : 36
  const originY = compact ? 74 : 62
  const accent = palette.category.evaluation
  const matrixBottom = originY + samples.length * cellH

  const shown =
    stepIndex.value === 0
      ? matrix.value
      : stepIndex.value === 1
        ? result.value.normalized
        : stepIndex.value === 2
          ? result.value.normalized.map((row) => {
              const sums = indicators.map((_, column) =>
                result.value.normalized.reduce((total, item) => total + item[column]!, 0),
              )
              return row.map((value, column) => value / Math.max(1e-9, sums[column]!))
            })
          : result.value.normalized

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(
    stepIndex.value === 0
      ? compact
        ? '原始指标矩阵'
        : '原始指标矩阵（+ 越大越好，− 越小越好）'
      : stepIndex.value === 2
        ? '占比矩阵 pᵢⱼ'
        : '极差归一化矩阵',
    originX - 44,
    compact ? 20 : 30,
  )

  indicators.forEach((label, index) => {
    const flattening = flatTarget.value === 4 || flatTarget.value === index
    ctx.fillStyle = flattening ? palette.brand : palette.subtle
    ctx.font = `${flattening ? '600 ' : ''}10px system-ui, sans-serif`
    const text = `${label}${directions[index] === -1 ? ' ↓' : ' ↑'}`
    const centerX = originX + index * cellW + cellW / 2
    if (cellW < 44) {
      // 窄屏单元格变窄，表头竖排，避免相邻标签互相覆盖
      ctx.save()
      ctx.translate(centerX, originY - 8)
      ctx.rotate(-Math.PI / 2)
      ctx.textAlign = 'left'
      ctx.fillText(text, 0, 0)
      ctx.restore()
    } else {
      ctx.textAlign = 'center'
      ctx.fillText(text, centerX, originY - 10)
    }
  })
  ctx.textAlign = 'left'

  samples.forEach((label, index) => {
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(label, originX - 8, originY + index * cellH + cellH / 2 + 3)
  })
  ctx.textAlign = 'left'

  shown.forEach((row, rowIndex) => {
    row.forEach((value, columnIndex) => {
      const x = originX + columnIndex * cellW
      const y = originY + rowIndex * cellH
      const flattening = flatTarget.value === 4 || flatTarget.value === columnIndex
      ctx.fillStyle = palette.paper
      ctx.fillRect(x, y, cellW - 2, cellH - 2)
      ctx.globalAlpha = 0.04 + Math.min(1, Math.abs(value)) * 0.22
      ctx.fillStyle = accent
      ctx.fillRect(x, y, cellW - 2, cellH - 2)
      ctx.globalAlpha = 1
      ctx.strokeStyle = flattening ? palette.brand : palette.line
      ctx.lineWidth = flattening ? 1.4 : 1
      ctx.strokeRect(x, y, cellW - 2, cellH - 2)
      ctx.lineWidth = 1
      ctx.fillStyle = palette.ink
      ctx.font = '10px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(
        Math.abs(value) >= 10 ? value.toFixed(0) : value.toFixed(2),
        x + cellW / 2 - 1,
        y + cellH / 2 + 3,
      )
      ctx.textAlign = 'left'
    })
  })

  // 右侧（窄屏在矩阵下方）合并成一张表：指标 / 差异系数 / 权重
  const tableX = compact ? 12 : originX + indicators.length * cellW + 32
  const tableTop = compact ? matrixBottom + 16 : 30
  const labelW = compact ? 40 : 56
  const valueW = compact ? 26 : 40
  const trackW = Math.max(
    16,
    (stage.width - tableX - labelW - valueW * 2 - (compact ? 8 : 24)) / 2,
  )
  const differenceX = tableX + labelW
  const weightX = differenceX + trackW + valueW + (compact ? 6 : 12)
  const rowH = compact ? 18 : 30

  if (tableX + labelW + trackW * 2 + valueW * 2 + 4 > stage.width) return

  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('指标', tableX, tableTop)
  ctx.fillText(
    stepIndex.value >= 3 ? '差异系数 dⱼ = 1 − eⱼ' : '差异系数 dⱼ',
    differenceX,
    tableTop,
  )
  ctx.fillText(
    stepIndex.value >= 4 ? '权重 wⱼ（刻度 = 基准）' : '权重 wⱼ',
    weightX,
    tableTop,
  )

  indicators.forEach((label, index) => {
    const y = tableTop + 10 + index * rowH
    const difference = differences.value[index]!
    const weight = result.value.weights[index]!
    const baseWeight = baseline.value.weights[index]!
    const flattening = flatTarget.value === 4 || flatTarget.value === index

    ctx.fillStyle = flattening ? palette.brand : palette.subtle
    ctx.font = `${flattening ? '600 ' : ''}10px system-ui, sans-serif`
    ctx.fillText(label, tableX, y + 8)

    ctx.fillStyle = palette.paper3
    ctx.fillRect(differenceX, y, trackW, 7)
    if (stepIndex.value >= 3) {
      ctx.fillStyle = palette.equiv
      ctx.fillRect(differenceX, y, trackW * Math.min(1, difference / maxDifference.value), 7)
    }
    ctx.fillStyle = stepIndex.value >= 3 ? palette.ink : palette.subtle
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(
      stepIndex.value >= 3 ? difference.toFixed(3) : '—',
      differenceX + trackW + 2,
      y + 7,
    )

    ctx.fillStyle = palette.paper3
    ctx.fillRect(weightX, y, trackW, 7)
    if (stepIndex.value >= 4) {
      ctx.fillStyle = accent
      ctx.fillRect(weightX, y, trackW * Math.min(1, weight / maxWeight.value), 7)
      // 基准刻度：越过说明拉平这一列反而让它分到更多权重
      const tickX = weightX + trackW * Math.min(1, baseWeight / maxWeight.value)
      ctx.strokeStyle = palette.lineStrong
      ctx.beginPath()
      ctx.moveTo(tickX, y - 2)
      ctx.lineTo(tickX, y + 9)
      ctx.stroke()
    }
    ctx.fillStyle = stepIndex.value >= 4 ? palette.ink : palette.subtle
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(
      stepIndex.value >= 4 ? `${(weight * 100).toFixed(1)}%` : '—',
      weightX + trackW + 2,
      y + 7,
    )
  })

  const noteY = tableTop + 10 + indicators.length * rowH + 12
  if (noteY < stage.height - 8) {
    if (result.value.degenerate) {
      ctx.fillStyle = palette.danger
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText('所有差异系数为 0：没有区分力，权重回退为等权', tableX, noteY)
    } else if (flatTarget.value !== 4) {
      ctx.fillStyle = palette.subtle
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText(
        `拉平「${targetName.value}」：列内平均偏离 ${targetSpread.value!.before.toFixed(1)} → ${targetSpread.value!.after.toFixed(1)}（保留极值，只压中间值）`,
        tableX,
        noteY,
      )
    }
  }

  // 小分布图：拉平前后的 pᵢⱼ 分布；小曲线：dⱼ、wⱼ 随拉平程度的变化
  const panelTop = noteY + 12
  const panelHeight = stage.height - 8 - panelTop
  if (panelHeight < 54) return
  const panelWidth = stage.width - tableX - 10
  const distWidth = Math.max(70, panelWidth * 0.42)
  const distX = tableX
  const labelPad = 14
  const plotX = distX + labelPad
  const plotWidth = Math.max(30, distWidth - labelPad - 8)
  const plotTop = panelTop + 12
  const plotHeight = panelHeight - 16
  const pValues = [
    distribution.value.uniform,
    ...distribution.value.before,
    ...distribution.value.after,
  ]
  const maxP = Math.max(...pValues) * 1.15

  ctx.fillStyle = palette.muted
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText(
    `该列 pᵢⱼ 分布（○ 拉平前 · ● 当前 · 虚线 = 均匀 ${(distribution.value.uniform * 100).toFixed(1)}%）`,
    distX,
    panelTop + 2,
  )
  const uniformX = plotX + (distribution.value.uniform / maxP) * plotWidth
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = palette.lineStrong
  ctx.beginPath()
  ctx.moveTo(uniformX, plotTop)
  ctx.lineTo(uniformX, plotTop + plotHeight)
  ctx.stroke()
  ctx.setLineDash([])
  samples.forEach((label, index) => {
    const y = plotTop + ((index + 0.5) / samples.length) * plotHeight
    const beforeX = plotX + (distribution.value.before[index]! / maxP) * plotWidth
    const afterX = plotX + (distribution.value.after[index]! / maxP) * plotWidth
    ctx.strokeStyle = palette.line
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(beforeX, y)
    ctx.lineTo(afterX, y)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(beforeX, y, 2.6, 0, Math.PI * 2)
    ctx.strokeStyle = palette.subtle
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(afterX, y, 2.8, 0, Math.PI * 2)
    ctx.fillStyle = flatTarget.value === 4 || flatTarget.value === distribution.value.index
      ? palette.brand
      : accent
    ctx.fill()
    ctx.fillStyle = palette.subtle
    ctx.font = '8px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(label.replace(' 市', ''), distX + labelPad - 3, y + 3)
  })
  ctx.textAlign = 'left'

  const curveX = distX + distWidth + 10
  const curveWidth = Math.max(60, stage.width - 10 - curveX)
  const curveHeight = (panelHeight - 34) / 2
  const drawTrace = (
    key: 'difference' | 'weight',
    top: number,
    color: string,
    label: string,
  ): void => {
    const values = trajectory.value.map((point) => point[key])
    const low = Math.min(...values)
    const high = Math.max(...values)
    const span = Math.max(1e-6, high - low)
    const x = (flat: number): number => curveX + (flat / 100) * curveWidth
    const y = (value: number): number =>
      top + curveHeight - 4 - ((value - low) / span) * (curveHeight - 10)
    ctx.strokeStyle = palette.line
    ctx.lineWidth = 1
    ctx.strokeRect(curveX, top, curveWidth, curveHeight)
    ctx.beginPath()
    trajectory.value.forEach((point, index) => {
      const pxValue = x(point.flat)
      const pyValue = y(point[key])
      if (index === 0) ctx.moveTo(pxValue, pyValue)
      else ctx.lineTo(pxValue, pyValue)
    })
    ctx.strokeStyle = color
    ctx.lineWidth = 1.6
    ctx.stroke()
    const markerX = x(flatness.value)
    const markerValue = values[Math.round(flatness.value / 5)] ?? values[0]!
    const markerY = y(markerValue)
    ctx.beginPath()
    ctx.arc(markerX, markerY, 3, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    ctx.fillStyle = palette.subtle
    ctx.font = '8px system-ui, sans-serif'
    ctx.fillText(label, curveX + 3, top + 9)
    ctx.fillStyle = color
    ctx.fillText(
      key === 'weight' ? `${(markerValue * 100).toFixed(1)}%` : markerValue.toFixed(3),
      curveX + curveWidth - 30,
      top + 9,
    )
  }
  ctx.fillStyle = palette.muted
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText('dⱼ / wⱼ 随拉平程度（横轴 %）', curveX, panelTop + 2)
  drawTrace('difference', panelTop + 10, palette.equiv, 'd')
  drawTrace('weight', panelTop + 10 + curveHeight + 6, accent, 'w')
}
</script>

<template>
  <VizFrame
    title="熵权法 · 让数据自己决定权重"
    subtitle="把一列中间值向均值压平：小分布图与 d/w 曲线同步变化；全常量时回退等权"
    stage-label="熵权法矩阵与权重动画"
    :narration="narration"
    :pseudocode="[
      '按指标方向正向化后做极差归一化 $X^{\\prime}$',
      'for 每个指标 $j$:',
      '  $p_{ij} \\leftarrow x^{\\prime}_{ij} / \\sum_i x^{\\prime}_{ij}$',
      '  $e_j \\leftarrow -k \\sum_i p_{ij} \\ln p_{ij}$',
      '  $d_j \\leftarrow 1 - e_j$',
      '$w_j \\leftarrow d_j / \\sum d_j$',
      '返回 $w$（若所有 $d_j = 0$ 则回退等权）',
    ]"
    :code-line="codeLine"
    :metrics="metrics"
    :playing="playing"
    :done="done"
    :speed="speed"
    @toggle="toggle"
    @step="frame.stepOnce"
    @reset="reset"
    @update:speed="setSpeed"
  >
    <template #canvas>
      <canvas
        :ref="bindCanvas"
        class="h-[430px] w-full sm:h-[460px] lg:h-[500px]"
        role="img"
        aria-label="熵权法动画：左侧是城市指标矩阵热力图，右侧是差异系数与权重条形图；下方小分布图对比拉平前后的 pᵢⱼ，小曲线显示 dⱼ 与 wⱼ 随拉平程度的变化。"
      />
    </template>

    <template #legend>
      <span>↑ 正向指标，↓ 负向指标</span>
      <span>蓝色列 = 正在拉平的指标</span>
      <span>小分布图：○ 拉平前 · ● 当前，向 1/6 靠拢</span>
      <span>权重条上的竖刻度 = 未拉平时的基准权重</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="text-ink-muted">拉平哪一列</span>
        <select
          v-model.number="flatTarget"
          class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs"
        >
          <option v-for="(label, index) in indicators" :key="label" :value="index">
            {{ label }}{{ directions[index] === -1 ? '（负向）' : '（正向）' }}
          </option>
          <option :value="4">全部指标（观察等权回退）</option>
        </select>
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>拉平程度</span><span class="num">{{ flatness }}%</span>
        </span>
        <input
          v-model.number="flatness"
          type="range"
          min="0"
          max="100"
          step="5"
          class="mt-1 w-full accent-brand"
        />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        拉平 = 把该列中间值按比例挪向列均值，保留最小值和最大值——只做整体线性压缩会被极差归一化抵消，
        数据形状不变，dⱼ 也不会动。保留极值时 dⱼ 只能小幅下降（人均 GDP 约 0.156 → 0.129），
        拉到底让整列变成常数，差异系数才归零、权重为 0。这正是「常量列无区分力」的边界。
      </p>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        能说明「离散度大未必更重要」：当前 dⱼ 最大的列是「{{ mostDispersed }}」，权重也最高，
        但这只是这批样本里它拉得最开；若差异来自噪声或量纲，熵权仍会给它高分。拉平某列后其他列权重上升，
        也不是它们变得更重要，而是分母 Σd 变小了。
      </p>
      <p v-if="result.degenerate" class="text-[11px] leading-relaxed text-equiv">
        所有列都没有差异：dⱼ 全为 0，权重按指标数平均分配。这是回退，不是「重要度相同」的结论。
      </p>
    </template>
  </VizFrame>
</template>
