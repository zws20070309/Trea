<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { makeAnovaGroups, oneWayAnova } from '@/algorithms/anova'
import type { MetricItem } from './types'

const palette = readPalette()
const effect = ref(1)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '三个班的成绩箱线图摆在一起。方差分析要回答：班与班之间的均值差，够不够大，大到不像随机波动造成的？',
)

const groups = computed(() => makeAnovaGroups(effect.value))
const result = computed(() => oneWayAnova(groups.value))
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '组间 SS_A', value: result.value.ssa.toFixed(1) },
  { label: '组内 SS_E', value: result.value.sse.toFixed(1) },
  { label: 'F 值', value: Number.isFinite(result.value.f) ? result.value.f.toFixed(2) : '∞' },
  { label: 'η² 解释率', value: `${(result.value.eta2 * 100).toFixed(1)}%` },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = `F=${Number.isFinite(result.value.f) ? result.value.f.toFixed(2) : '∞'}，组间差异解释了 ${(result.value.eta2 * 100).toFixed(1)}% 的总波动。F 越大，越有理由认为三个班的均值不全相等。`
    codeLine.value = 6
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：把观测按班级分成三组。每组有自己的均值与波动，组内波动就是随机误差的直观来源。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = `第 2 步：总均值是 ${result.value.grandMean.toFixed(1)} 分。组均值离总均值越远，组间平方和 SS_A 越大；当前 SS_A=${result.value.ssa.toFixed(1)}。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 4
    narration.value = `第 3 步：组内平方和 SS_E=${result.value.sse.toFixed(1)}，衡量每个分数离自己班均值的距离。它是 F 的分母。`
  } else {
    codeLine.value = 5
    narration.value = `第 4 步：F = (SS_A/(s−1)) / (SS_E/(n−s)) = ${Number.isFinite(result.value.f) ? result.value.f.toFixed(2) : '∞'}。F 远大于 1，说明组间差异相对组内误差更突出。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '三个班的成绩箱线图摆在一起。方差分析要回答：班与班之间的均值差，够不够大，大到不像随机波动造成的？'
  frame.drawNow()
}

watch(effect, reset)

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

  const left = 52
  const top = 30
  const width = stage.width - 86
  const height = stage.height - 92
  const minScore = 40
  const maxScore = 92
  const py = (value: number): number => top + ((maxScore - value) / (maxScore - minScore)) * height

  ctx.strokeStyle = palette.line
  ctx.strokeRect(left, top, width, height)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  for (let score = 40; score <= 90; score += 10) {
    ctx.globalAlpha = 0.25
    ctx.beginPath()
    ctx.moveTo(left, py(score))
    ctx.lineTo(left + width, py(score))
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillText(String(score), left - 26, py(score) + 3)
  }
  ctx.fillText('分数', left - 38, top - 10)

  const groupWidth = width / Math.max(1, groups.value.length)
  groups.value.forEach((group, groupIndex) => {
    const sorted = [...group.values].sort((a, b) => a - b)
    const min = sorted[0] ?? 0
    const max = sorted[sorted.length - 1] ?? 0
    const q1 = percentile(sorted, 0.25)
    const median = percentile(sorted, 0.5)
    const q3 = percentile(sorted, 0.75)
    const centerX = left + groupWidth * (groupIndex + 0.5)
    const boxWidth = Math.min(56, groupWidth * 0.42)

    ctx.globalAlpha = stepIndex.value >= 1 ? 1 : 0.6
    ctx.strokeStyle = palette.lineStrong
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(centerX, py(max))
    ctx.lineTo(centerX, py(q3))
    ctx.moveTo(centerX, py(q1))
    ctx.lineTo(centerX, py(min))
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(centerX - boxWidth / 2, py(max))
    ctx.lineTo(centerX + boxWidth / 2, py(max))
    ctx.moveTo(centerX - boxWidth / 2, py(min))
    ctx.lineTo(centerX + boxWidth / 2, py(min))
    ctx.stroke()

    ctx.fillStyle = palette.paper
    ctx.globalAlpha = 0.85
    ctx.fillRect(centerX - boxWidth / 2, py(q3), boxWidth, Math.max(2, py(q1) - py(q3)))
    ctx.globalAlpha = 1
    ctx.strokeStyle = palette.category.data
    ctx.lineWidth = 1.6
    ctx.strokeRect(centerX - boxWidth / 2, py(q3), boxWidth, Math.max(2, py(q1) - py(q3)))
    ctx.beginPath()
    ctx.moveTo(centerX - boxWidth / 2, py(median))
    ctx.lineTo(centerX + boxWidth / 2, py(median))
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 2
    ctx.stroke()

    for (const value of group.values) {
      ctx.beginPath()
      ctx.arc(centerX + ((value * 7) % 10) - 5, py(value), 1.6, 0, Math.PI * 2)
      ctx.fillStyle = palette.category.data
      ctx.globalAlpha = 0.45
      ctx.fill()
      ctx.globalAlpha = 1
    }

    const mean = group.values.reduce((sum, value) => sum + value, 0) / Math.max(1, group.values.length)
    if (stepIndex.value >= 2) {
      ctx.beginPath()
      ctx.moveTo(centerX - boxWidth / 2 - 6, py(mean))
      ctx.lineTo(centerX + boxWidth / 2 + 6, py(mean))
      ctx.strokeStyle = palette.win
      ctx.lineWidth = 2
      ctx.stroke()
    }

    ctx.fillStyle = palette.muted
    ctx.font = '11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(group.label, centerX, top + height + 22)
    ctx.textAlign = 'left'
  })

  if (stepIndex.value >= 2) {
    ctx.setLineDash([5, 5])
    ctx.strokeStyle = palette.ink
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    ctx.moveTo(left, py(result.value.grandMean))
    ctx.lineTo(left + width, py(result.value.grandMean))
    ctx.stroke()
    ctx.setLineDash([])
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.ink
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`总均值 ${result.value.grandMean.toFixed(1)}`, left + width - 90, py(result.value.grandMean) - 6)
  }

  if (stepIndex.value >= 3) {
    const barX = left + 10
    const barY = top + height - 54
    const ssATotal = Math.max(1e-9, result.value.ssa + result.value.sse)
    const barWidth = 240
    ctx.fillStyle = palette.category.data
    ctx.fillRect(barX, barY, (result.value.ssa / ssATotal) * barWidth, 10)
    ctx.fillStyle = palette.lineStrong
    ctx.fillRect(barX + (result.value.ssa / ssATotal) * barWidth, barY, (result.value.sse / ssATotal) * barWidth, 10)
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText('组间', barX, barY - 6)
    ctx.fillText('组内', barX + barWidth - 24, barY - 6)
  }
}

function percentile(sorted: number[], ratio: number): number {
  if (sorted.length === 0) return 0
  const index = (sorted.length - 1) * ratio
  const lower = Math.floor(index)
  const upper = Math.ceil(index)
  const weight = index - lower
  return (sorted[lower] ?? 0) * (1 - weight) + (sorted[upper] ?? 0) * weight
}
</script>

<template>
  <VizFrame
    title="方差分析 · 组间差异够不够大"
    subtitle="三个班的箱线图；绿色横线是组均值，虚线是总均值"
    stage-label="单因素方差分析动画"
    :narration="narration"
    :pseudocode="[
      '输入 s 组观测数据',
      '计算总均值、组均值',
      'SS_T ← Σ(x−总均值)²',
      'SS_A ← Σ n_i(组均值−总均值)²',
      'SS_E ← Σ Σ(x−组均值)²',
      'F ← (SS_A/(s−1)) / (SS_E/(n−s))',
      '与 F 临界值比较，判断显著性',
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
        class="h-[330px] w-full sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="方差分析动画：三个班的箱线图、组均值与总均值。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-win" /> 组均值</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t border-dashed border-ink" /> 总均值</span>
      <span>箱子越高，组内波动越大</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>组间差异强度</span><span class="num">{{ effect.toFixed(1) }}</span>
        </span>
        <input v-model.number="effect" type="range" min="0" max="1.6" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        组内波动固定，调节组均值间隔。差异越小，F 越接近 1，越难说明班级之间存在真实差异。
      </p>
    </template>
  </VizFrame>
</template>
