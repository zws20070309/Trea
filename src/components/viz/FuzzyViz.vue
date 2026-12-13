<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { fuzzyCenters, fuzzyEvaluate, fuzzyLevels, fuzzyMembership } from '@/algorithms/evaluation'
import type { MetricItem } from './types'

const palette = readPalette()
const factors = ['教学质量', '科研水平', '服务体验']
const weights = [0.5, 0.3, 0.2]
const scores = reactive([82, 68, 74])
const factor = ref(0)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '三个因素、五个评语等级。每个分数对五档都有隶属度且行和为 1；最低档 0–10 与最高档 90–100 用肩形饱和，不再硬切。',
)

const result = computed(() => fuzzyEvaluate(scores, weights))
const currentMembership = computed(() => result.value.memberships[factor.value] ?? [])
/** 末端扫描：把当前因素得分直接推到 90–100，观察最高档的平顶 */
const scanEnd = ref(95)
function applyScan(value: number): void {
  scanEnd.value = value
  scores[factor.value] = value
}
/** 加权合成曲线：横轴每一分都用同一个 fuzzyEvaluate 计算，和右侧条形、综合得分同源 */
const compositeCurve = computed(() => {
  const baseScores = [...scores]
  return Array.from({ length: 101 }, (_, value) => {
    const probe = [...baseScores]
    probe[factor.value] = value
    return fuzzyEvaluate(probe, weights).score / 100
  })
})
const monotone = computed(() =>
  compositeCurve.value.every(
    (value, index) => index === 0 || value >= compositeCurve.value[index - 1]! - 1e-9,
  ),
)
const plateau = computed(() => {
  const start = compositeCurve.value[90]!
  const end = compositeCurve.value[100]!
  return { start, end, flat: Math.abs(end - start) < 1e-9 }
})
const currentComposite = computed(
  () => compositeCurve.value[Math.round(scores[factor.value] ?? 0)] ?? result.value.score / 100,
)

const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '综合得分', value: result.value.score.toFixed(1) },
  { label: '综合等级', value: fuzzyLevels[result.value.level] ?? '—' },
  { label: '最大隶属度', value: Math.max(...result.value.aggregated).toFixed(3) },
  {
    label: '合成曲线单调',
    value: monotone.value ? '单调不减 ✓' : '出现回落 ✗',
  },
  {
    label: '90→100 合成',
    value: `${(plateau.value.start * 100).toFixed(1)} → ${(plateau.value.end * 100).toFixed(1)}${plateau.value.flat ? ' 平顶' : ''}`,
  },
])

function step(): boolean {
  if (stepIndex.value >= 5) {
    narration.value = `综合隶属度 B 已归一化。加权得分 ${result.value.score.toFixed(1)}，最像「${fuzzyLevels[result.value.level]}」。黑色曲线是加权合成得分/100：它由同一个 fuzzyEvaluate 逐分采样得到，${monotone.value ? '全程单调不减' : '出现非单调'}；90–100 段合成得分 ${(plateau.value.start * 100).toFixed(1)} → ${(plateau.value.end * 100).toFixed(1)}，${plateau.value.flat ? '已经进入平顶——最高档隶属度饱和为 1，再高的原始分也不会抬高综合分。' : '仍有变化。'}`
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
    narration.value = `第 5 步：用等级中心 10/30/50/70/90 对 B 加权，得到综合得分 ${result.value.score.toFixed(1)}，最大隶属等级为「${fuzzyLevels[result.value.level]}」。拖动「末端扫描 90–100」，竖线右移但黑色合成曲线走平。`
  }
  return stepIndex.value < 5
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '三个因素、五个评语等级。每个分数对五档都有隶属度且行和为 1；最低档 0–10 与最高档 90–100 用肩形饱和，不再硬切。'
  frame.drawNow()
}

watch(() => [...scores], reset, { deep: true })
watch(
  () => scores[factor.value],
  (value) => {
    if (typeof value === 'number' && value >= 90) scanEnd.value = value
  },
)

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
  const centers = fuzzyCenters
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
  ctx.fillText('隶属度 / 合成得分÷100', 8, top + 10)

  // 90–100 平顶区：最高档肩形饱和，合成曲线在这里走平
  ctx.fillStyle = palette.win
  ctx.globalAlpha = 0.1
  ctx.fillRect(px(90), top, px(100) - px(90), chartHeight)
  ctx.globalAlpha = 1
  ctx.strokeStyle = palette.win
  ctx.setLineDash([2, 3])
  ctx.beginPath()
  ctx.moveTo(px(90), top)
  ctx.lineTo(px(90), top + chartHeight)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.win
  ctx.font = '9px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('90–100 平顶', px(100) - 3, top + 12)
  ctx.textAlign = 'left'

  centers.forEach((center, index) => {
    ctx.beginPath()
    for (let value = 0; value <= 100; value += 1) {
      const membership = fuzzyMembership(value, index)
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

  // 第六条：加权合成曲线（与右侧条形、综合得分共用 fuzzyEvaluate）
  ctx.beginPath()
  compositeCurve.value.forEach((value, index) => {
    const x = px(index)
    const y = py(value)
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.strokeStyle = palette.ink
  ctx.lineWidth = 2.2
  ctx.stroke()
  ctx.fillStyle = palette.ink
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(
    `加权合成 ${monotone.value ? '单调 ✓' : '非单调 ✗'}`,
    left + 8,
    top + chartHeight - 8,
  )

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

  // 合成曲线上的当前点：分数继续加、点却几乎不动，就是饱和
  ctx.beginPath()
  ctx.arc(px(score), py(currentComposite.value), 5, 0, Math.PI * 2)
  ctx.fillStyle = palette.ink
  ctx.fill()
  ctx.strokeStyle = palette.paper
  ctx.lineWidth = 1.4
  ctx.stroke()
  ctx.fillStyle = palette.ink
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText(
    `合成 ${(currentComposite.value * 100).toFixed(1)}`,
    Math.min(px(score) + 6, left + chartWidth - 58),
    Math.max(top + 24, py(currentComposite.value) - 6),
  )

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
    subtitle="五条隶属曲线 + 一条加权合成曲线；把横轴扫到 90–100，看平顶区分数饱和"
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
        class="h-[360px] w-full sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="模糊综合评价动画：左侧五条隶属函数曲线（两端肩形饱和）与一条黑色加权合成曲线，90–100 为平顶区；右侧显示各评语等级的隶属度或综合隶属向量。"
      />
    </template>

    <template #legend>
      <span>五个等级：很差 / 较差 / 一般 / 较好 / 很好</span>
      <span>黑线 = 加权合成得分 ÷ 100（与条形、得分同一套计算）</span>
      <span>绿框 90–100：最高档饱和，合成曲线走平</span>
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
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>末端扫描（设为 90–100）</span><span class="num">{{ scanEnd }}</span>
        </span>
        <input
          :value="scanEnd"
          type="range"
          min="90"
          max="100"
          step="1"
          class="mt-1 w-full accent-brand"
          @input="applyScan(Number(($event.target as HTMLInputElement).value))"
        />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        权重：{{ factors.map((label, index) => `${label} ${weights[index]}`).join('，') }}。
        黑线由 fuzzyEvaluate 逐分采样得到，和右侧条形、综合得分同源；它全程单调不减，90–100 段进入平顶，
        因为最高档的肩形隶属度已经饱和为 1。继续加分不会让综合分上升，这是等级设计的结果，不是算错。
      </p>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        扫描只改当前因素的得分，另外两个因素保持原值，所以合成曲线是「其他条件不变」的切片。
      </p>
    </template>
  </VizFrame>
</template>
