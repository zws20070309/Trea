<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import {
  DijkstraRunner,
  sampleGraph,
  type Graph,
  type Relaxation,
} from '@/algorithms/dijkstra'
import type { MetricItem } from './types'

const palette = readPalette()
const start = 0
const target = ref(9)
const cutMode = ref<'none' | 'target'>('none')

/** 只读派生：切断裂模式会删掉与终点相连的所有边，用来观察不可达点保持 ∞ */
const graph = computed<Graph>(() => {
  if (cutMode.value === 'none') return sampleGraph
  return {
    nodes: sampleGraph.nodes,
    edges: sampleGraph.edges.filter(
      (edge) => edge.a !== target.value && edge.b !== target.value,
    ),
  }
})

function createRunner(): DijkstraRunner {
  return new DijkstraRunner(graph.value, start, target.value)
}

let runner = createRunner()
const settled = ref<number[]>([])
const distances = ref<number[]>([...runner.dist])
const predecessors = ref<number[]>([...runner.prev])
const selected = ref(-1)
const relaxations = ref<Relaxation[]>([])
const path = ref<number[]>([])
const finished = ref(false)
const guess = ref<number | null>(null)
const guessCorrect = ref(0)
const guessTotal = ref(0)
const lastGuess = ref('')
const narration = ref(
  '从起点 S 出发，每次从未确定的点里取距离最小的那个。先点一个节点作为「下一次会确认谁」的猜测，再按单步验证；橙色边是本次松弛，边上标注松弛前后的距离。',
)
const codeLine = ref(0)

const frame = useSimLoop({ step, draw, interval: 650 })
const { playing, speed, done } = frame

const pathSum = computed(() => {
  if (path.value.length < 2) return null
  let total = 0
  for (let index = 0; index < path.value.length - 1; index++) {
    const a = path.value[index]!
    const b = path.value[index + 1]!
    const edge = graph.value.edges.find(
      (item) => (item.a === a && item.b === b) || (item.a === b && item.b === a),
    )
    if (!edge) return null
    total += edge.weight
  }
  return total
})

const metrics = computed<MetricItem[]>(() => {
  const frontier = distances.value.filter(
    (value, index) => Number.isFinite(value) && !settled.value.includes(index),
  ).length
  return [
    { label: '已确定', value: `${settled.value.length} / ${graph.value.nodes.length}` },
    {
      label: '当前点距离',
      value: selected.value >= 0 ? format(distances.value[selected.value]) : '—',
    },
    { label: '到终点距离', value: format(distances.value[target.value]) },
    { label: '前沿节点', value: String(frontier) },
    { label: '猜测命中', value: `${guessCorrect.value} / ${guessTotal.value}` },
    {
      label: '路径加总校验',
      value:
        pathSum.value === null
          ? '—'
          : `${pathSum.value} = ${format(distances.value[target.value])} ${
              Math.abs(pathSum.value - (distances.value[target.value] ?? Infinity)) < 1e-9
                ? '✓'
                : '✗'
            }`,
    },
  ]
})

function format(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return '∞'
  return Number.isInteger(value) ? String(value) : value.toFixed(2)
}

function nodeLabel(id: number): string {
  return graph.value.nodes.find((node) => node.id === id)?.label ?? String(id)
}

function evaluateGuess(actual: number): void {
  if (guess.value === null) {
    lastGuess.value = ''
    return
  }
  guessTotal.value++
  const hit = guess.value === actual
  if (hit) guessCorrect.value++
  lastGuess.value = `${hit ? '猜中' : '没猜中'}：你猜 ${nodeLabel(guess.value)}，实际确认 ${nodeLabel(actual)}`
  guess.value = null
}

function step(): boolean {
  if (finished.value) return false
  const event = runner.step()
  settled.value = [...event.settled]
  distances.value = [...runner.dist]
  predecessors.value = [...runner.prev]
  selected.value = event.node
  relaxations.value = event.relaxations

  if (event.type === 'done') {
    finished.value = true
    path.value = runner.path()
    relaxations.value = []
    const reachable = Number.isFinite(runner.dist[target.value])
    codeLine.value = 9
    narration.value = reachable
      ? `队列为空，算法结束。到终点 ${nodeLabel(target.value)} 的最短距离是 ${format(runner.dist[target.value])}，沿前驱回溯的路径加总应为同一个数。`
      : `队列为空，终点 ${nodeLabel(target.value)} 的距离仍是 ∞：它与起点之间没有路径，不可达状态保持不可达，不能用 0 或猜测值代替。`
    return false
  }

  evaluateGuess(event.node)
  const changed = event.relaxations.filter((item) => item.changed)
  const detail = changed.length
    ? changed
        .map(
          (item) =>
            `${nodeLabel(item.to)}: ${format(item.before)} → ${format(item.after)}（prev←${nodeLabel(item.from)}）`,
        )
        .join('；')
    : '没有更短的路径需要更新'

  codeLine.value = changed.length > 0 ? 7 : 5
  narration.value = `确认 ${nodeLabel(event.node)}（当前距离 ${format(event.distance)}），从队列移除并标记已确定；松弛它的邻居：${detail}。${lastGuess.value ? ` ${lastGuess.value}。` : ''}`

  if (event.reachedTarget) {
    finished.value = true
    path.value = runner.path()
    relaxations.value = []
    codeLine.value = 9
    const sum = pathSum.value
    narration.value = `终点 ${nodeLabel(target.value)} 已被确定，最短距离 ${format(runner.dist[target.value])}。路径：${runner
      .path()
      .map((id) => nodeLabel(id))
      .join(' → ')}${sum === null ? '。' : `；沿路径把边权相加得到 ${sum}，与距离一致。`}`
    return false
  }
  return true
}

function reset(): void {
  frame.pause()
  runner = createRunner()
  settled.value = []
  distances.value = [...runner.dist]
  predecessors.value = [...runner.prev]
  selected.value = -1
  relaxations.value = []
  path.value = []
  guess.value = null
  guessCorrect.value = 0
  guessTotal.value = 0
  lastGuess.value = ''
  finished.value = false
  codeLine.value = 0
  done.value = false
  narration.value =
    cutMode.value === 'none'
      ? '从起点 S 出发，每次从未确定的点里取距离最小的那个。先点一个节点作为「下一次会确认谁」的猜测，再按单步验证；橙色边是本次松弛，边上标注松弛前后的距离。'
      : `已切断与 ${nodeLabel(target.value)} 相连的所有边：终点不可达。算法仍会扫完其余节点，但到终点的距离必须保持 ∞。`
  frame.drawNow()
}

watch([target, cutMode], reset)

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

const pad = { top: 24, right: 34, bottom: 38, left: 34 }

function pickNode(event: PointerEvent): void {
  if (finished.value) return
  const stage = size()
  if (stage.width === 0) return
  const area = plotArea(stage, pad)
  let best = -1
  let bestDistance = 18
  for (const node of graph.value.nodes) {
    if (settled.value.includes(node.id)) continue
    const dx = area.x(node.x) - event.offsetX
    const dy = area.y(node.y) - event.offsetY
    const distance = Math.hypot(dx, dy)
    if (distance < bestDistance) {
      bestDistance = distance
      best = node.id
    }
  }
  if (best >= 0) {
    guess.value = best
    narration.value = `把 ${nodeLabel(best)} 记为下一次确认的猜测。按「单步」看看实际取的是不是它；猜错也能从距离对比里看出原因。`
    frame.drawNow()
  }
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return

  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const area = plotArea(stage, pad)
  const px = (id: number): number => area.x(graph.value.nodes[id]!.x)
  const py = (id: number): number => area.y(graph.value.nodes[id]!.y)

  const pathEdges = new Set<string>()
  for (let index = 0; index < path.value.length - 1; index++) {
    const a = path.value[index]!
    const b = path.value[index + 1]!
    pathEdges.add(`${Math.min(a, b)}-${Math.max(a, b)}`)
  }
  const relaxedEdges = new Set(
    relaxations.value
      .filter((item) => item.changed)
      .map((item) => `${Math.min(item.from, item.to)}-${Math.max(item.from, item.to)}`),
  )

  for (const edge of graph.value.edges) {
    const key = `${Math.min(edge.a, edge.b)}-${Math.max(edge.a, edge.b)}`
    const isPath = pathEdges.has(key)
    const isRelaxed = relaxedEdges.has(key)
    ctx.beginPath()
    ctx.moveTo(px(edge.a), py(edge.a))
    ctx.lineTo(px(edge.b), py(edge.b))
    ctx.strokeStyle = isPath ? palette.brand : isRelaxed ? palette.equiv : palette.lineStrong
    ctx.lineWidth = isPath ? 3 : isRelaxed ? 2.4 : 1.2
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

  // 松弛前后：在当前点与邻居的中点附近标注 before → after 和 prev 变化
  relaxations.value
    .filter((item) => item.changed)
    .forEach((item, index) => {
      const mx = (px(item.from) + px(item.to)) / 2
      const my = (py(item.from) + py(item.to)) / 2
      const offset = 12 + (index % 2) * 10
      ctx.fillStyle = palette.paper2
      ctx.fillRect(mx - 24, my + offset - 9, 48, 12)
      ctx.fillStyle = palette.equiv
      ctx.font = '9px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(`${format(item.before)}→${format(item.after)}`, mx, my + offset)
      ctx.textAlign = 'left'
    })

  for (const node of graph.value.nodes) {
    const isSettled = settled.value.includes(node.id)
    const isSelected = node.id === selected.value
    const isFrontier = Number.isFinite(distances.value[node.id]) && !isSettled
    const isTarget = node.id === target.value
    const isGuess = node.id === guess.value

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

    if (isGuess) {
      ctx.beginPath()
      ctx.arc(px(node.id), py(node.id), 18, 0, Math.PI * 2)
      ctx.strokeStyle = palette.danger
      ctx.lineWidth = 1.4
      ctx.setLineDash([3, 3])
      ctx.stroke()
      ctx.setLineDash([])
    }

    ctx.fillStyle = isSettled ? palette.paper : palette.ink
    ctx.font = '600 11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(node.label, px(node.id), py(node.id) + 4)
    ctx.fillStyle = isSettled ? palette.muted : palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(format(distances.value[node.id]), px(node.id), py(node.id) + 27)
    const prev = predecessors.value[node.id] ?? -1
    if (prev >= 0) {
      ctx.fillStyle = palette.subtle
      ctx.font = '9px system-ui, sans-serif'
      ctx.fillText(`prev ${nodeLabel(prev)}`, px(node.id), py(node.id) + 38)
    }
    ctx.textAlign = 'left'
  }

  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('点节点猜下一个确认点；节点下方是距离与前驱', 12, 15)
  if (lastGuess.value) {
    ctx.fillStyle = palette.danger
    ctx.fillText(lastGuess.value, 12, stage.height - 8)
  }
}
</script>

<template>
  <VizFrame
    title="Dijkstra · 一圈圈确定最短距离"
    subtitle="先点节点猜下一个被确认者；橙色边标注松弛前后的距离，节点下方显示当前距离与 prev"
    stage-label="Dijkstra 最短路动画"
    :narration="narration"
    :pseudocode="[
      '$dist[s] \\leftarrow 0$，其余 $\\infty$；$prev \\leftarrow -1$',
      '$Q \\leftarrow$ 所有未确定点',
      'while $Q \\neq \\emptyset$:',
      '  $u \\leftarrow Q$ 中 $dist$ 最小的点',
      '  从 $Q$ 移除 $u$，标记为已确定',
      '  for 每个邻居 $v$:',
      '    if $dist[u] + w(u,v) < dist[v]$:',
      '      $dist[v] \\leftarrow dist[u] + w(u,v)$；$prev[v] \\leftarrow u$',
      '回溯 $prev$ 得到路径，沿路径加总权重复得距离',
      '不可达点保持 $\\infty$，没有路径可回溯',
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
        aria-label="Dijkstra 最短路动画：节点下方显示当前最短距离与前驱，可先点节点猜测下一个确认点；橙色边标注松弛前后的距离，蓝色粗线是最终路径。"
        @pointerdown="pickNode"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full" :style="{ background: 'var(--color-cat-graph)' }" /> 已确定</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full border-2" :style="{ borderColor: 'var(--color-equiv)' }" /> 前沿</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-equiv" /> 本次松弛</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-brand" /> 最短路径</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-3 w-3 rounded-full border-2 border-dashed border-danger" /> 你的猜测</span>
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
      <label class="block text-xs">
        <span class="text-ink-muted">不可达实验</span>
        <select v-model="cutMode" class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs">
          <option value="none">保留所有边</option>
          <option value="target">切断与终点相连的边</option>
        </select>
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        起点固定为 S，边权全部非负，这是 Dijkstra 贪心成立的前提。猜测只影响你的观察，不会改变算法；
        命中率也不代表算得快。切断与终点相连的边后，终点距离会保持 ∞，提示「不可达」而不是 0。
      </p>
    </template>
  </VizFrame>
</template>
