<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { mm1Metrics, queueAt, simulateMm1, timeAverageQueue } from '@/algorithms/queueing'
import type { MetricItem } from './types'

const palette = readPalette()
const lambda = ref(0.7)
const mu = ref(1)
const stepIndex = ref(0)
const selected = ref<number | null>(null)
const codeLine = ref(0)
const narration = ref(
  '顾客按泊松流到达，只有一个服务台。每行先标到达时刻，橙色段是排队等待，蓝色段是占用服务台。把 λ 调到接近 μ，等待会明显变长；ρ≥1 时不再有有限稳态。',
)

const metricsData = computed(() => mm1Metrics(lambda.value, mu.value))
const simulation = computed(() => simulateMm1(lambda.value, mu.value, 26, 20261215))
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const stable = computed(() => metricsData.value.stable)
/** 观察瞬时队长的时刻：与仿真时间轴同一坐标 */
const cursorRatio = ref(0.55)
const cursorTime = computed(() => simulation.value.horizon * cursorRatio.value)
const instant = computed(() => queueAt(simulation.value, cursorTime.value))
const timeAverage = computed(() => timeAverageQueue(simulation.value))

const metrics = computed<MetricItem[]>(() => {
  const data = metricsData.value
  return [
    { label: '利用率 ρ', value: data.rho.toFixed(2) },
    {
      label: '瞬时队长 L(t)',
      value: `${instant.value.system}（排队 ${instant.value.waiting}）`,
    },
    { label: '时间平均 L̄', value: timeAverage.value.toFixed(2) },
    {
      label: '稳态理论 L',
      value: data.stable ? data.L.toFixed(2) : '不适用（ρ≥1）',
    },
    {
      label: '仿真平均等待',
      value: `${simulation.value.averageWait.toFixed(2)} 分`,
    },
    {
      label: '理论排队 Wq',
      value: data.stable ? `${data.Wq.toFixed(2)} 分` : '无稳态均值',
    },
  ]
})

const selectedEvent = computed(() =>
  selected.value === null ? null : simulation.value.events[selected.value] ?? null,
)

function step(): boolean {
  if (stepIndex.value >= 4) {
    const data = metricsData.value
    narration.value = data.stable
      ? `稳态结果：ρ=${data.rho.toFixed(2)}，平均队长 ${data.L.toFixed(2)}，平均排队 ${data.Lq.toFixed(2)}。ρ 越接近 1，这个均值越大；它是长期平均，不是当前队长。`
      : `ρ=${data.rho.toFixed(2)} ≥ 1：到达速度不低于服务能力，队列没有稳态。此时不能报「平均队长」或「平均等待」的有限值，只能看仿真里队列越排越长。`
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = `第 1 步：确认到达过程。λ=${lambda.value.toFixed(1)} 人/分钟，相邻到达间隔按指数分布随机生成。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 0
    narration.value = `第 2 步：确认服务过程。μ=${mu.value.toFixed(2)} 人/分钟，服务时间同样按指数分布随机生成。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 2
    narration.value = `第 3 步：计算利用率 ρ=λ/μ=${metricsData.value.rho.toFixed(2)}。ρ<1 时系统才能稳定；图中橙色段是排队等待，蓝色段是实际服务。`
  } else {
    codeLine.value = 4
    narration.value = metricsData.value.stable
      ? `第 4 步：套用 M/M/1 稳态公式。理论 L=${metricsData.value.L.toFixed(2)}、Wq=${metricsData.value.Wq.toFixed(2)} 分，是长期平均；右侧「时间平均 L̄=${timeAverage.value.toFixed(2)}」只是这一段有限仿真的平均，而「瞬时队长 L(t)=${instant.value.system}」只对应游标那一刻。三者不能混用。`
      : `第 4 步：ρ≥1，稳态公式失效，面板已撤下有限的 L/W 均值；只能看「瞬时队长 L(t)」和「时间平均 L̄」如何随仿真越来越长而增大。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  selected.value = null
  cursorRatio.value = 0.55
  codeLine.value = 0
  done.value = false
  narration.value =
    '顾客按泊松流到达，只有一个服务台。每行先标到达时刻，橙色段是排队等待，蓝色段是占用服务台。把 λ 调到接近 μ，等待会明显变长；ρ≥1 时不再有有限稳态。'
  frame.drawNow()
}

watch([lambda, mu], reset)
watch(cursorRatio, () => frame.drawNow())

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

let chart = { left: 0, top: 0, width: 0, height: 0, rowHeight: 0, visible: 0 }

function pickEvent(event: PointerEvent): void {
  if (chart.visible <= 0) return
  const index = Math.floor((event.offsetY - chart.top) / chart.rowHeight)
  if (index < 0 || index >= chart.visible) return
  selected.value = index
  const item = simulation.value.events[index]!
  cursorRatio.value = Math.min(1, item.arrival / Math.max(1e-9, simulation.value.horizon))
  narration.value = `第 ${index + 1} 位顾客：${item.arrival.toFixed(2)} 分到达，${item.start.toFixed(2)} 分开始服务（排队 ${item.wait.toFixed(2)} 分），${item.end.toFixed(2)} 分离开（服务 ${(item.end - item.start).toFixed(2)} 分）。游标已移到到达时刻，瞬时队长 L(t)=${instant.value.system}。`
  frame.drawNow()
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const compact = stage.width < 560
  const events = simulation.value.events
  const horizon = Math.max(1, simulation.value.horizon)
  const left = 46
  const top = 48
  const width = stage.width - left - 22
  const curveHeight = compact ? 44 : 54
  const chartHeight = stage.height - top - curveHeight - 44
  const px = (time: number): number => left + (time / horizon) * width

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, chartHeight)

  // 顶部事件轴：到达事件单独一排
  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('到达', left, top - 30)
  ctx.fillText('排队', left + 34, top - 30)
  ctx.fillStyle = palette.danger
  ctx.fillRect(left + 52, top - 36, 12, 6)
  ctx.fillStyle = palette.muted
  ctx.fillText('服务', left + 70, top - 30)
  ctx.fillStyle = palette.category.simulation
  ctx.fillRect(left + 94, top - 36, 12, 6)
  events.forEach((event) => {
    ctx.fillStyle = palette.lineStrong
    ctx.fillRect(px(event.arrival), top - 18, 1.2, 8)
  })
  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText('每位顾客一行；点一行查看到达/排队/服务三段', left, top - 5)

  const rowHeight = Math.max(5, Math.min(13, chartHeight / Math.max(1, events.length)))
  const visible = Math.min(events.length, Math.floor(chartHeight / rowHeight))
  chart = { left, top, width, height: chartHeight, rowHeight, visible }

  for (let index = 0; index < visible; index++) {
    const event = events[index]!
    const y = top + index * rowHeight
    const preview = stepIndex.value < 3
    const isSelected = index === selected.value
    if (isSelected) {
      ctx.fillStyle = palette.paper2
      ctx.fillRect(left, y, width, rowHeight)
    }
    // 到达：一条竖直刻线
    ctx.fillStyle = palette.lineStrong
    ctx.globalAlpha = preview ? 0.4 : 1
    ctx.fillRect(px(event.arrival) - 0.6, y + 1, 1.2, rowHeight - 2)
    ctx.globalAlpha = 1
    // 排队：到达 → 开始服务
    if (event.wait > 0.01) {
      ctx.fillStyle = palette.danger
      ctx.globalAlpha = preview ? 0.16 : 0.7
      ctx.fillRect(
        px(event.arrival),
        y + 1,
        Math.max(1, px(event.start) - px(event.arrival)),
        rowHeight - 2,
      )
      ctx.globalAlpha = 1
    }
    // 服务：开始 → 离开
    ctx.fillStyle = palette.category.simulation
    ctx.globalAlpha = preview ? 0.16 : 0.8
    ctx.fillRect(
      px(event.start),
      y + 1,
      Math.max(1, px(event.end) - px(event.start)),
      rowHeight - 2,
    )
    ctx.globalAlpha = 1
  }

  // 观察时刻：与事件时间轴同一坐标，标出该时刻的瞬时队长
  const cursorX = px(cursorTime.value)
  ctx.strokeStyle = palette.ink
  ctx.setLineDash([4, 3])
  ctx.beginPath()
  ctx.moveTo(cursorX, top - 4)
  ctx.lineTo(cursorX, top + chartHeight)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.ink
  ctx.font = '9px system-ui, sans-serif'
  const cursorRight = cursorX > left + width - 90
  ctx.textAlign = cursorRight ? 'right' : 'left'
  ctx.fillText(
    `t=${cursorTime.value.toFixed(1)} 分 · L=${instant.value.system}（排队 ${instant.value.waiting}）`,
    cursorX + (cursorRight ? -4 : 4),
    top + 10,
  )
  ctx.textAlign = 'left'

  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  for (let tick = 0; tick <= 4; tick++) {
    const time = (horizon * tick) / 4
    ctx.fillText(`${time.toFixed(0)} 分`, px(time) - 12, top + chartHeight + 14)
    ctx.globalAlpha = 0.2
    ctx.beginPath()
    ctx.moveTo(px(time), top)
    ctx.lineTo(px(time), top + chartHeight)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  // Wq(ρ) 曲线：ρ→1 时快速上升；ρ≥1 没有有限值
  const curveTop = top + chartHeight + 26
  const curveLeft = left
  const curveWidth = width
  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('理论排队 Wq(ρ)：ρ→1 时发散', curveLeft, curveTop - 4)
  ctx.strokeStyle = palette.line
  ctx.strokeRect(curveLeft, curveTop, curveWidth, curveHeight)
  const maxWq = 60
  const mapWq = (rho: number): number =>
    curveLeft + rho * curveWidth
  const heightWq = (value: number): number =>
    curveTop + curveHeight - Math.min(1, value / maxWq) * (curveHeight - 6) - 3
  ctx.beginPath()
  let started = false
  for (let index = 1; index < 60; index++) {
    const rho = index / 60
    const wq = rho / Math.max(1e-9, mu.value * (1 - rho))
    if (!Number.isFinite(wq)) continue
    if (!started) {
      ctx.moveTo(mapWq(rho), heightWq(wq))
      started = true
    } else {
      ctx.lineTo(mapWq(rho), heightWq(wq))
    }
  }
  ctx.strokeStyle = palette.category.simulation
  ctx.lineWidth = 1.5
  ctx.stroke()
  const rho = metricsData.value.rho
  ctx.strokeStyle = palette.danger
  ctx.setLineDash([3, 3])
  ctx.beginPath()
  ctx.moveTo(mapWq(Math.min(1, rho)), curveTop)
  ctx.lineTo(mapWq(Math.min(1, rho)), curveTop + curveHeight)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.danger
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText(
    rho < 1 ? `ρ=${rho.toFixed(2)} · Wq=${metricsData.value.Wq.toFixed(1)} 分` : `ρ=${rho.toFixed(2)}：无有限稳态`,
    curveLeft + 2,
    curveTop + 10,
  )

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(`ρ = ${rho.toFixed(2)} · ${stable.value ? '有稳态' : '无稳态（ρ≥1）'}`, left, 16)
}
</script>

<template>
  <VizFrame
    title="排队论 · M/M/1 的到达与服务"
    subtitle="每位顾客一行：到达刻线、橙色排队段、蓝色服务段；游标给出瞬时队长，面板同时区分时间平均与稳态理论"
    stage-label="排队论 M/M/1 仿真动画"
    :narration="narration"
    :pseudocode="[
      '统计到达率 λ 与服务率 μ',
      '计算 ρ ← λ / μ',
      'if ρ ≥ 1: 无稳态，停止报告 L/W',
      'P₀ ← 1 − ρ',
      'L ← ρ/(1−ρ)；Lq ← ρ²/(1−ρ)',
      'W ← 1/(μ−λ)；Wq ← ρ/(μ−λ)',
      '把每位顾客拆成到达、排队、服务三段',
      '返回 ρ 与仿真/理论对照',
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
        class="h-[330px] w-full touch-none sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="排队论动画：每位顾客的到达刻线、排队等待段与服务段，竖线是观察时刻并标出瞬时队长；下方是理论排队时间随利用率上升而发散的曲线；点击某一行可查看该顾客的三段时间。"
        @pointerdown="pickEvent"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-4 bg-danger" /> 排队等待</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-4 bg-cat-sim" /> 服务中</span>
      <span>到达是一条竖线；ρ 越接近 1，橙段越长</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>到达率 λ</span><span class="num">{{ lambda.toFixed(2) }} /分</span>
        </span>
        <input v-model.number="lambda" type="range" min="0.3" max="1.3" step="0.05" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>服务率 μ</span><span class="num">{{ mu.toFixed(2) }} /分</span>
        </span>
        <input v-model.number="mu" type="range" min="0.8" max="1.6" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>观察时刻</span><span class="num">t = {{ cursorTime.toFixed(1) }} 分</span>
        </span>
        <input v-model.number="cursorRatio" type="range" min="0" max="1" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
      <div class="rounded border border-line bg-paper px-2 py-2 text-[11px] text-ink-muted">
        <p class="flex justify-between"><span>瞬时队长 L(t)</span><span class="num">{{ instant.system }}（排队 {{ instant.waiting }}）</span></p>
        <p class="flex justify-between"><span>时间平均 L̄</span><span class="num">{{ timeAverage.toFixed(2) }}</span></p>
        <p class="flex justify-between"><span>稳态理论 L</span><span class="num">{{ metricsData.stable ? metricsData.L.toFixed(2) : '无稳态' }}</span></p>
      </div>
      <div v-if="selectedEvent" class="rounded border border-line bg-paper px-2 py-2 text-[11px] leading-relaxed text-ink-muted">
        <p class="font-medium text-ink">第 {{ (selected ?? 0) + 1 }} 位顾客</p>
        <p class="mt-1">到达 {{ selectedEvent.arrival.toFixed(2) }} 分 → 开始服务 {{ selectedEvent.start.toFixed(2) }} 分（排队 {{ selectedEvent.wait.toFixed(2) }} 分）→ 离开 {{ selectedEvent.end.toFixed(2) }} 分（服务 {{ (selectedEvent.end - selectedEvent.start).toFixed(2) }} 分）。</p>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        保持 λ &lt; μ 才能看到稳定队列。把 λ 调到接近 μ，平均等待会迅速变大；
        λ ≥ μ（ρ≥1）时队列越来越长，稳态公式不再有有限均值，面板会写「不适用」而不是给一个 ∞ 或 0。
        「瞬时队长」是游标那一刻的人数，「时间平均」是这一段仿真的积分平均，「稳态理论」才是长期极限，三者不能互相替代。
      </p>
    </template>
  </VizFrame>
</template>
