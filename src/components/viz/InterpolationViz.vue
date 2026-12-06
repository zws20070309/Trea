<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { lagrange, linearInterpolate, rungePoints } from '@/algorithms/interpolation'
import type { MetricItem } from './types'

const palette = readPalette()
const nodes = ref(9)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '这是经典的 Runge 例子：f(x)=1/(1+25x²) 在 [-1,1] 上取等距节点。线性插值稳但折，高次多项式穿过所有点却会在两端剧烈振荡。',
)

const points = computed(() => rungePoints(nodes.value))
const samples = computed(() => {
  const list: { x: number; truth: number; linear: number; poly: number }[] = []
  for (let index = 0; index <= 240; index++) {
    const x = -1 + (2 * index) / 240
    list.push({
      x,
      truth: 1 / (1 + 25 * x * x),
      linear: linearInterpolate(points.value, x),
      poly: lagrange(points.value, x),
    })
  }
  return list
})

const maxAbs = computed(() => Math.max(...samples.value.map((item) => Math.abs(item.poly))))

const frame = useSimLoop({ step, draw, interval: 850 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '节点数', value: String(nodes.value) },
  { label: '方法', value: stepIndex.value >= 2 ? 'Lagrange 多项式' : stepIndex.value === 1 ? '线性插值' : '—' },
  { label: '多项式最大 |y|', value: stepIndex.value >= 2 ? maxAbs.value.toFixed(2) : '—' },
  { label: '现象', value: stepIndex.value >= 3 ? 'Runge 振荡' : '—' },
])

function step(): boolean {
  if (stepIndex.value >= 3) {
    narration.value = `节点越多，高次多项式在区间两端振荡越剧烈（最大 |y|=${maxAbs.value.toFixed(2)}）。插值不是「次数越高越准」；三次样条通常更稳。`
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 2
    narration.value = '第 1 步：线性插值把相邻点用直线连起来。它连续但不光滑，误差在节点之间最大。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 4
    narration.value = `第 2 步：Lagrange 多项式严格穿过所有 ${nodes.value} 个节点；在区间内部看起来很好。`
  } else {
    codeLine.value = 5
    narration.value = `第 3 步：看两端。高次多项式在节点之间出现剧烈振荡，最大绝对值达到 ${maxAbs.value.toFixed(2)}——这就是 Runge 现象。`
  }
  return stepIndex.value < 3
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '这是经典的 Runge 例子：f(x)=1/(1+25x²) 在 [-1,1] 上取等距节点。线性插值稳但折，高次多项式穿过所有点却会在两端剧烈振荡。'
  frame.drawNow()
}

watch(nodes, reset)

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
  const top = 28
  const width = stage.width - 86
  const height = stage.height - 84
  const low = -1.3
  const high = 1.6
  const px = (x: number): number => left + ((x + 1) / 2) * width
  const py = (y: number): number => top + (1 - (y - low) / (high - low)) * height

  ctx.strokeStyle = palette.line
  ctx.strokeRect(left, top, width, height)
  ctx.globalAlpha = 0.5
  ctx.beginPath()
  ctx.moveTo(left, py(1))
  ctx.lineTo(left + width, py(1))
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('1.0', left - 8, py(1) + 3)
  ctx.fillText('0', left - 8, py(0) + 3)
  ctx.fillText('-1.0', left - 8, py(-1) + 3)
  ctx.textAlign = 'center'
  ctx.fillText('-1', px(-1), top + height + 16)
  ctx.fillText('0', px(0), top + height + 16)
  ctx.fillText('1', px(1), top + height + 16)
  ctx.textAlign = 'left'

  const drawCurve = (key: 'truth' | 'linear' | 'poly', color: string, widthValue: number, dash: number[] = []): void => {
    ctx.beginPath()
    samples.value.forEach((item, index) => {
      const y = Math.max(low, Math.min(high, item[key]))
      if (index === 0) ctx.moveTo(px(item.x), py(y))
      else ctx.lineTo(px(item.x), py(y))
    })
    ctx.strokeStyle = color
    ctx.lineWidth = widthValue
    ctx.setLineDash(dash)
    ctx.stroke()
    ctx.setLineDash([])
  }

  drawCurve('truth', palette.lineStrong, 1.4, [4, 4])
  if (stepIndex.value >= 1) drawCurve('linear', palette.series[0]!, 1.8)
  if (stepIndex.value >= 2) drawCurve('poly', palette.series[1]!, 2)

  for (const point of points.value) {
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 3.4, 0, Math.PI * 2)
    ctx.fillStyle = palette.ink
    ctx.fill()
    ctx.strokeStyle = palette.paper
    ctx.lineWidth = 1.2
    ctx.stroke()
  }

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('真实函数（虚线） / 线性 / 多项式', 12, 16)
}
</script>

<template>
  <VizFrame
    title="插值 · 穿过所有点不等于更准"
    subtitle="虚线是真实函数，蓝线是线性插值，橙线是高次 Lagrange 多项式"
    stage-label="插值与 Runge 现象动画"
    :narration="narration"
    :pseudocode="[
      '输入节点 $(x_i, y_i)$',
      '选择插值方式',
      '构造插值函数 $P(x)$',
      '保证 $P(x_i) = y_i$',
      '在查询点计算 $P(x)$',
      '检查区间内误差与振荡',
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
        aria-label="插值动画：黑色节点、蓝色线性插值、橙色高次多项式与虚线真实函数；高次多项式在两端出现明显振荡。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t border-dashed border-line-strong" /> 真实函数</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s1)' }" /> 线性</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-s2)' }" /> Lagrange</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>等距节点数</span><span class="num">{{ nodes }}</span>
        </span>
        <input v-model.number="nodes" type="range" min="5" max="13" step="2" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        节点越多，高次多项式的振荡通常越剧烈。实际建模中更常用分段线性或三次样条，避免把噪声一起插进去。
      </p>
    </template>
  </VizFrame>
</template>
