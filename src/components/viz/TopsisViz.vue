<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { topsis } from '@/algorithms/evaluation'
import type { MetricItem } from './types'

const palette = readPalette()
const alternatives = ['A', 'B', 'C', 'D', 'E']
const criteria = ['价格', '距离', '评分']
const directions = [-1, -1, 1]
const raw: number[][] = [
  [320, 12, 78],
  [280, 18, 72],
  [360, 9, 85],
  [300, 22, 69],
  [260, 15, 75],
]

const priceWeight = ref(0.4)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '五个方案、三个指标。价格与距离越小越好，评分越大越好。播放后先归一化加权，再比较每个方案到正/负理想解的距离。',
)

const weightVector = computed(() => {
  const first = priceWeight.value
  const rest = (1 - first) / 2
  return [first, rest, rest]
})

const result = computed(() => topsis(raw, weightVector.value, directions))
const current = computed(() => (stepIndex.value >= 2 && stepIndex.value <= 6 ? stepIndex.value - 2 : -1))

const frame = useSimLoop({ step, draw, interval: 850 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => {
  if (current.value < 0) {
    return [
      { label: '方案数', value: String(alternatives.length) },
      { label: '指标数', value: String(criteria.length) },
      { label: '价格权重', value: `${(priceWeight.value * 100).toFixed(0)}%` },
      { label: '状态', value: stepIndex.value === 0 ? '待归一化' : '待比较' },
    ]
  }
  const index = current.value
  return [
    { label: '当前方案', value: alternatives[index]! },
    { label: 'd⁺', value: result.value.dBest[index]!.toFixed(4) },
    { label: 'd⁻', value: result.value.dWorst[index]!.toFixed(4) },
    { label: '贴近度 C', value: result.value.closeness[index]!.toFixed(4) },
  ]
})

function step(): boolean {
  if (stepIndex.value >= 7) {
    narration.value = `最终排序：${result.value.ranking
      .map((index, rank) => `${rank + 1}. ${alternatives[index]}（C=${result.value.closeness[index]!.toFixed(3)}）`)
      .join('，')}。贴近度越高，越接近正理想解。`
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：向量归一化后乘权重，得到加权矩阵。接下来为每个方案计算到正、负理想解的欧氏距离。'
  } else if (stepIndex.value >= 2 && stepIndex.value <= 6) {
    codeLine.value = 6
    const index = stepIndex.value - 2
    narration.value = `方案 ${alternatives[index]}：到正理想解 d⁺=${result.value.dBest[index]!.toFixed(3)}，到负理想解 d⁻=${result.value.dWorst[index]!.toFixed(3)}，贴近度 C=${result.value.closeness[index]!.toFixed(3)}。C 越接近 1 越靠近正理想解。`
  } else {
    codeLine.value = 7
    narration.value = `第 7 步：按贴近度排序，得到 ${result.value.ranking.map((index) => alternatives[index]).join(' > ')}。注意：排序依赖你给的权重与指标方向。`
  }
  return stepIndex.value < 7
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '五个方案、三个指标。价格与距离越小越好，评分越大越好。播放后先归一化加权，再比较每个方案到正/负理想解的距离。'
  frame.drawNow()
}

watch(priceWeight, reset)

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

  const accent = palette.category.evaluation
  const compact = stage.width < 560
  const plotLeft = 54
  const plotTop = 34
  const plotWidth = Math.min(360, stage.width * (compact ? 0.46 : 0.52))
  const plotHeight = stage.height - 96

  const weighted = stepIndex.value >= 1
  const positions = alternatives.map((_, index) => {
    if (weighted) {
      return { x: result.value.weighted[index]![0]!, y: result.value.weighted[index]![1]! }
    }
    const xs = raw.map((row) => row[0]!)
    const ys = raw.map((row) => row[1]!)
    return {
      x: (raw[index]![0]! - Math.min(...xs)) / Math.max(1e-9, Math.max(...xs) - Math.min(...xs)),
      y: (raw[index]![1]! - Math.min(...ys)) / Math.max(1e-9, Math.max(...ys) - Math.min(...ys)),
    }
  })

  const allX = positions.map((point) => point.x)
  const allY = positions.map((point) => point.y)
  const minX = Math.min(...allX)
  const maxX = Math.max(...allX)
  const minY = Math.min(...allY)
  const maxY = Math.max(...allY)
  const padX = (maxX - minX) * 0.18 || 0.1
  const padY = (maxY - minY) * 0.18 || 0.1

  const px = (value: number): number =>
    plotLeft + ((value - (minX - padX)) / (maxX - minX + 2 * padX)) * plotWidth
  const py = (value: number): number =>
    plotTop + plotHeight - ((value - (minY - padY)) / (maxY - minY + 2 * padY)) * plotHeight

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(plotLeft, plotTop, plotWidth, plotHeight)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('价格（加权）', plotLeft + plotWidth / 2 - 24, plotTop + plotHeight + 18)
  ctx.save()
  ctx.translate(14, plotTop + plotHeight / 2 + 20)
  ctx.rotate(-Math.PI / 2)
  ctx.fillText('距离（加权）', 0, 0)
  ctx.restore()
  ctx.fillText('左下角更优', plotLeft + 4, plotTop + 14)

  if (weighted) {
    const idealBest = { x: result.value.idealBest[0]!, y: result.value.idealBest[1]! }
    const idealWorst = { x: result.value.idealWorst[0]!, y: result.value.idealWorst[1]! }
    const bx = px(idealBest.x)
    const by = py(idealBest.y)
    const wx = px(idealWorst.x)
    const wy = py(idealWorst.y)

    ctx.save()
    ctx.translate(bx, by)
    ctx.rotate(Math.PI / 4)
    ctx.fillStyle = palette.win
    ctx.fillRect(-5, -5, 10, 10)
    ctx.restore()
    ctx.fillStyle = palette.win
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText('正理想解', bx + 8, by - 6)

    ctx.beginPath()
    ctx.moveTo(wx - 5, wy - 5)
    ctx.lineTo(wx + 5, wy + 5)
    ctx.moveTo(wx + 5, wy - 5)
    ctx.lineTo(wx - 5, wy + 5)
    ctx.strokeStyle = palette.danger
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.fillStyle = palette.danger
    if (compact) {
      // 窄屏右侧留给条形图，负理想解标签放到叉的左边
      ctx.textAlign = 'right'
      ctx.fillText('负理想解', wx - 8, wy + 12)
      ctx.textAlign = 'left'
    } else {
      ctx.fillText('负理想解', wx + 8, wy + 12)
    }

    const highlight = current.value
    if (highlight >= 0) {
      const from = positions[highlight]!
      ctx.setLineDash([3, 3])
      ctx.strokeStyle = palette.win
      ctx.beginPath()
      ctx.moveTo(px(from.x), py(from.y))
      ctx.lineTo(bx, by)
      ctx.stroke()
      ctx.strokeStyle = palette.danger
      ctx.beginPath()
      ctx.moveTo(px(from.x), py(from.y))
      ctx.lineTo(wx, wy)
      ctx.stroke()
      ctx.setLineDash([])
    }
  }

  alternatives.forEach((label, index) => {
    const point = positions[index]!
    const isCurrent = index === current.value
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), isCurrent ? 6 : 4, 0, Math.PI * 2)
    ctx.fillStyle = isCurrent ? palette.brand : accent
    ctx.globalAlpha = isCurrent ? 1 : 0.65
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.ink
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(label, px(point.x) + 8, py(point.y) - 6)
  })

  const barsX = plotLeft + plotWidth + (compact ? 12 : 46)
  const barsWidth = Math.max(72, stage.width - barsX - (compact ? 12 : 30))
  const labelWidth = compact ? 14 : 22
  const valueWidth = compact ? 30 : 48
  const trackX = barsX + labelWidth
  const trackWidth = Math.max(12, barsWidth - labelWidth - valueWidth)
  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('相对贴近度 C', barsX, 24)

  const order = stepIndex.value >= 7 ? result.value.ranking : alternatives.map((_, index) => index)
  order.forEach((index, row) => {
    const y = 48 + row * 40
    const processed = stepIndex.value >= 2 + alternatives.indexOf(alternatives[index]!) || stepIndex.value >= 7
    const value = processed || stepIndex.value >= 7 ? result.value.closeness[index]! : 0
    ctx.fillStyle = palette.subtle
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(alternatives[index]!, barsX, y + 11)
    ctx.fillStyle = palette.paper3
    ctx.fillRect(trackX, y, trackWidth, 10)
    ctx.fillStyle = palette.brand
    ctx.fillRect(trackX, y, trackWidth * Math.min(1, value), 10)
    ctx.fillStyle = palette.ink
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(processed || stepIndex.value >= 7 ? value.toFixed(3) : '—', trackX + trackWidth + 2, y + 11)
  })
}
</script>

<template>
  <VizFrame
    title="TOPSIS · 离理想解有多近"
    subtitle="左下角更优；虚线是当前方案到正、负理想解的距离"
    stage-label="TOPSIS 多指标排序动画"
    :narration="narration"
    :pseudocode="[
      '归一化并加权得到 $Z$',
      '$z^{+} \\leftarrow$ 每个指标的最优值',
      '$z^{-} \\leftarrow$ 每个指标的最差值',
      'for 每个方案 $i$:',
      '  $d^{+} \\leftarrow \\lVert z_i - z^{+} \\rVert_2$',
      '  $d^{-} \\leftarrow \\lVert z_i - z^{-} \\rVert_2$',
      '  $C_i \\leftarrow d^{-} / (d^{+} + d^{-})$',
      '按 $C_i$ 降序排列',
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
        aria-label="TOPSIS 动画：散点图显示方案在价格与距离两个指标上的位置，绿色菱形与红色叉是正负理想解，右侧是相对贴近度条形排名。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rotate-45 bg-win" /> 正理想解</span>
      <span class="flex items-center gap-1.5"><span class="inline-block w-2 text-center leading-none text-danger">×</span> 负理想解</span>
      <span>当前方案用蓝色高亮</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>价格权重</span><span class="num">{{ (priceWeight * 100).toFixed(0) }}%</span>
        </span>
        <input v-model.number="priceWeight" type="range" min="0.1" max="0.7" step="0.05" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        距离与评分分摊剩余权重。改变权重会改变归一化后的位置与排序——这正是需要在论文里声明权重来源的原因。
      </p>
      <p v-if="result.degenerate" class="text-[11px] leading-relaxed text-equiv">
        输入无法区分（所有指标列全零，或正负理想解距离同时为 0），贴近度已统一回退为 0.5，排序不再有实际含义。
      </p>
    </template>
  </VizFrame>
</template>
