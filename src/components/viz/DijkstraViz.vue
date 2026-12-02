<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import {
  DijkstraRunner,
  sampleGraph,
  type Relaxation,
} from '@/algorithms/dijkstra'
import type { MetricItem } from './types'

const palette = readPalette()
const graph = sampleGraph
const start = 0
const target = ref(9)

function createRunner(): DijkstraRunner {
  return new DijkstraRunner(graph, start, target.value)
}

let runner = createRunner()
const settled = ref<number[]>([])
const distances = ref<number[]>([...runner.dist])
const selected = ref(-1)
const relaxations = ref<Relaxation[]>([])
const path = ref<number[]>([])
const narration = ref(
  '从起点 S 出发，每次从未确定的点里取距离最小的那个，用它去松弛邻居。只要边权非负，已经确定的点就不会再变。',
)
const codeLine = ref(0)

const frame = useSimLoop({ step, draw, interval: 650 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => {
  const frontier = distances.value.filter(
    (value, index) => Number.isFinite(value) && !settled.value.includes(index),
  ).length
  return [
    { label: '已确定', value: `${settled.value.length} / ${graph.nodes.length}` },
    { label: '当前点距离', value: selected.value >= 0 ? format(distances.value[selected.value]) : '—' },
    { label: '到终点距离', value: format(distances.value[target.value]) },
    { label: '前沿节点', value: String(frontier) },
  ]
})

function format(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return '∞'
  return Number.isInteger(value) ? String(value) : value.toFixed(2)
}

function step(): boolean {
  if (runner.done && path.value.length > 0) return false
  const event = runner.step()
  settled.value = [...event.settled]
  distances.value = [...runner.dist]
  selected.value = event.node
  relaxations.value = event.relaxations

  if (event.type === 'done') {
    path.value = runner.path()
    relaxations.value = []
    codeLine.value = 8
    narration.value = `队列为空，算法结束。到终点 ${nodeLabel(target.value)} 的最短距离是 ${format(runner.dist[target.value])}。`
    return false
  }

  const changed = event.relaxations.filter((item) => item.changed)
  const detail = changed.length
    ? changed
        .map(
          (item) =>
            `${nodeLabel(item.to)}: ${format(item.before)} → ${format(item.after)}`,
        )
        .join('；')
    : '没有更短的路径需要更新'

  codeLine.value = changed.length > 0 ? 6 : 5
  narration.value = `确定 ${nodeLabel(event.node)}（当前距离 ${format(event.distance)}），标记为已确定；松弛它的邻居：${detail}。`

  if (event.reachedTarget) {
    path.value = runner.path()
    // 目标已确定，橙色“本次松弛”不再属于任何后续状态；只保留蓝色最终路径。
    relaxations.value = []
    codeLine.value = 8
    narration.value = `终点 ${nodeLabel(target.value)} 已被确定，最短距离 ${format(runner.dist[target.value])}。路径：${runner
      .path()
      .map((id) => nodeLabel(id))
      .join(' → ')}。`
    return false
  }
  return true
}

function nodeLabel(id: number): string {
  return graph.nodes.find((node) => node.id === id)?.label ?? String(id)
}

function reset(): void {
  frame.pause()
  runner = createRunner()
  settled.value = []
  distances.value = [...runner.dist]
  selected.value = -1
  relaxations.value = []
  path.value = []
  codeLine.value = 0
  done.value = false
  narration.value =
    '从起点 S 出发，每次从未确定的点里取距离最小的那个，用它去松弛邻居。只要边权非负，已经确定的点就不会再变。'
  frame.drawNow()
}

watch(target, reset)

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

  const area = plotArea(stage, { top: 24, right: 34, bottom: 34, left: 34 })
  const px = (id: number): number => area.x(graph.nodes[id]!.x)
  const py = (id: number): number => area.y(graph.nodes[id]!.y)

  const pathEdges = new Set<string>()
  for (let index = 0; index < path.value.length - 1; index++) {
    const a = path.value[index]!
    const b = path.value[index + 1]!
    pathEdges.add(`${Math.min(a, b)}-${Math.max(a, b)}`)
  }
  const relaxedEdges = new Set(
    relaxations.value.filter((item) => item.changed).map((item) => `${Math.min(item.from, item.to)}-${Math.max(item.from, item.to)}`),
  )

  for (const edge of graph.edges) {
    const key = `${Math.min(edge.a, edge.b)}-${Math.max(edge.a, edge.b)}`
    const isPath = pathEdges.has(key)
    const isRelaxed = relaxedEdges.has(key)
    ctx.beginPath()
    ctx.moveTo(px(edge.a), py(edge.a))
    ctx.lineTo(px(edge.b), py(edge.b))
    ctx.strokeStyle = isPath ? palette.brand : isRelaxed ? palette.equiv : palette.lineStrong
    ctx.lineWidth = isPath ? 3 : isRelaxed ? 2.2 : 1.2
    ctx.globalAlpha = isPath || isRelaxed ? 1 : 0.7
    ctx.stroke()
    ctx.globalAlpha = 1

    const mx = (px(edge.a) + px(edge.b)) / 2
    const my = (py(edge.a) + py(edge.b)) / 2
    ctx.fillStyle = palette.paper
    ctx.beginPath()
    ctx.arc(mx, my, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = isPath ? palette.brand : palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(String(edge.weight), mx, my + 3)
    ctx.textAlign = 'left'
  }

  for (const node of graph.nodes) {
    const isSettled = settled.value.includes(node.id)
    const isSelected = node.id === selected.value
    const isFrontier = Number.isFinite(distances.value[node.id]) && !isSettled
    const isTarget = node.id === target.value

    ctx.beginPath()
    ctx.arc(px(node.id), py(node.id), 13, 0, Math.PI * 2)
    ctx.fillStyle = isSettled
      ? palette.category.graph
      : isTarget
        ? palette.paper2
        : palette.paper
    ctx.fill()
    ctx.lineWidth = isSelected ? 3 : 1.8
    ctx.strokeStyle = isSelected
      ? palette.brand
      : isFrontier
        ? palette.equiv
        : isTarget
          ? palette.brand
          : palette.lineStrong
    ctx.stroke()

    ctx.fillStyle = isSettled ? palette.paper : palette.ink
    ctx.font = '600 11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(node.label, px(node.id), py(node.id) + 4)
    ctx.fillStyle = isSettled ? palette.muted : palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(format(distances.value[node.id]), px(node.id), py(node.id) + 27)
    ctx.textAlign = 'left'
  }

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('边上的数字是权重，节点下方的数字是当前最短距离', 12, 16)
}
</script>

<template>
  <VizFrame
    title="Dijkstra · 一圈圈确定最短距离"
    subtitle="实心节点已确定，橙色边是本次松弛，蓝色粗线是最终最短路径"
    stage-label="Dijkstra 最短路动画"
    :narration="narration"
    :pseudocode="[
      '$dist[s] \\leftarrow 0$，其余 $\\infty$；$Q \\leftarrow$ 所有点',
      'while $Q \\neq \\emptyset$:',
      '  $u \\leftarrow Q$ 中 $dist$ 最小的点',
      '  从 $Q$ 移除 $u$',
      '  for 每个邻居 $v$:',
      '    if $dist[u] + w(u,v) < dist[v]$:',
      '      $dist[v] \\leftarrow dist[u] + w(u,v)$',
      '      $prev[v] \\leftarrow u$',
      '回溯 $prev$ 得到路径',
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
        aria-label="Dijkstra 最短路动画：节点下方显示当前最短距离，实心节点表示已确定，蓝色粗线是最终路径。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full" :style="{ background: 'var(--color-cat-graph)' }" /> 已确定</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full border-2" :style="{ borderColor: 'var(--color-equiv)' }" /> 前沿</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-equiv" /> 本次松弛（非路径）</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-brand" /> 最短路径</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="text-ink-muted">终点</span>
        <select v-model.number="target" class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs">
          <option v-for="node in graph.nodes.filter((item) => item.id !== start)" :key="node.id" :value="node.id">
            {{ node.label }}
          </option>
        </select>
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        起点固定为 S。换终点会重置动画；边权全部非负，这是 Dijkstra 贪心成立的前提。
      </p>
    </template>
  </VizFrame>
</template>
