<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { cobwebSegments, detectPeriod, logisticMap, logisticOrbit, logisticStability } from '@/algorithms/difference'
import type { MetricItem } from './types'

const palette = readPalette()
const r = ref(3.2)
const start = 0.2
const TOTAL_STEPS = 18
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '把连续增长切成一代一代：下一代的虫口数 x_{n+1} 由上一代 x_n 按 r·x_n(1−x_n) 决定。这条抛物线与对角线 y=x 的交点就是平衡点。',
)

const orbit = computed(() => logisticOrbit(r.value, start, TOTAL_STEPS))
const segments = computed(() => cobwebSegments(r.value, start, TOTAL_STEPS))
const stability = computed(() => logisticStability(r.value))
/** 长轨道周期检测：短轨道只用来逐步讲解，判断文案一律引用长轨道结果 */
const detection = computed(() => detectPeriod(r.value, start))
/** 末段一个完整周期的点：直接标在蛛网图的对角线上，和底部点带相互印证 */
const cyclePoints = computed(() => {
  const period = detection.value.period
  if (!period || period > 12) return []
  return detection.value.recent.slice(-period)
})
const reveal = computed(() => {
  const schedule = [2, 4, 8, 12, 16, TOTAL_STEPS]
  return schedule[Math.min(stepIndex.value, schedule.length - 1)]!
})
const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const behavior = computed(() => {
  if (r.value < 1) return '趋于 0'
  const period = detection.value.period
  if (period === null) return '该窗口未识别'
  if (period === 1) return '收敛到平衡点'
  return `周期 ${period} 振荡`
})

const metrics = computed<MetricItem[]>(() => [
  { label: '参数 r', value: r.value.toFixed(2) },
  { label: '非零平衡点', value: r.value > 1 ? (1 - 1 / r.value).toFixed(3) : '—' },
  {
    label: '|f′(x*)|',
    value: stability.value[1] ? Math.abs(stability.value[1].derivative).toFixed(2) : '—',
  },
  {
    label: '长轨道周期',
    value: detection.value.period === null ? '未识别' : String(detection.value.period),
  },
])

function step(): boolean {
  if (stepIndex.value >= 5) {
    const period = detection.value.period
    narration.value =
      period === null
        ? `r=${r.value.toFixed(2)}：长轨道共 ${detection.value.steps} 代，丢弃前 ${detection.value.transient} 代过渡段后，按容差 ${detection.value.tolerance} 没有认出短周期。这只是「该窗口未识别」，不能据此断言混沌。`
        : `r=${r.value.toFixed(2)}：长轨道共 ${detection.value.steps} 代，丢弃前 ${detection.value.transient} 代过渡段后，按容差 ${detection.value.tolerance} 检测到最小周期 ${period}。短轨道只负责讲解每一步，判断以长轨道读数为准。`
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：把时间离散成一代一代。状态变量 x_n 表示第 n 代的相对数量，取值在 0 到 1 之间。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 1
    narration.value = '第 2 步：按 Logistic 递推 x_{n+1}=r·x_n(1−x_n) 一代代算下去；曲线是抛物线，对角线是「下一代等于这一代」的参照。'
  } else if (stepIndex.value === 3) {
    codeLine.value = 2
    narration.value = `第 3 步：解 x*=r·x*(1−x*)，得到平衡点 0 与 ${r.value > 1 ? (1 - 1 / r.value).toFixed(2) : '—'}。平衡点就是抛物线与对角线的交点。`
  } else if (stepIndex.value === 4) {
    codeLine.value = 3
    narration.value = `第 4 步：在非零平衡点处计算导数 |f′|=|r(1−2x*)|。当前值为 ${stability.value[1] ? Math.abs(stability.value[1].derivative).toFixed(2) : '—'}，小于 1 时稳定。`
  } else {
    codeLine.value = 4
    narration.value = `第 5 步：短轨道（前 ${TOTAL_STEPS} 代）逐段画出蛛网折线，看清每一步怎么折；长期行为要看下方的长轨道读数：当前检测周期为 ${detection.value.period === null ? '未识别' : detection.value.period}。`
  }
  return stepIndex.value < 5
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '把连续增长切成一代一代：下一代的虫口数 x_{n+1} 由上一代 x_n 按 r·x_n(1−x_n) 决定。这条抛物线与对角线 y=x 的交点就是平衡点。'
  frame.drawNow()
}

watch(r, reset)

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
  const height = stage.height - 118
  const px = (x: number): number => left + x * width
  const py = (y: number): number => top + (1 - y) * height

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, height)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('x_n', left + width + 6, top + height + 4)
  ctx.fillText('x_{n+1}', left - 34, top - 8)

  ctx.beginPath()
  ctx.moveTo(px(0), py(0))
  ctx.lineTo(px(1), py(1))
  ctx.strokeStyle = palette.lineStrong
  ctx.setLineDash([4, 4])
  ctx.stroke()
  ctx.setLineDash([])

  ctx.beginPath()
  for (let index = 0; index <= 120; index++) {
    const x = index / 120
    const y = Math.max(0, Math.min(1, logisticMap(r.value, x)))
    if (index === 0) ctx.moveTo(px(x), py(y))
    else ctx.lineTo(px(x), py(y))
  }
  ctx.strokeStyle = palette.category.prediction
  ctx.lineWidth = 2
  ctx.stroke()

  const visibleSegments = segments.value.slice(0, reveal.value * 2)
  ctx.beginPath()
  segments.value.slice(visibleSegments.length).forEach((segment, index) => {
    if (index === 0) ctx.moveTo(px(segment.x1), py(segment.y1))
    ctx.lineTo(px(segment.x2), py(segment.y2))
  })
  ctx.strokeStyle = palette.brand
  ctx.lineWidth = 1
  ctx.globalAlpha = 0.12
  ctx.stroke()
  ctx.globalAlpha = 1

  ctx.beginPath()
  visibleSegments.forEach((segment, index) => {
    if (index === 0) ctx.moveTo(px(segment.x1), py(segment.y1))
    ctx.lineTo(px(segment.x2), py(segment.y2))
  })
  ctx.strokeStyle = palette.brand
  ctx.lineWidth = 1.4
  ctx.globalAlpha = 0.9
  ctx.stroke()
  ctx.globalAlpha = 1

  for (let index = 0; index < Math.min(reveal.value + 1, orbit.value.length); index++) {
    const x = orbit.value[index]!
    ctx.beginPath()
    ctx.arc(px(x), py(x), 2.4, 0, Math.PI * 2)
    ctx.fillStyle = palette.brand
    ctx.globalAlpha = 0.4 + (index / Math.max(1, orbit.value.length)) * 0.6
    ctx.fill()
    ctx.globalAlpha = 1
  }

  stability.value.forEach((point) => {
    ctx.beginPath()
    ctx.arc(px(point.point), py(point.point), 4.5, 0, Math.PI * 2)
    ctx.strokeStyle = point.stable ? palette.win : palette.danger
    ctx.lineWidth = 2
    ctx.stroke()
  })

  // 末段一个周期的点直接叠在蛛网图上：与底部点带一起核对「重复的是这几个位置」
  if (cyclePoints.value.length > 0) {
    cyclePoints.value.forEach((value, index) => {
      ctx.beginPath()
      ctx.arc(px(value), py(value), 6, 0, Math.PI * 2)
      ctx.strokeStyle = palette.series[1]!
      ctx.lineWidth = 1.6
      ctx.stroke()
      ctx.fillStyle = palette.series[1]!
      ctx.font = '9px system-ui, sans-serif'
      ctx.fillText(String(index + 1), Math.min(px(value) + 8, left + width - 12), py(value) - 6)
    })
    ctx.fillStyle = palette.series[1]!
    ctx.font = '9px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(
      `末段 ${cyclePoints.value.length} 点循环（编号见圆环）`,
      left + width - 4,
      top + height - 6,
    )
    ctx.textAlign = 'left'
  }

  ctx.fillStyle = palette.win
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('绿圈：稳定平衡点', left + 12, top + 16)
  ctx.fillStyle = palette.danger
  ctx.fillText('红圈：不稳定平衡点', left + 12, top + 32)

  // 长轨道末段：把最近若干代画成一条点带，重复位置一眼可数
  const recent = detection.value.recent
  const stripTop = top + height + 30
  const stripHeight = 18
  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, stripTop, width, stripHeight)
  recent.forEach((value, index) => {
    const x = left + (index / Math.max(1, recent.length - 1)) * width
    const y = stripTop + stripHeight - Math.min(1, Math.max(0, value)) * stripHeight
    ctx.beginPath()
    ctx.arc(x, y, 2, 0, Math.PI * 2)
    ctx.fillStyle = palette.category.prediction
    ctx.fill()
  })
  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(
    `长轨道末 ${recent.length} 代 · ${detection.value.period === null ? '最小周期：该窗口未识别' : `最小周期 ${detection.value.period}`} · 容差 ${detection.value.tolerance}`,
    left,
    stripTop + stripHeight + 24,
  )
  ctx.fillText(`r = ${r.value.toFixed(2)} · ${behavior.value}`, left + width - 130, top - 8)
}
</script>

<template>
  <VizFrame
    title="差分方程 · 虫口模型与蛛网图"
    subtitle="曲线是 x_{n+1}=r·x_n(1−x_n)，虚线是对角线；折线记录短轨道，底部点带是长轨道末段"
    stage-label="差分方程蛛网图动画"
    :narration="narration"
    :pseudocode="[
      '确定离散时段与状态变量 x_n',
      '按机理写出 x_{n+1} = f(x_n)',
      '令 x* = f(x*) 求平衡点',
      '计算 f′(x*) 判断稳定性',
      '从初值开始迭代并画出轨道',
      '返回平衡点、稳定性与序列',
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
        aria-label="差分方程动画：Logistic 抛物线、对角线与蛛网迭代折线，底部为长轨道末段点带与检测到的周期。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-cat-pred" /> 迭代函数</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-brand" /> 蛛网折线</span>
      <span>交点越陡，越容易失稳</span>
      <span>圆环 = 长轨道末段一个周期的点（编号顺序）</span>
      <span>底部点带：丢弃过渡段后的长轨道末段，用来核对最小周期</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>增长率 r</span><span class="num">{{ r.toFixed(2) }}</span>
        </span>
        <input v-model.number="r" type="range" min="0.6" max="3.9" step="0.05" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        r=3.2 时是 2 周期；把 r 调到 3.50，长轨道（丢弃前 512 代、容差 1e-9）会检出 4 周期。
        再往上，窗口里可能认不出短周期，那只说明「该窗口未识别」，不能据此证明混沌。初值固定为 0.2。
      </p>
    </template>
  </VizFrame>
</template>
