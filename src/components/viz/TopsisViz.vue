<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { topsis } from '@/algorithms/evaluation'
import type { MetricItem } from './types'

const palette = readPalette()
const alternatives = ['S1 华辰', 'S2 恒信', 'S3 远航', 'S4 中科', 'S5 瑞丰']
const shortNames = ['S1', 'S2', 'S3', 'S4', 'S5']
const criteria = ['价格', '质量', '交付', '售后', '环保']
/** 价格与售后是成本型：加权后越小越靠近正理想解 */
const directions = [-1, 1, 1, -1, 1]
const raw: number[][] = [
  [120, 93.0, 90.0, 6, 55],
  [210, 99.5, 99.0, 30, 92],
  [165, 97.0, 96.0, 12, 78],
  [185, 98.0, 94.0, 24, 88],
  [150, 95.0, 92.0, 9, 65],
]

const envWeight = ref(0.2)
const equalized = ref(false)
const focus = ref(0)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '5 家供应商、5 项指标。价格与售后是成本型，越小越好。把环保权重从 20% 拖到 22%，看首选怎么从 S1 变成 S5。',
)

const matrix = computed(() =>
  equalized.value ? raw.map(() => [...raw[0]!]) : raw,
)
const weights = computed(() => {
  const rest = (1 - envWeight.value) / 4
  return [rest, rest, rest, rest, envWeight.value]
})
const result = computed(() => topsis(matrix.value, weights.value, directions))
const tied = computed(() => {
  if (result.value.degenerate) return true
  const values = result.value.closeness
  return Math.max(...values) - Math.min(...values) < 1e-9
})
const leader = computed(() => (tied.value ? -1 : result.value.ranking[0]!))
/** 20% / 22% 两个固定权重下的首选，直接回答「阈值附近是否换人」 */
const probeAt = (env: number) => {
  const rest = (1 - env) / 4
  return topsis(raw, [rest, rest, rest, rest, env], directions)
}
const leaderAt = (env: number): number => {
  const probe = probeAt(env)
  return probe.degenerate ? -1 : probe.ranking[0]!
}
const gapAt = (env: number): number => {
  const probe = probeAt(env)
  if (probe.degenerate) return 0
  const values = probe.closeness
  return Math.max(...values) - [...values].sort((a, b) => b - a)[1]!
}
const flip20 = leaderAt(0.2)
const flip22 = leaderAt(0.22)
const gap20 = gapAt(0.2)
const gap22 = gapAt(0.22)

function setEnv(value: number): void {
  envWeight.value = value
}
const weightText = computed(() =>
  criteria
    .map(
      (label, index) =>
        `${label}${directions[index] === -1 ? '↓' : '↑'} ${(weights.value[index]! * 100).toFixed(1)}%`,
    )
    .join(' · '),
)

const current = computed(() =>
  stepIndex.value >= 2 && stepIndex.value <= 6 ? stepIndex.value - 2 : -1,
)

const frame = useSimLoop({ step, draw, interval: 850 })
const { playing, speed, done } = frame

const focused = computed(() => {
  if (stepIndex.value >= 2 && stepIndex.value <= 6) return current.value
  return tied.value ? 0 : leader.value
})

const metrics = computed<MetricItem[]>(() => {
  const index = Math.max(0, Math.min(alternatives.length - 1, focused.value))
  return [
    { label: '环保权重', value: `${(envWeight.value * 100).toFixed(0)}%` },
    {
      label: '首选',
      value: tied.value ? '并列（不排序）' : alternatives[leader.value]!,
    },
    {
      label: '20% / 22% 首选',
      value: equalized.value
        ? '并列 / 并列'
        : `${flip20 < 0 ? '并列' : shortNames[flip20]} / ${flip22 < 0 ? '并列' : shortNames[flip22]}`,
    },
    {
      label: '首选差距（20%/22%）',
      value: equalized.value ? '0 / 0' : `${gap20.toFixed(4)} / ${gap22.toFixed(4)}`,
    },
    {
      label: '聚焦 d⁺ / d⁻',
      value: `${result.value.dBest[index]!.toFixed(3)} / ${result.value.dWorst[index]!.toFixed(3)}`,
    },
    { label: '成本型方向', value: '价格↓ 售后↓' },
  ]
})

function step(): boolean {
  if (stepIndex.value >= 7) {
    const order = result.value.ranking
      .map((index, rank) => `#${rank + 1} ${shortNames[index]}`)
      .join('，')
    narration.value = tied.value
      ? '5 家数据完全相同：贴近度全部为 0.500，正负理想解也重合。此时没有严格名次，强行排序只是在排输入顺序。'
      : `最终排序：${order}。环保权重 20% 时 ${shortNames[flip20]} 只领先 ${gap20.toFixed(4)}，22% 时 ${shortNames[flip22]} 反超 ${gap22.toFixed(4)}——差的不是算法，而是权重选择。`
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value =
      '第 1 步：向量归一化后乘权重。价格与售后是成本型指标，之后的理想解会在该列取「最小加权值」作为正理想解，方向不能写反。'
  } else if (stepIndex.value >= 2 && stepIndex.value <= 6) {
    const index = stepIndex.value - 2
    focus.value = index
    codeLine.value = 6
    narration.value = tied.value
      ? `方案 ${shortNames[index]}：所有方案数据相同，d⁺=d⁻=0，贴近度按退化规则统一记 0.500，不参与排名。`
      : `方案 ${shortNames[index]}：到正理想解 d⁺=${result.value.dBest[index]!.toFixed(3)}，到负理想解 d⁻=${result.value.dWorst[index]!.toFixed(3)}，贴近度 C=${result.value.closeness[index]!.toFixed(3)}。C 越接近 1 越靠近正理想解。`
  } else {
    focus.value = tied.value ? 0 : result.value.ranking[0]!
    codeLine.value = 7
    narration.value = tied.value
      ? '贴近度全部相同：并列，不产生严格名次。这时应回到数据本身，而不是继续调权重。'
      : `第 7 步：按贴近度降序得到 ${result.value.ranking.map((index) => shortNames[index]).join(' > ')}。同时把环保权重继续拖到 22%，首选会从 ${shortNames[flip20]} 换成 ${shortNames[flip22]}。`
  }
  return stepIndex.value < 7
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  focus.value = tied.value ? 0 : leader.value
  narration.value = tied.value
    ? '5 家数据完全相同：贴近度全部为 0.500，d⁺=d⁻=0，并列而不强行排名次。取消勾选可回到真实数据。'
    : `5 家供应商、5 项指标。环保权重 ${(envWeight.value * 100).toFixed(0)}%，当前首选 ${alternatives[leader.value]!}（C=${result.value.closeness[leader.value]!.toFixed(3)}）。20% 时 ${shortNames[flip20]!} 领先 ${gap20.toFixed(4)}，22% 时 ${shortNames[flip22]!} 反超 ${gap22.toFixed(4)}；点参数里的两个按钮可直接复现。`
  frame.drawNow()
}

watch([envWeight, equalized], reset)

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
  const plotLeft = compact ? 44 : 54
  const plotTop = compact ? 36 : 40
  const plotWidth = compact
    ? Math.max(118, stage.width * 0.5)
    : Math.min(340, stage.width * 0.52)
  const plotHeight = Math.max(80, stage.height - (compact ? 102 : 96))

  const maxDBest = Math.max(1e-6, ...result.value.dBest) * 1.08
  const maxDWorst = Math.max(1e-6, ...result.value.dWorst) * 1.08
  const px = (value: number): number => plotLeft + Math.min(1, value / maxDBest) * plotWidth
  const py = (value: number): number =>
    plotTop + plotHeight - Math.min(1, value / maxDWorst) * plotHeight

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(plotLeft, plotTop, plotWidth, plotHeight)

  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('0', plotLeft, plotTop + plotHeight + 14)
  ctx.fillText(maxDBest.toFixed(2), plotLeft + plotWidth, plotTop + plotHeight + 14)
  ctx.textAlign = 'right'
  ctx.fillText('0', plotLeft - 6, plotTop + plotHeight)
  ctx.fillText(maxDWorst.toFixed(2), plotLeft - 6, plotTop + 10)
  ctx.textAlign = 'left'
  ctx.fillStyle = palette.muted
  ctx.fillText(
    compact ? 'd⁺ →（越小越好）' : 'd⁺ → 到正理想解的距离（越小越好）',
    plotLeft,
    plotTop + plotHeight + (compact ? 28 : 30),
  )
  ctx.fillText('左上更优', plotLeft + 6, plotTop + 14)

  // 20% / 22% 的翻转读数直接画在画布上，避免只藏在参数面板里
  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  if (tied.value) {
    ctx.fillText('数据完全相同：阈值对照失效', plotLeft, 14)
    ctx.fillText('全部并列，不排名次', plotLeft, 26)
  } else {
    ctx.fillText(
      `环保 20% → ${flip20 < 0 ? '并列' : shortNames[flip20]}（领先 ${gap20.toFixed(4)}）`,
      plotLeft,
      14,
    )
    ctx.fillText(
      `环保 22% → ${flip22 < 0 ? '并列' : shortNames[flip22]}（领先 ${gap22.toFixed(4)}）`,
      plotLeft,
      26,
    )
  }

  const positions = alternatives.map((_, index) => ({
    x: result.value.dBest[index]!,
    y: result.value.dWorst[index]!,
  }))

  if (tied.value) {
    ctx.fillStyle = palette.equiv
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText('5 家重合：d⁺ = d⁻ = 0', plotLeft + 6, plotTop + 32)
  }

  const highlight = Math.max(0, Math.min(alternatives.length - 1, focused.value))
  const point = positions[highlight]!
  const pointX = px(point.x)
  const pointY = py(point.y)

  // 双线：水平线是 d⁺，竖直线是 d⁻
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = palette.brand
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(pointX, pointY)
  ctx.lineTo(plotLeft, pointY)
  ctx.stroke()
  ctx.strokeStyle = palette.danger
  ctx.beginPath()
  ctx.moveTo(pointX, pointY)
  ctx.lineTo(pointX, plotTop + plotHeight)
  ctx.stroke()
  ctx.setLineDash([])

  const dpLabel = `d⁺ ${result.value.dBest[highlight]!.toFixed(2)}`
  const dwLabel = `d⁻ ${result.value.dWorst[highlight]!.toFixed(2)}`
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillStyle = palette.brand
  ctx.fillText(dpLabel, Math.max(plotLeft + 2, (plotLeft + pointX) / 2 - 14), pointY - 4)
  ctx.save()
  ctx.translate(pointX + 4, Math.min(plotTop + plotHeight - 6, (pointY + plotTop + plotHeight) / 2))
  ctx.rotate(-Math.PI / 2)
  ctx.fillStyle = palette.danger
  ctx.fillText(dwLabel, 0, 0)
  ctx.restore()

  alternatives.forEach((_, index) => {
    const position = positions[index]!
    const isLeader = !tied.value && index === leader.value
    const isFocus = index === highlight
    ctx.beginPath()
    ctx.arc(px(position.x), py(position.y), isFocus ? 5.5 : 3.6, 0, Math.PI * 2)
    ctx.fillStyle = isFocus ? palette.brand : accent
    ctx.globalAlpha = isFocus ? 1 : 0.65
    ctx.fill()
    ctx.globalAlpha = 1
    if (isLeader) {
      ctx.beginPath()
      ctx.arc(px(position.x), py(position.y), 8.5, 0, Math.PI * 2)
      ctx.strokeStyle = palette.win
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
    ctx.fillStyle = palette.ink
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(shortNames[index]!, px(position.x) + 7, py(position.y) - 5)
    if (isLeader) {
      ctx.fillStyle = palette.win
      ctx.fillText('首选', px(position.x) + 7, py(position.y) + 7)
    }
  })

  const barsX = plotLeft + plotWidth + (compact ? 12 : 40)
  const barsWidth = Math.max(64, stage.width - barsX - 10)
  const labelWidth = compact ? 20 : 26
  const valueWidth = compact ? 28 : 44
  const rankWidth = compact ? 0 : 22
  const trackX = barsX + labelWidth
  const trackWidth = Math.max(12, barsWidth - labelWidth - valueWidth - rankWidth)

  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(tied.value ? '贴近度全部 = 0.500' : '相对贴近度 C', barsX, 14)
  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText('价格↓ 售后↓', barsX, 26)

  const order =
    stepIndex.value >= 7 && !tied.value
      ? result.value.ranking
      : alternatives.map((_, index) => index)
  order.forEach((index, row) => {
    const y = 40 + row * 36
    if (y + 20 > stage.height) return
    const processed = tied.value || stepIndex.value >= 7 || index <= current.value
    const value = processed ? result.value.closeness[index]! : 0
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(shortNames[index]!, barsX, y + 10)
    ctx.fillStyle = palette.paper3
    ctx.fillRect(trackX, y, trackWidth, 9)
    ctx.fillStyle = index === highlight ? palette.brand : accent
    ctx.globalAlpha = processed ? 0.9 : 0.3
    ctx.fillRect(trackX, y, trackWidth * Math.min(1, value), 9)
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.ink
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(
      processed ? (tied.value ? '0.500' : value.toFixed(3)) : '—',
      trackX + trackWidth + 2,
      y + 9,
    )
    if (!compact) {
      ctx.fillStyle = stepIndex.value >= 7 && !tied.value ? palette.muted : palette.subtle
      ctx.fillText(
        tied.value ? '并列' : stepIndex.value >= 7 ? `#${result.value.ranking.indexOf(index) + 1}` : '',
        trackX + trackWidth + valueWidth,
        y + 9,
      )
    }
  })
}
</script>

<template>
  <VizFrame
    title="TOPSIS · 离理想解有多近"
    subtitle="距离平面中水平线是 d⁺、竖直线是 d⁻；拖动环保权重看首选翻转"
    stage-label="TOPSIS 多指标排序动画"
    :narration="narration"
    :pseudocode="[
      '归一化并加权得到 $Z$',
      '$z^{+} \\leftarrow$ 每个指标的最优值（成本型取最小）',
      '$z^{-} \\leftarrow$ 每个指标的最差值（成本型取最大）',
      'for 每个方案 $i$:',
      '  $d^{+} \\leftarrow \\lVert z_i - z^{+} \\rVert_2$',
      '  $d^{-} \\leftarrow \\lVert z_i - z^{-} \\rVert_2$',
      '  $C_i \\leftarrow d^{-} / (d^{+} + d^{-})$',
      '按 $C_i$ 降序排列；全部相同则并列不排序',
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
        aria-label="TOPSIS 动画：左侧以到正理想解的距离 d⁺ 为横轴、到负理想解的距离 d⁻ 为纵轴，聚焦方案向两条轴画虚线与读数；右侧是相对贴近度条形排名。"
      />
    </template>

    <template #legend>
      <span>价格 ↓、售后 ↓ 为成本型，理想解方向已相应翻转</span>
      <span>水平虚线 = d⁺，竖直虚线 = d⁻</span>
      <span>绿圈 = 当前首选</span>
    </template>

    <template #params>
      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="min-h-9 rounded border px-2 text-[11px] transition-colors"
          :class="Math.abs(envWeight - 0.2) < 1e-9 ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
          @click="setEnv(0.2)"
        >
          环保 20%（S1）
        </button>
        <button
          type="button"
          class="min-h-9 rounded border px-2 text-[11px] transition-colors"
          :class="Math.abs(envWeight - 0.22) < 1e-9 ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
          @click="setEnv(0.22)"
        >
          环保 22%（S5）
        </button>
      </div>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>环保权重</span><span class="num">{{ (envWeight * 100).toFixed(0) }}%</span>
        </span>
        <input
          v-model.number="envWeight"
          type="range"
          min="0"
          max="0.4"
          step="0.01"
          class="mt-1 w-full accent-brand"
        />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        {{ weightText }}。其余四项均分剩余权重：20% 时 S1 领先 {{ gap20.toFixed(4) }}，22% 时 S5 反超
        {{ gap22.toFixed(4) }}。点上面两个按钮可直接复现 S1→S5 的首选切换。
      </p>
      <label class="flex min-h-11 items-center gap-2 text-xs text-ink-muted">
        <input v-model="equalized" type="checkbox" class="h-4 w-4 accent-brand" />
        把 5 家数据改成完全相同（退化演示）
      </label>
      <p v-if="tied" class="text-[11px] leading-relaxed text-equiv">
        所有方案无差异：d⁺ = d⁻ = 0，贴近度统一为 0.500。并列，不强行排出第 1 名。
      </p>
      <p v-else class="text-[11px] leading-relaxed text-ink-subtle">
        成本型指标已按「越小越优」选正理想解；如果方向写反，首选会立刻变化，这是 TOPSIS 最常见的错误。
      </p>
    </template>
  </VizFrame>
</template>
