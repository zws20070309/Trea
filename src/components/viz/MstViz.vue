<script setup lang="ts">
import { computed, ref } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { kruskalSteps, mstGraph } from '@/algorithms/mst'
import type { MetricItem } from './types'

const palette = readPalette()
const steps = kruskalSteps(mstGraph.nodes.length, mstGraph.edges)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '八座城市、十三条候选边。Kruskal 按权重从小到大试边：只要不成环就收下，选够 7 条边时总权重最小。',
)

const frame = useSimLoop({ step, draw, interval: 750 })
const { playing, speed, done } = frame

const current = computed(() => (stepIndex.value > 0 ? steps[stepIndex.value - 1]! : null))
const metrics = computed<MetricItem[]>(() => [
  { label: '已选边', value: `${current.value?.selected.length ?? 0} / ${mstGraph.nodes.length - 1}` },
  { label: '总权重', value: current.value ? current.value.total.toFixed(0) : '—' },
  { label: '当前边', value: current.value ? `${label(current.value.edge.a)}–${label(current.value.edge.b)}（${current.value.edge.weight}）` : '—' },
  { label: '连通分量', value: String(current.value?.components ?? mstGraph.nodes.length) },
])

function label(id: number): string {
  return mstGraph.nodes.find((node) => node.id === id)?.label ?? String(id)
}

function step(): boolean {
  if (stepIndex.value >= steps.length) {
    narration.value = `最小生成树完成：总权重 ${steps[steps.length - 1]?.total ?? 0}。如果图不连通，选不到 V−1 条边，这一点要在结果里说明。`
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  const item = steps[stepIndex.value - 1]!
  // 收下边后并查集完成合并；成环时只走到 find 判断
  codeLine.value = item.accepted ? 5 : 3
  narration.value = item.accepted
    ? `边 ${label(item.edge.a)}–${label(item.edge.b)}（权重 ${item.edge.weight}）两端不在同一连通块，收下；当前总权重 ${item.total}。`
    : `边 ${label(item.edge.a)}–${label(item.edge.b)}（权重 ${item.edge.weight}）会成环，跳过。`
  return stepIndex.value < steps.length
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '八座城市、十三条候选边。Kruskal 按权重从小到大试边：只要不成环就收下，选够 7 条边时总权重最小。'
  frame.drawNow()
}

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

  const area = plotArea(stage, { top: 24, right: 30, bottom: 30, left: 30 })
  const px = (id: number): number => area.x(mstGraph.nodes[id]!.x)
  const py = (id: number): number => area.y(mstGraph.nodes[id]!.y)

  const revealed = steps.slice(0, stepIndex.value)
  const accepted = new Set<string>()
  const rejected = new Set<string>()
  for (const item of revealed) {
    const key = `${Math.min(item.edge.a, item.edge.b)}-${Math.max(item.edge.a, item.edge.b)}`
    if (item.accepted) accepted.add(key)
    else rejected.add(key)
  }
  const currentKey = current.value
    ? `${Math.min(current.value.edge.a, current.value.edge.b)}-${Math.max(current.value.edge.a, current.value.edge.b)}`
    : ''

  for (const edge of mstGraph.edges) {
    const key = `${Math.min(edge.a, edge.b)}-${Math.max(edge.a, edge.b)}`
    const isAccepted = accepted.has(key)
    const isRejected = rejected.has(key) && !isAccepted
    const isCurrent = key === currentKey
    ctx.beginPath()
    ctx.moveTo(px(edge.a), py(edge.a))
    ctx.lineTo(px(edge.b), py(edge.b))
    ctx.strokeStyle = isCurrent
      ? palette.equiv
      : isAccepted
        ? palette.ink
        : isRejected
          ? palette.danger
          : palette.line
    ctx.lineWidth = isCurrent ? 3 : isAccepted ? 2.4 : 1.2
    ctx.setLineDash(isRejected ? [4, 4] : [])
    ctx.globalAlpha = isRejected ? 0.5 : 1
    ctx.stroke()
    ctx.setLineDash([])
    ctx.globalAlpha = 1

    const mx = (px(edge.a) + px(edge.b)) / 2
    const my = (py(edge.a) + py(edge.b)) / 2
    ctx.fillStyle = isAccepted || isCurrent ? palette.ink : palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(String(edge.weight), mx, my - 4)
    ctx.textAlign = 'left'
  }

  for (const node of mstGraph.nodes) {
    ctx.beginPath()
    ctx.arc(px(node.id), py(node.id), 13, 0, Math.PI * 2)
    ctx.fillStyle = palette.paper
    ctx.fill()
    ctx.strokeStyle = palette.lineStrong
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.fillStyle = palette.ink
    ctx.font = '600 11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(node.label, px(node.id), py(node.id) + 4)
    ctx.textAlign = 'left'
  }

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('数字是权重；深色边已收下，红色虚线表示成环被跳过', 12, 16)
}
</script>

<template>
  <VizFrame
    title="最小生成树 · 不成环就收下"
    subtitle="按边权从小到大尝试；深色边进入生成树，红色虚线表示会成环"
    stage-label="最小生成树动画"
    :narration="narration"
    :pseudocode="[
      '$E \\leftarrow$ 按权重升序排序',
      '$T \\leftarrow \\emptyset$；并查集初始化',
      'for $e = (u,v,w)$ in $E$:',
      '  if $find(u) \\neq find(v)$:',
      '    $T \\leftarrow T \\cup \\{e\\}$',
      '    $union(u,v)$',
      '  if $|T| = V-1$: break',
      '返回 $T$',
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
        aria-label="最小生成树动画：边按权重排序依次尝试，深色边加入生成树，红色虚线表示会形成环而被跳过。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-ink" /> 已选边</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t border-dashed border-danger" /> 成环跳过</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4" :style="{ background: 'var(--color-equiv)' }" /> 当前边</span>
    </template>

    <template #params>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        边权相同时最小生成树可能不唯一，但总权重唯一。Kruskal 的并查集负责快速判断“是否已经连通”。
      </p>
    </template>
  </VizFrame>
</template>
