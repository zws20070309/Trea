<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { fuzzyEvaluate, fuzzyLevels, triangularMembership } from '@/algorithms/evaluation'
import type { MetricItem } from './types'

const palette = readPalette()
const factors = ['教学质量', '科研水平', '服务体验']
const weights = [0.5, 0.3, 0.2]
const scores = reactive([82, 68, 74])
const factor = ref(0)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '三个因素、五个评语等级。每个分数对「很差」到「很好」都有不同程度的隶属，而不是硬切到某一档。',
)

const result = computed(() => fuzzyEvaluate(scores, weights))
const currentMembership = computed(() => result.value.memberships[factor.value] ?? [])

const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '综合得分', value: result.value.score.toFixed(1) },
  { label: '综合等级', value: fuzzyLevels[result.value.level] ?? '—' },
  { label: '最大隶属度', value: Math.max(...result.value.aggregated).toFixed(3) },
  { label: '因素数', value: String(factors.length) },
])

function step(): boolean {
  if (stepIndex.value >= 5) {
    narration.value = `综合隶属度 B 已归一化。加权得分 ${result.value.score.toFixed(1)}，最像「${fuzzyLevels[result.value.level]}」。最大隶属度 ${Math.max(...result.value.aggregated).toFixed(3)}；如果最大值不突出，说明结论本身是模糊的。`
    codeLine.value = 6
    return false
  }
  stepIndex.value++
  if (stepIndex.value <= 3) {
    codeLine.value = 2
    const index = stepIndex.value - 1
    factor.value = index
    narration.value = `第 ${stepIndex.value} 步：因素「${factors[index]}」得分 ${scores[index]}，对五个等级的隶属度分别为 ${result.value.memberships[index]!.map((value) => value.toFixed(2)).join(' / ')}。`
  } else if (stepIndex.value === 4) {
    codeLine.value = 3
    narration.value = '第 4 步：用权重把三个因素的隶属度加权合成，得到综合隶属向量 B，再归一化。'
  } else {
    codeLine.value = 5
    narration.value = `第 5 步：用等级中心 10/30/50/70/90 对 B 加权，得到综合得分 ${result.value.score.toFixed(1)}，最大隶属等级为「${fuzzyLevels[result.value.level]}」。`
  }
  return stepIndex.value < 5
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  factor.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '三个因素、五个评语等级。每个分数对「很差」到「很好」都有不同程度的隶属，而不是硬切到某一档。'
  frame.drawNow()
}

watch(() => [...scores], reset, { deep: true })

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
  const left = 46
  const top = 34
  const chartWidth = compact
    ? Math.max(110, stage.width * 0.5 - 26)
    : Math.min(420, stage.width * 0.55)
  const chartHeight = stage.height - 108
  const centers = [10, 30, 50, 70, 90]
  const px = (value: number): number => left + (value / 100) * chartWidth
  const py = (value: number): number => top + chartHeight - value * chartHeight

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, chartWidth, chartHeight)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  for (let value = 0; value <= 100; value += 20) {
    ctx.fillText(String(value), px(value) - 6, top + chartHeight + 16)
  }
  ctx.fillText('分数', left + chartWidth / 2 - 12, top + chartHeight + 32)
  ctx.fillText('隶属度', 8, top + 10)

  centers.forEach((center, index) => {
    ctx.beginPath()
    for (let value = 0; value <= 100; value += 1) {
      const membership = triangularMembership(value, center)
      const x = px(value)
      const y = py(membership)
      if (value === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = palette.series[index % palette.series.length]!
    ctx.lineWidth = 1.6
    ctx.globalAlpha = 0.8
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.series[index % palette.series.length]!
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(fuzzyLevels[index]!, px(center), top + chartHeight + 48)
    ctx.textAlign = 'left'
  })

  const score = scores[factor.value] ?? 0
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = palette.brand
  ctx.beginPath()
  ctx.moveTo(px(score), top)
  ctx.lineTo(px(score), top + chartHeight)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.brand
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(`${factors[factor.value]} ${score} 分`, Math.min(px(score) + 4, left + chartWidth - 80), top + 12)

  currentMembership.value.forEach((membership, index) => {
    if (membership <= 0) return
    ctx.beginPath()
    ctx.arc(px(score), py(membership), 4, 0, Math.PI * 2)
    ctx.fillStyle = palette.series[index % palette.series.length]!
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.4
    ctx.stroke()
  })

  const barsX = left + chartWidth + (compact ? 12 : 46)
  const barsWidth = Math.max(80, stage.width - barsX - (compact ? 14 : 26))
  const labelWidth = compact ? 30 : 34
  const valueWidth = compact ? 28 : 42
  const trackX = barsX + labelWidth
  const trackWidth = Math.max(12, barsWidth - labelWidth - valueWidth)
  const showAggregated = stepIndex.value >= 4
  const values = showAggregated ? result.value.aggregated : currentMembership.value
  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(showAggregated ? '综合隶属度 B' : `因素：${factors[factor.value]}`, barsX, 24)

  fuzzyLevels.forEach((label, index) => {
    const y = 48 + index * 42
    const value = values[index] ?? 0
    ctx.fillStyle = palette.subtle
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(label, barsX, y + 11)
    ctx.fillStyle = palette.paper3
    ctx.fillRect(trackX, y, trackWidth, 10)
    ctx.fillStyle = palette.series[index % palette.series.length]!
    ctx.fillRect(trackX, y, trackWidth * Math.min(1, value), 10)
    ctx.fillStyle = palette.ink
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(value.toFixed(2), trackX + trackWidth + 2, y + 11)
  })

  if (showAggregated) {
    ctx.fillStyle = palette.muted
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(
      compact
        ? `得分 ${result.value.score.toFixed(1)} · ${fuzzyLevels[result.value.level]}`
        : `加权得分 ${result.value.score.toFixed(1)} · 最像「${fuzzyLevels[result.value.level]}」`,
      barsX,
      48 + fuzzyLevels.length * 42 + 12,
    )
  }
}
</script>

<template>
  <VizFrame
    title="模糊综合评价 · 隶属度而不是硬切分"
    subtitle="五个三角隶属函数；竖线是当前因素得分，右侧是隶属度或综合结果"
    stage-label="模糊综合评价动画"
    :narration="narration"
    :pseudocode="[
      '输入 $U, V$，权重 $A$',
      'for 每个因素 $u_i$:',
      '  计算对每个评语 $v_j$ 的隶属度 $r_{ij}$',
      '$B \\leftarrow A \\circ R$',
      '$level \\leftarrow \\operatorname{argmax} B$',
      '$score \\leftarrow (\\sum_j b_j v_j) / (\\sum_j b_j)$',
      '返回 $B, level, score$',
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
        aria-label="模糊综合评价动画：左侧五条三角隶属函数曲线与当前得分竖线，右侧显示各评语等级的隶属度或综合隶属向量。"
      />
    </template>

    <template #legend>
      <span>五个等级：很差 / 较差 / 一般 / 较好 / 很好</span>
      <span>三角隶属函数宽度 20</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="text-ink-muted">查看因素</span>
        <select v-model.number="factor" class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs">
          <option v-for="(label, index) in factors" :key="label" :value="index">{{ label }}</option>
        </select>
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>{{ factors[factor] }}得分</span><span class="num">{{ scores[factor] }}</span>
        </span>
        <input v-model.number="scores[factor]" type="range" min="0" max="100" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        权重：{{ factors.map((label, index) => `${label} ${weights[index]}`).join('，') }}。
        改变得分或因素会重置动画。
      </p>
    </template>
  </VizFrame>
</template>
