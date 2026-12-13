<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { kruskalSteps, mstGraph } from '@/algorithms/mst'
import { DijkstraRunner, type Graph } from '@/algorithms/dijkstra'
import type { MetricItem } from './types'

const palette = readPalette()
const steps = kruskalSteps(mstGraph.nodes.length, mstGraph.edges)
const stepIndex = ref(0)
const showShortest = ref(false)
const previewKey = ref<string | null>(null)
const previewPath = ref<number[]>([])
const previewProgress = ref(1)
const codeLine = ref(0)
const narration = ref(
  '八座城市、十三条候选边。Kruskal 按权重从小到大试边：只要不成环就收下，选够 7 条边时总权重最小。选一条「看起来便宜」的候选边，看它为什么会成环。',
)

const frame = useSimLoop({ step, draw, interval: 750 })
const { playing, speed, done } = frame

const current = computed(() => (stepIndex.value > 0 ? steps[stepIndex.value - 1]! : null))

function label(id: number): string {
  return mstGraph.nodes.find((node) => node.id === id)?.label ?? String(id)
}

function keyOf(a: number, b: number): string {
  return `${Math.min(a, b)}-${Math.max(a, b)}`
}

const revealed = computed(() => steps.slice(0, stepIndex.value))
const accepted = computed(() => {
  const set = new Set<string>()
  for (const item of revealed.value) if (item.accepted) set.add(keyOf(item.edge.a, item.edge.b))
  return set
})
const finalAccepted = computed(() => {
  const last = steps[steps.length - 1]
  const set = new Set<string>()
  for (const edge of last?.selected ?? []) set.add(keyOf(edge.a, edge.b))
  return set
})

/** 最终树里会成环的候选边：这些边权重再小也不能进 MST */
const rejected = computed(() =>
  mstGraph.edges
    .filter((edge) => !finalAccepted.value.has(keyOf(edge.a, edge.b)))
    .sort((a, b) => a.weight - b.weight),
)

/** 从同一根 A 出发的最短路树：与 MST 优化的目标不同 */
const shortest = computed(() => {
  const graph: Graph = {
    nodes: mstGraph.nodes.map((node) => ({ ...node })),
    edges: mstGraph.edges.map((edge) => ({ ...edge })),
  }
  const runner = new DijkstraRunner(graph, 0, 7)
  while (!runner.done) runner.step()
  const edges: { a: number; b: number; weight: number }[] = []
  let total = 0
  runner.prev.forEach((prev, node) => {
    if (node === 0 || prev < 0) return
    const edge = graph.edges.find(
      (item) => (item.a === prev && item.b === node) || (item.a === node && item.b === prev),
    )
    if (!edge) return
    edges.push({ a: prev, b: node, weight: edge.weight })
    total += edge.weight
  })
  return { edges, total }
})

const metrics = computed<MetricItem[]>(() => {
  const selected = current.value?.selected.length ?? 0
  const total = current.value?.total ?? 0
  return [
    { label: '已选边', value: `${selected} / ${mstGraph.nodes.length - 1}` },
    { label: '总权重', value: current.value ? String(total) : '—' },
    {
      label: '当前边',
      value: current.value
        ? `${label(current.value.edge.a)}–${label(current.value.edge.b)}（${current.value.edge.weight}）`
        : '—',
    },
    { label: '连通分量', value: String(current.value?.components ?? mstGraph.nodes.length) },
    {
      label: 'MST 校验',
      value:
        current.value && current.value.selected.length === mstGraph.nodes.length - 1
          ? `${selected} = ${mstGraph.nodes.length}−1 ✓，Σw=${total}`
          : '尚未选满 n−1 条',
    },
    { label: '最短路树总权', value: String(shortest.value.total) },
  ]
})

function step(): boolean {
  if (stepIndex.value >= steps.length) {
    narration.value = `最小生成树完成：共 ${mstGraph.nodes.length - 1} 条边，总权重 ${steps[steps.length - 1]?.total ?? 0}。右下角可叠加同一根出发的最短路树：它让每个点到根的单条路径最短，总权通常更大，两者优化的不是同一个量。`
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  const item = steps[stepIndex.value - 1]!
  codeLine.value = item.accepted ? 5 : 3
  narration.value = item.accepted
    ? `边 ${label(item.edge.a)}–${label(item.edge.b)}（权重 ${item.edge.weight}）两端不在同一连通块，收下；当前总权重 ${item.total}。`
    : `边 ${label(item.edge.a)}–${label(item.edge.b)}（权重 ${item.edge.weight}）会成环，跳过。可以在参数面板选它，逐段点亮树里已有的路径。`
  return stepIndex.value < steps.length
}

let cycleRaf = 0

function animateCycle(): void {
  if (cycleRaf) cancelAnimationFrame(cycleRaf)
  const start = performance.now()
  const tick = (now: number): void => {
    previewProgress.value = Math.min(1, (now - start) / 700)
    frame.drawNow()
    if (previewProgress.value < 1) cycleRaf = requestAnimationFrame(tick)
    else cycleRaf = 0
  }
  previewProgress.value = 0
  cycleRaf = requestAnimationFrame(tick)
}

/** 在最终 MST 里找两端路径：用来解释为什么这条便宜边会成环 */
function findTreePath(a: number, b: number): number[] {
  const adjacency = new Map<number, number[]>()
  for (const edge of steps[steps.length - 1]?.selected ?? []) {
    const listA = adjacency.get(edge.a) ?? []
    listA.push(edge.b)
    adjacency.set(edge.a, listA)
    const listB = adjacency.get(edge.b) ?? []
    listB.push(edge.a)
    adjacency.set(edge.b, listB)
  }
  const previous = new Map<number, number>()
  const queue = [a]
  const seen = new Set<number>([a])
  while (queue.length > 0) {
    const node = queue.shift()!
    if (node === b) break
    for (const next of adjacency.get(node) ?? []) {
      if (seen.has(next)) continue
      seen.add(next)
      previous.set(next, node)
      queue.push(next)
    }
  }
  if (!seen.has(b)) return []
  const path = [b]
  let cursor = b
  while (cursor !== a) {
    const parent = previous.get(cursor)
    if (parent === undefined) return []
    path.unshift(parent)
    cursor = parent
  }
  return path
}

function selectRejected(a: number, b: number, weight: number): void {
  frame.pause()
  previewKey.value = keyOf(a, b)
  previewPath.value = findTreePath(a, b)
  previewProgress.value = 1
  codeLine.value = 3
  if (previewPath.value.length === 0) {
    narration.value = `边 ${label(a)}–${label(b)}（权重 ${weight}）的两端在最终 MST 里不连通，说明它其实是一条冗余边；只有在连通图里才会恰好有 n−1 条树边。`
  } else {
    const pathWeight = previewPath.value.reduce((total, node, index) => {
      if (index === 0) return total
      const prev = previewPath.value[index - 1]!
      const edge = mstGraph.edges.find(
        (item) => (item.a === prev && item.b === node) || (item.a === node && item.b === prev),
      )
      return total + (edge?.weight ?? 0)
    }, 0)
    narration.value = `边 ${label(a)}–${label(b)}（权重 ${weight}）两端已在同一棵树：路径 ${previewPath.value
      .map((node) => label(node))
      .join(' → ')}（已有边权和 ${pathWeight}）。再加这条边就形成环，所以 Kruskal 必须跳过它；这就是「便宜也不能要」。`
  }
  animateCycle()
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  previewKey.value = null
  previewPath.value = []
  previewProgress.value = 1
  codeLine.value = 0
  done.value = false
  if (cycleRaf) cancelAnimationFrame(cycleRaf)
  cycleRaf = 0
  narration.value =
    '八座城市、十三条候选边。Kruskal 按权重从小到大试边：只要不成环就收下，选够 7 条边时总权重最小。选一条「看起来便宜」的候选边，看它为什么会成环。'
  frame.drawNow()
}

onBeforeUnmount(() => {
  if (cycleRaf) cancelAnimationFrame(cycleRaf)
})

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

  const area = plotArea(stage, { top: 28, right: 30, bottom: 36, left: 30 })
  const px = (id: number): number => area.x(mstGraph.nodes[id]!.x)
  const py = (id: number): number => area.y(mstGraph.nodes[id]!.y)

  const rejectedKeys = new Set<string>()
  for (const item of revealed.value) {
    if (!item.accepted) rejectedKeys.add(keyOf(item.edge.a, item.edge.b))
  }
  const currentKey = current.value ? keyOf(current.value.edge.a, current.value.edge.b) : ''

  const pathKeys = new Set<string>()
  const pathEdgeOrder = new Map<string, number>()
  for (let index = 0; index < previewPath.value.length - 1; index++) {
    const a = previewPath.value[index]!
    const b = previewPath.value[index + 1]!
    const key = keyOf(a, b)
    pathKeys.add(key)
    pathEdgeOrder.set(key, index)
  }
  const visiblePath = Math.ceil(previewProgress.value * Math.max(0, previewPath.value.length - 1))

  for (const edge of mstGraph.edges) {
    const key = keyOf(edge.a, edge.b)
    const isAccepted = accepted.value.has(key)
    const isRejected = rejectedKeys.has(key) && !isAccepted
    const isCurrent = key === currentKey
    const isPreview = previewKey.value === key
    const inCycle = pathKeys.has(key)
    const cycleIndex = pathEdgeOrder.get(key) ?? -1
    const lit = inCycle && cycleIndex < visiblePath
    ctx.beginPath()
    ctx.moveTo(px(edge.a), py(edge.a))
    ctx.lineTo(px(edge.b), py(edge.b))
    ctx.strokeStyle = lit
      ? palette.category.graph
      : isPreview
        ? palette.danger
        : isCurrent
          ? palette.equiv
          : isAccepted
            ? palette.ink
            : isRejected
              ? palette.danger
              : palette.line
    ctx.lineWidth = lit ? 3.4 : isPreview || isCurrent ? 3 : isAccepted ? 2.4 : 1.2
    ctx.setLineDash(isRejected && !isPreview ? [4, 4] : isPreview ? [6, 3] : [])
    ctx.globalAlpha = isRejected && !isPreview && !inCycle ? 0.5 : 1
    ctx.stroke()
    ctx.setLineDash([])
    ctx.globalAlpha = 1

    const mx = (px(edge.a) + px(edge.b)) / 2
    const my = (py(edge.a) + py(edge.b)) / 2
    ctx.fillStyle = isAccepted || isCurrent || lit ? palette.ink : palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(String(edge.weight), mx, my - 4)
    if (lit) {
      ctx.fillStyle = palette.category.graph
      ctx.font = '9px system-ui, sans-serif'
      ctx.fillText(String(cycleIndex + 1), mx, my + 9)
    }
    ctx.textAlign = 'left'
  }

  if (showShortest.value) {
    ctx.globalAlpha = 0.85
    for (const edge of shortest.value.edges) {
      ctx.beginPath()
      const x1 = px(edge.a)
      const y1 = py(edge.a)
      const x2 = px(edge.b)
      const y2 = py(edge.b)
      const nx = -(y2 - y1)
      const ny = x2 - x1
      const norm = Math.max(1e-9, Math.hypot(nx, ny))
      const offset = 5
      ctx.moveTo(x1 + (nx / norm) * offset, y1 + (ny / norm) * offset)
      ctx.lineTo(x2 + (nx / norm) * offset, y2 + (ny / norm) * offset)
      ctx.strokeStyle = palette.brand
      ctx.lineWidth = 1.6
      ctx.setLineDash([6, 3])
      ctx.stroke()
      ctx.setLineDash([])
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.brand
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`最短路树 Σw=${shortest.value.total}`, 12, stage.height - 8)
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
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('深色边已收下，红色虚线会成环；点右侧候选边可逐段点亮环路径', 12, 15)
}
</script>

<template>
  <VizFrame
    title="最小生成树 · 不成环就收下"
    subtitle="按边权从小到大尝试；选一条会成环的候选边，树里两端路径会逐段点亮；可叠加同一根出发的最短路树"
    stage-label="最小生成树动画"
    :narration="narration"
    :pseudocode="[
      '$E \\leftarrow$ 按权重升序排序',
      '$T \\leftarrow \\emptyset$；并查集初始化',
      'for $e = (u,v,w)$ in $E$:',
      '  if $find(u) = find(v)$: 跳过（会成环）',
      '  else:',
      '    $T \\leftarrow T \\cup \\{e\\}$；$union(u,v)$',
      '  if $|T| = V-1$: break',
      '返回 $T$（连通图恰有 $n-1$ 条边）',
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
        aria-label="最小生成树动画：边按权重排序依次尝试，深色边加入生成树，红色虚线表示会形成环而被跳过；选中候选边后树内路径逐段点亮。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-ink" /> 已选边</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t border-dashed border-danger" /> 成环跳过</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-cat-graph" /> 环路径（逐段）</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t border-dashed border-brand" /> 最短路树</span>
    </template>

    <template #params>
      <label class="flex min-h-11 items-center gap-2 text-xs text-ink-muted">
        <input v-model="showShortest" type="checkbox" class="h-4 w-4 accent-brand" />
        叠加同一根 A 出发的最短路树
      </label>
      <div class="rounded border border-line bg-paper px-2 py-2">
        <p class="text-[11px] font-medium text-ink">选一条候选边看它为何成环</p>
        <div class="mt-1 flex flex-wrap gap-1">
          <button
            v-for="edge in rejected"
            :key="`${edge.a}-${edge.b}`"
            type="button"
            class="min-h-8 rounded border px-1.5 text-[11px] transition-colors duration-150"
            :class="previewKey === `${Math.min(edge.a, edge.b)}-${Math.max(edge.a, edge.b)}` ? 'border-danger text-danger' : 'border-line-strong text-ink-muted hover:bg-paper-3'"
            @click="selectRejected(edge.a, edge.b, edge.weight)"
          >
            {{ label(edge.a) }}–{{ label(edge.b) }}（{{ edge.weight }}）
          </button>
        </div>
        <p v-if="previewPath.length > 0" class="mt-1 text-[11px] text-ink-subtle">
          树内路径：{{ previewPath.map((node) => label(node)).join(' → ') }}
        </p>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        边权相同时最小生成树可能不唯一，但总权重唯一；连通图最终恰有 n−1 条边。Kruskal 的并查集负责快速判断「是否已经连通」。
        最短路树让每个点到根的单条路径最短，不保证总权最小，两者不能互相替代。
      </p>
    </template>
  </VizFrame>
</template>
