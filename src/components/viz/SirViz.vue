<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { simulateSir } from '@/algorithms/sir'
import type { MetricItem } from './types'

const palette = readPalette()
const beta = ref(0.35)
const gamma = ref(0.12)
const dayIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '把人群分成易感 S、感染 I、移出 R 三格。β 控制每次接触的传播概率，γ 控制恢复速度；两者共同决定峰值与达峰时间。',
)

const result = computed(() => simulateSir(beta.value, gamma.value, 160))
const frame = useSimLoop({ step, draw, interval: 35 })
const { playing, speed, done } = frame

const current = computed(() => result.value.points[Math.min(dayIndex.value, result.value.points.length - 1)]!)

const metrics = computed<MetricItem[]>(() => [
  { label: '当前感染 I', value: `${(current.value.i * 100).toFixed(1)}%` },
  { label: '峰值感染', value: `${(result.value.peakInfected * 100).toFixed(1)}%` },
  { label: '达峰日', value: `第 ${result.value.peakDay} 天` },
  { label: 'R₀ = β/γ', value: result.value.r0.toFixed(2) },
])

function step(): boolean {
  if (dayIndex.value >= result.value.points.length - 1) {
    narration.value = `模拟结束：峰值 ${(result.value.peakInfected * 100).toFixed(1)}% 出现在第 ${result.value.peakDay} 天，最终仍有 ${(result.value.finalSusceptible * 100).toFixed(1)}% 未被感染。R₀=${result.value.r0.toFixed(2)}。`
    codeLine.value = 7
    return false
  }
  dayIndex.value++
  const point = result.value.points[dayIndex.value]!
  // 达峰日额外高亮“记录曲线与峰值”，其余时刻停在 R 的更新
  codeLine.value = point.day === result.value.peakDay ? 7 : 6
  if (dayIndex.value % 8 === 0 || point.day === result.value.peakDay) {
    narration.value = `第 ${point.day} 天：S=${(point.s * 100).toFixed(1)}%，I=${(point.i * 100).toFixed(1)}%，R=${(point.r * 100).toFixed(1)}%。${point.day === result.value.peakDay ? '这是感染峰值。' : ''}`
  }
  return dayIndex.value < result.value.points.length - 1
}

function reset(): void {
  frame.pause()
  dayIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '把人群分成易感 S、感染 I、移出 R 三格。β 控制每次接触的传播概率，γ 控制恢复速度；两者共同决定峰值与达峰时间。'
  frame.drawNow()
}

watch([beta, gamma], reset)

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

  const left = 54
  const top = 30
  const width = stage.width - 90
  const height = stage.height - 96
  const days = 160
  const px = (day: number): number => left + (day / days) * width
  const py = (value: number): number => top + (1 - value) * height

  ctx.strokeStyle = palette.line
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, width, height)
  for (let tick = 0; tick <= 4; tick++) {
    const value = tick / 4
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    ctx.moveTo(left, py(value))
    ctx.lineTo(left + width, py(value))
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(`${Math.round(value * 100)}%`, left - 8, py(value) + 3)
  }
  ctx.textAlign = 'center'
  for (let day = 0; day <= days; day += 40) {
    ctx.fillStyle = palette.subtle
    ctx.fillText(String(day), px(day), top + height + 16)
  }
  ctx.textAlign = 'left'
  ctx.fillText('天', left + width + 8, top + height + 4)

  const points = result.value.points.slice(0, dayIndex.value + 1)
  const drawSeries = (key: 's' | 'i' | 'r', color: string): void => {
    ctx.beginPath()
    points.forEach((point, index) => {
      const x = px(point.day)
      const y = py(point[key])
      if (index === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.stroke()
  }
  drawSeries('s', palette.series[0]!)
  drawSeries('i', palette.series[1]!)
  drawSeries('r', palette.series[2]!)

  if (dayIndex.value >= result.value.peakDay) {
    const peak = result.value.peakInfected
    ctx.beginPath()
    ctx.arc(px(result.value.peakDay), py(peak), 4, 0, Math.PI * 2)
    ctx.fillStyle = palette.danger
    ctx.fill()
    ctx.fillStyle = palette.danger
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`峰值 ${(peak * 100).toFixed(1)}%`, px(result.value.peakDay) + 8, py(peak) - 6)
  }

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(`第 ${current.value.day} 天`, left, 18)
}
</script>

<template>
  <VizFrame
    title="SIR 模型 · 传播曲线的形状"
    subtitle="S 易感、I 感染、R 移出；改变 β 与 γ，看峰值与达峰时间怎么移动"
    stage-label="SIR 传染病模型动画"
    :narration="narration"
    :pseudocode="[
      '初始化 $S, I, R$ 与 $\\beta, \\gamma$',
      'for $t$ in $0 \\dots T$ step $dt$:',
      '  $new \\leftarrow \\beta S I\\, dt$',
      '  $rec \\leftarrow \\gamma I\\, dt$',
      '  $S \\leftarrow S - new$',
      '  $I \\leftarrow I + new - rec$',
      '  $R \\leftarrow R + rec$',
      '记录曲线与峰值',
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
        aria-label="SIR 传染病模型动画：蓝色易感、橙色感染、绿色移出曲线随时间推进，峰值用红点标记。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s1)' }" /> S 易感</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s2)' }" /> I 感染</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s3)' }" /> R 移出</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>传播率 β</span><span class="num">{{ beta.toFixed(2) }}</span>
        </span>
        <input v-model.number="beta" type="range" min="0.1" max="0.6" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>恢复率 γ</span><span class="num">{{ gamma.toFixed(2) }}</span>
        </span>
        <input v-model.number="gamma" type="range" min="0.05" max="0.3" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        R₀ 是初始时刻一个感染者平均能传染的人数，不代表最终感染比例。均匀混合假设在真实网络里经常不成立。
      </p>
    </template>
  </VizFrame>
</template>
