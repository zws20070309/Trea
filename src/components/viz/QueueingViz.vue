<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { mm1Metrics, simulateMm1 } from '@/algorithms/queueing'
import type { MetricItem } from './types'

const palette = readPalette()
const lambda = ref(0.7)
const mu = ref(1)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '顾客按泊松流到达，只有一个服务台。到达间隔和服务时间都随机，所以队列会涨落；只要到达率小于服务率，系统长期能稳定在某个平均队长附近。',
)

const metricsData = computed(() => mm1Metrics(lambda.value, mu.value))
const simulation = computed(() => simulateMm1(lambda.value, mu.value, 26, 20261215))
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => {
  const data = metricsData.value
  return [
    { label: '利用率 ρ', value: data.rho.toFixed(2) },
    { label: '平均队长 L', value: Number.isFinite(data.L) ? data.L.toFixed(2) : '∞' },
    { label: '平均排队长 Lq', value: Number.isFinite(data.Lq) ? data.Lq.toFixed(2) : '∞' },
    { label: '平均停留 W', value: Number.isFinite(data.W) ? `${data.W.toFixed(2)} 分` : '∞' },
  ]
})

function step(): boolean {
  if (stepIndex.value >= 4) {
    const data = metricsData.value
    narration.value = data.stable
      ? `稳态结果：ρ=${data.rho.toFixed(2)}，平均队长 ${data.L.toFixed(2)}，平均排队 ${data.Lq.toFixed(2)}。ρ 越接近 1，队长会急剧变大。`
      : 'ρ ≥ 1，队列不再有稳态：到达速度超过服务能力，队伍会一直涨下去。'
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = `第 1 步：确认到达过程。这里到达率 λ=${lambda.value.toFixed(1)} 人/分钟，相邻到达的间隔按指数分布随机生成。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 0
    narration.value = `第 2 步：确认服务过程。服务率 μ=${mu.value.toFixed(1)} 人/分钟，服务时间同样按指数分布随机生成。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 2
    narration.value = `第 3 步：计算利用率 ρ=λ/μ=${metricsData.value.rho.toFixed(2)}。ρ<1 时系统才能稳定；图中橙色段是排队等待，蓝色段是实际服务。`
  } else {
    codeLine.value = 4
    narration.value = `第 4 步：套用 M/M/1 稳态公式。当前平均队长 ${metricsData.value.L.toFixed(2)}，平均排队长度 ${metricsData.value.Lq.toFixed(2)}。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '顾客按泊松流到达，只有一个服务台。到达间隔和服务时间都随机，所以队列会涨落；只要到达率小于服务率，系统长期能稳定在某个平均队长附近。'
  frame.drawNow()
}

watch([lambda, mu], reset)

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

  const events = simulation.value.events
  const horizon = Math.max(1, simulation.value.horizon)
  const left = 54
  const top = 34
  const width = stage.width - 88
  const height = stage.height - 84
  const rowHeight = Math.min(14, height / Math.max(1, events.length))
  const px = (time: number): number => left + (time / horizon) * width

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, height)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  for (let tick = 0; tick <= 4; tick++) {
    const time = (horizon * tick) / 4
    ctx.fillText(`${time.toFixed(0)} 分`, px(time) - 12, top + height + 16)
    ctx.globalAlpha = 0.25
    ctx.beginPath()
    ctx.moveTo(px(time), top)
    ctx.lineTo(px(time), top + height)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  ctx.fillText('每位顾客一行：橙色等待，蓝色服务', left, top - 12)

  events.forEach((event, index) => {
    const y = top + index * rowHeight
    if (y + rowHeight > top + height) return
    const preview = stepIndex.value < 3
    ctx.fillStyle = palette.lineStrong
    ctx.globalAlpha = preview ? 0.35 : 1
    ctx.fillRect(px(event.arrival) - 1, y + 2, 1.5, rowHeight - 4)
    ctx.globalAlpha = 1
    if (event.wait > 0.01) {
      ctx.fillStyle = palette.danger
      ctx.globalAlpha = preview ? 0.16 : 0.7
      ctx.fillRect(px(event.arrival), y + 2, Math.max(1, px(event.start) - px(event.arrival)), rowHeight - 4)
      ctx.globalAlpha = 1
    }
    ctx.fillStyle = palette.category.simulation
    ctx.globalAlpha = preview ? 0.16 : 0.8
    ctx.fillRect(px(event.start), y + 2, Math.max(1, px(event.end) - px(event.start)), rowHeight - 4)
    ctx.globalAlpha = 1
  })

  if (stepIndex.value >= 3) {
    ctx.fillStyle = palette.muted
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(`仿真最大排队人数约 ${simulation.value.maxQueue}`, left, top + height + 32)
  }
}
</script>

<template>
  <VizFrame
    title="排队论 · M/M/1 的到达与服务"
    subtitle="每位顾客一行：橙色是排队等待，蓝色是占用服务台的时间"
    stage-label="排队论 M/M/1 仿真动画"
    :narration="narration"
    :pseudocode="[
      '统计到达率 λ 与服务率 μ',
      '计算 ρ ← λ / μ',
      'if ρ ≥ 1: 队列不稳定',
      'P₀ ← 1 − ρ',
      'L ← ρ/(1−ρ)；Lq ← ρ²/(1−ρ)',
      'W ← 1/(μ−λ)；Wq ← ρ/(μ−λ)',
      '返回 ρ, L, Lq, W, Wq',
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
        aria-label="排队论动画：顾客到达、排队等待与单服务台服务时间条。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-4 bg-danger" /> 排队等待</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-4 bg-cat-sim" /> 服务中</span>
      <span>ρ 越接近 1，橙段越长</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>到达率 λ</span><span class="num">{{ lambda.toFixed(1) }} /分</span>
        </span>
        <input v-model.number="lambda" type="range" min="0.3" max="0.95" step="0.05" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>服务率 μ</span><span class="num">{{ mu.toFixed(1) }} /分</span>
        </span>
        <input v-model.number="mu" type="range" min="0.8" max="1.6" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        保持 λ &lt; μ 才能看到稳定队列。把 λ 调到接近 μ，平均队长会迅速变大。
      </p>
    </template>
  </VizFrame>
</template>
