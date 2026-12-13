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
  '把人群分成易感 S、感染 I、移出 R 三格。β 控制传播概率，γ 控制恢复速度。拖动时间游标或点曲线，同一条竖线上的三条曲线值、数值表和总量检查会一起更新。',
)

const result = computed(() => simulateSir(beta.value, gamma.value, 160))
const frame = useSimLoop({ step, draw, interval: 35 })
const { playing, speed, done } = frame

const current = computed(
  () => result.value.points[Math.min(dayIndex.value, result.value.points.length - 1)]!,
)
const total = computed(() => current.value.s + current.value.i + current.value.r)
const effectiveR = computed(() => result.value.r0 * current.value.s)

const metrics = computed<MetricItem[]>(() => [
  { label: '选中日', value: `第 ${current.value.day} 天` },
  { label: '当前感染 I', value: `${(current.value.i * 100).toFixed(1)}%` },
  { label: 'S + I + R', value: `${(total.value * 100).toFixed(1)}%（应为 100%）` },
  { label: '有效再生数 R_eff', value: effectiveR.value.toFixed(2) },
  { label: '峰值感染', value: `${(result.value.peakInfected * 100).toFixed(1)}%` },
  { label: '达峰日', value: `第 ${result.value.peakDay} 天` },
])

function describeDay(): void {
  const point = current.value
  narration.value = `第 ${point.day} 天：S=${(point.s * 100).toFixed(1)}%，I=${(point.i * 100).toFixed(1)}%，R=${(point.r * 100).toFixed(1)}%；三项合计 ${(total.value * 100).toFixed(1)}%。R_eff = R₀·S = ${effectiveR.value.toFixed(2)}。${
    point.day === result.value.peakDay ? '这是感染峰值。' : ''
  }`
}

function step(): boolean {
  if (dayIndex.value >= result.value.points.length - 1) {
    narration.value = `模拟结束：峰值 ${(result.value.peakInfected * 100).toFixed(1)}% 出现在第 ${result.value.peakDay} 天，最终仍有 ${(result.value.finalSusceptible * 100).toFixed(1)}% 未被感染。R₀=${result.value.r0.toFixed(2)}。这是封闭均匀混合模型的教学结果，不是现实预测。`
    codeLine.value = 7
    return false
  }
  dayIndex.value++
  const point = result.value.points[dayIndex.value]!
  codeLine.value = point.day === result.value.peakDay ? 7 : 6
  if (dayIndex.value % 8 === 0 || point.day === result.value.peakDay) {
    narration.value = `第 ${point.day} 天：S=${(point.s * 100).toFixed(1)}%，I=${(point.i * 100).toFixed(1)}%，R=${(point.r * 100).toFixed(1)}%。${point.day === result.value.peakDay ? '这是感染峰值。' : ''}三项合计应为 100%。`
  }
  return dayIndex.value < result.value.points.length - 1
}

function reset(): void {
  frame.pause()
  dayIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '把人群分成易感 S、感染 I、移出 R 三格。β 控制传播概率，γ 控制恢复速度。拖动时间游标或点曲线，同一条竖线上的三条曲线值、数值表和总量检查会一起更新。'
  frame.drawNow()
}

watch([beta, gamma], reset)
watch(dayIndex, () => frame.drawNow())

function scrub(event: Event): void {
  frame.pause()
  dayIndex.value = Number((event.target as HTMLInputElement).value)
  describeDay()
}

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

const pad = { top: 28, right: 20, bottom: 42, left: 50 }
let chart = { left: 0, top: 0, width: 0, height: 0 }

function pickDay(event: PointerEvent): void {
  if (chart.width <= 0) return
  if (event.offsetY < chart.top - 6 || event.offsetY > chart.top + chart.height + 6) return
  const ratio = (event.offsetX - chart.left) / chart.width
  const day = Math.round(Math.max(0, Math.min(1, ratio)) * 160)
  frame.pause()
  dayIndex.value = day
  describeDay()
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const left = pad.left
  const top = pad.top
  const width = stage.width - pad.left - pad.right
  const height = stage.height - pad.top - pad.bottom
  const days = 160
  const px = (day: number): number => left + (day / days) * width
  const py = (value: number): number => top + (1 - value) * height
  chart = { left, top, width, height }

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
  ctx.fillText('天', left + width + 6, top + height + 4)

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

  // 选中时刻：竖线与三条曲线上的点联动
  const cursorX = px(current.value.day)
  ctx.strokeStyle = palette.ink
  ctx.lineWidth = 1
  ctx.setLineDash([3, 3])
  ctx.beginPath()
  ctx.moveTo(cursorX, top)
  ctx.lineTo(cursorX, top + height)
  ctx.stroke()
  ctx.setLineDash([])
  const marks: { value: number; color: string; label: string }[] = [
    { value: current.value.s, color: palette.series[0]!, label: 'S' },
    { value: current.value.i, color: palette.series[1]!, label: 'I' },
    { value: current.value.r, color: palette.series[2]!, label: 'R' },
  ]
  marks.forEach((mark) => {
    ctx.beginPath()
    ctx.arc(cursorX, py(mark.value), 3.6, 0, Math.PI * 2)
    ctx.fillStyle = mark.color
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.fillStyle = mark.color
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(
      `${mark.label} ${(mark.value * 100).toFixed(1)}%`,
      cursorX + 6,
      py(mark.value) - 5,
    )
  })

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
  ctx.fillText(`第 ${current.value.day} 天 · S+I+R=${(total.value * 100).toFixed(1)}%`, left, 17)
  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText('封闭均匀混合模型：无出生/死亡、R 永久免疫、参数固定；不是现实预测', left, stage.height - 8)
}
</script>

<template>
  <VizFrame
    title="SIR 模型 · 传播曲线的形状"
    subtitle="拖时间游标或点曲线：竖线联动画出 S/I/R 三点与数值表；总量检查恒为 100%"
    stage-label="SIR 传染病模型动画"
    :narration="narration"
    :pseudocode="[
      '初始化 $S, I, R$ 与 $\\beta, \\gamma$',
      'for $t$ in $0 \\dots T$ step $dt$:',
      '  $new \\leftarrow \\beta S I\\, dt$',
      '  $rec \\leftarrow \\gamma I\\, dt$',
      '  $S \\leftarrow S - new$',
      '  $I \\leftarrow I + new - rec$',
      '  $R \\leftarrow R + rec$；检查 $S+I+R=1$',
      '记录曲线、峰值与有效再生数 $R_{\\mathrm{eff}}=R_0 S$',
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
        aria-label="SIR 传染病模型动画：蓝色易感、橙色感染、绿色移出曲线随时间推进；拖动或点击可选中时刻，竖线与三条曲线上的点和数值表联动。"
        @pointerdown="pickDay"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s1)' }" /> S 易感</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s2)' }" /> I 感染</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s3)' }" /> R 移出</span>
      <span>竖线是选中时刻</span>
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
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>选中时刻</span><span class="num">第 {{ current.day }} 天</span>
        </span>
        <input
          :value="dayIndex"
          type="range"
          min="0"
          :max="result.points.length - 1"
          step="1"
          class="mt-1 w-full accent-brand"
          @input="scrub"
        />
      </label>
      <div class="rounded border border-line bg-paper px-2 py-2 text-[11px] text-ink-muted">
        <p class="flex justify-between"><span>S 易感</span><span class="num">{{ (current.s * 100).toFixed(2) }}%</span></p>
        <p class="flex justify-between"><span>I 感染</span><span class="num">{{ (current.i * 100).toFixed(2) }}%</span></p>
        <p class="flex justify-between"><span>R 移出</span><span class="num">{{ (current.r * 100).toFixed(2) }}%</span></p>
        <p class="mt-1 flex justify-between border-t border-line pt-1 font-medium text-ink"><span>合计</span><span class="num">{{ (total * 100).toFixed(2) }}%</span></p>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        边界：这是封闭、均匀混合、无出生死亡的确定性 SIR；康复者永久移出，参数全程不变。
        它适合解释峰值与达峰时间的机制，不能直接当作现实疫情预测。R₀=β/γ 只描述初始传播能力，实际能否扩散还看当时的 S。
      </p>
    </template>
  </VizFrame>
</template>
