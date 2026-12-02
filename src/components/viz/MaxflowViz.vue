<script setup lang="ts">
import { computed, ref } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { edmondsKarp, flowGraph } from '@/algorithms/maxflow'
import type { MetricItem } from './types'

const palette = readPalette()
const result = edmondsKarp(flowGraph.nodes.length, flowGraph.edges, 0, 5)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '从源点 S 到汇点 T。每次在残量网络里找一条还能推流量的路径，推过去的最小残量就是本次增广量；找不到增广路时流量最大。',
)

const current = computed(() => (stepIndex.value > 0 ? result.steps[stepIndex.value - 1]! : null))
const frame = useSimLoop({ step, draw, interval: 850 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '当前流量', value: String(current.value?.total ?? 0) },
  { label: '增广次数', value: `${Math.min(stepIndex.value, result.steps.length)} / ${result.steps.length}` },
  { label: '本次增广', value: current.value ? String(current.value.bottleneck) : '—' },
  { label: '最大流', value: stepIndex.value >= result.steps.length ? String(result.maxFlow) : '—' },
])

function label(id: number): string {
  return flowGraph.nodes.find((node) => node.id === id)?.label ?? String(id)
}

function step(): boolean {
  if (stepIndex.value >= result.steps.length) {
    narration.value = `没有增广路了。最大流为 ${result.maxFlow}；此时从 S 出发在残量网络里能到达的节点构成最小割的一侧。`
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  const item = result.steps[stepIndex.value - 1]!
  // 一次增广完成：残量更新后累计流量
  codeLine.value = 6
  narration.value = `第 ${stepIndex.value} 次增广：路径 ${item.path.map((id) => label(id)).join(' → ')}，瓶颈容量 ${item.bottleneck}；累计流量 ${item.total}。`
  return stepIndex.value < result.steps.length
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '从源点 S 到汇点 T。每次在残量网络里找一条还能推流量的路径，推过去的最小残量就是本次增广量；找不到增广路时流量最大。'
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

  const area = plotArea(stage, { top: 30, right: 34, bottom: 34, left: 34 })
  const px = (id: number): number => area.x(flowGraph.nodes[id]!.x)
  const py = (id: number): number => area.y(flowGraph.nodes[id]!.y)
  const snapshot = current.value?.edges ?? flowGraph.edges.map((edge) => ({ ...edge, flow: 0 }))
  const path = current.value?.path ?? []
  const pathKeys = new Set<string>()
  for (let index = 0; index < path.length - 1; index++) {
    const a = path[index]!
    const b = path[index + 1]!
    const direct = flowGraph.edges.find((edge) => edge.from === a && edge.to === b)
    if (direct) pathKeys.add(`${direct.from}-${direct.to}`)
    else {
      const reverse = flowGraph.edges.find((edge) => edge.from === b && edge.to === a)
      if (reverse) pathKeys.add(`${reverse.from}-${reverse.to}`)
    }
  }

  for (const edge of snapshot) {
    const x1 = px(edge.from)
    const y1 = py(edge.from)
    const x2 = px(edge.to)
    const y2 = py(edge.to)
    const angle = Math.atan2(y2 - y1, x2 - x1)
    const startX = x1 + Math.cos(angle) * 16
    const startY = y1 + Math.sin(angle) * 16
    const endX = x2 - Math.cos(angle) * 16
    const endY = y2 - Math.sin(angle) * 16
    const isPath = pathKeys.has(`${edge.from}-${edge.to}`)

    ctx.beginPath()
    ctx.moveTo(startX, startY)
    ctx.lineTo(endX, endY)
    ctx.strokeStyle = isPath ? palette.brand : palette.lineStrong
    ctx.lineWidth = isPath ? 2.8 : 1.4
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(endX, endY)
    ctx.lineTo(endX - Math.cos(angle - 0.4) * 9, endY - Math.sin(angle - 0.4) * 9)
    ctx.lineTo(endX - Math.cos(angle + 0.4) * 9, endY - Math.sin(angle + 0.4) * 9)
    ctx.closePath()
    ctx.fillStyle = isPath ? palette.brand : palette.lineStrong
    ctx.fill()

    const mx = (startX + endX) / 2
    const my = (startY + endY) / 2
    ctx.fillStyle = palette.paper
    ctx.fillRect(mx - 20, my - 9, 40, 15)
    ctx.fillStyle = isPath ? palette.brand : palette.muted
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(`${edge.flow}/${edge.capacity}`, mx, my + 2)
    ctx.textAlign = 'left'
  }

  flowGraph.nodes.forEach((node) => {
    const isEnd = node.id === 0 || node.id === 5
    ctx.beginPath()
    ctx.arc(px(node.id), py(node.id), 16, 0, Math.PI * 2)
    ctx.fillStyle = isEnd ? palette.brand : palette.paper
    ctx.fill()
    ctx.strokeStyle = isEnd ? palette.brand : palette.lineStrong
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.fillStyle = isEnd ? palette.paper : palette.ink
    ctx.font = '600 11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(node.label, px(node.id), py(node.id) + 4)
    ctx.textAlign = 'left'
  })

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('数字是「流量 / 容量」；蓝色路径为本次增广路', 12, 16)
}
</script>

<template>
  <VizFrame
    title="最大流 · 不断找增广路"
    subtitle="边标签是「流量 / 容量」；蓝色路径每次推入瓶颈容量的流量"
    stage-label="最大流增广路径动画"
    :narration="narration"
    :pseudocode="[
      '$flow \\leftarrow 0$',
      'while 残量网络中 BFS 能找到 $s \\rightarrow t$ 路径 $P$:',
      '  $\\delta \\leftarrow P$ 上最小残量',
      '  for $e \\in P$:',
      '    $e.cap \\leftarrow e.cap - \\delta$',
      '    $e.reverse.cap \\leftarrow e.reverse.cap + \\delta$',
      '  $flow \\leftarrow flow + \\delta$',
      '返回 $flow$',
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
        aria-label="最大流动画：有向网络边上的标签是当前流量与容量，蓝色路径是本次增广路。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-brand" /> 增广路</span>
      <span>S 是源点，T 是汇点</span>
      <span>流量始终不超过容量</span>
    </template>

    <template #params>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        这里用 Edmonds-Karp（BFS 找增广路）保证多项式复杂度。每次更新后，反向边获得可退回的残量，这是最大流算法最容易被写错的地方。
      </p>
    </template>
  </VizFrame>
</template>
