<script setup lang="ts">
import { computed, ref } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { flowGraph, type FlowEdge, type FlowSnapshot } from '@/algorithms/maxflow'
import type { MetricItem } from './types'

const palette = readPalette()
const nodeCount = flowGraph.nodes.length
const source = 0
const sink = 5
const residualMode = ref(false)
const finished = ref(false)
const totalFlow = ref(0)
const augmentCount = ref(0)
const bottleneck = ref(0)
const lastPath = ref<number[]>([])
const snapshot = ref<FlowSnapshot[]>([])
const minCut = ref<{ reachable: boolean[]; edges: FlowEdge[]; capacity: number } | null>(null)
const conservation = ref({ ok: true, difference: 0 })
const codeLine = ref(0)
const narration = ref(
  '从源点 S 到汇点 T。每次在残量网络里选一条还能推流量的路径，推过去的最小残量就是本次增广量。你也可以直接点选参数面板里的候选增广路，走一条和 BFS 不同的路。',
)

let capacity: number[][] = []
let flow: number[][] = []

interface Candidate {
  path: number[]
  delta: number
}

const candidates = ref<Candidate[]>([])

function label(id: number): string {
  return flowGraph.nodes.find((node) => node.id === id)?.label ?? String(id)
}

function residualOf(from: number, to: number): number {
  return (capacity[from]?.[to] ?? 0) - (flow[from]?.[to] ?? 0)
}

function buildSnapshot(): FlowSnapshot[] {
  return flowGraph.edges.map((edge) => ({
    from: edge.from,
    to: edge.to,
    flow: Math.max(0, flow[edge.from]?.[edge.to] ?? 0),
    capacity: edge.capacity,
  }))
}

function checkConservation(): void {
  let worst = 0
  for (let node = 1; node < nodeCount - 1; node++) {
    let inflow = 0
    let outflow = 0
    for (let other = 0; other < nodeCount; other++) {
      inflow += flow[other]?.[node] ?? 0
      outflow += flow[node]?.[other] ?? 0
    }
    worst = Math.max(worst, Math.abs(inflow - outflow))
  }
  conservation.value = { ok: worst < 1e-9, difference: worst }
}

function bfsPath(): number[] {
  const parent = new Array<number>(nodeCount).fill(-1)
  const visited = new Array<boolean>(nodeCount).fill(false)
  visited[source] = true
  const queue = [source]
  while (queue.length > 0) {
    const node = queue.shift()!
    for (let next = 0; next < nodeCount; next++) {
      if (!visited[next] && residualOf(node, next) > 1e-12) {
        visited[next] = true
        parent[next] = node
        queue.push(next)
      }
    }
  }
  if (!visited[sink]) return []
  const path = [sink]
  let cursor = sink
  while (cursor !== source) {
    const previous = parent[cursor]!
    if (previous < 0) return []
    path.unshift(previous)
    cursor = previous
  }
  return path
}

function listCandidates(): Candidate[] {
  const results: Candidate[] = []
  const seen = new Set<string>()
  const walk = (node: number, path: number[], visited: Set<number>): void => {
    if (results.length >= 8) return
    if (node === sink) {
      let delta = Infinity
      for (let index = 0; index < path.length - 1; index++) {
        delta = Math.min(delta, residualOf(path[index]!, path[index + 1]!))
      }
      if (Number.isFinite(delta) && delta > 1e-12) {
        const key = path.join('-')
        if (!seen.has(key)) {
          seen.add(key)
          results.push({ path: [...path], delta })
        }
      }
      return
    }
    for (let next = 0; next < nodeCount; next++) {
      if (visited.has(next) || residualOf(node, next) <= 1e-12) continue
      visited.add(next)
      path.push(next)
      walk(next, path, visited)
      path.pop()
      visited.delete(next)
    }
  }
  walk(source, [source], new Set([source]))
  return results.sort((a, b) => b.delta - a.delta)
}

function computeMinCut(): void {
  const reachable = new Array<boolean>(nodeCount).fill(false)
  reachable[source] = true
  const queue = [source]
  while (queue.length > 0) {
    const node = queue.shift()!
    for (let next = 0; next < nodeCount; next++) {
      if (!reachable[next] && residualOf(node, next) > 1e-12) {
        reachable[next] = true
        queue.push(next)
      }
    }
  }
  const edges = flowGraph.edges.filter(
    (edge) => reachable[edge.from] && !reachable[edge.to],
  )
  minCut.value = {
    reachable,
    edges,
    capacity: edges.reduce((sum, edge) => sum + edge.capacity, 0),
  }
}

function finish(): void {
  finished.value = true
  codeLine.value = 9
  computeMinCut()
  narration.value = `没有增广路了。最大流为 ${totalFlow.value}；从 S 出发在残量网络里能到达的节点构成最小割的 S 侧，割边容量合计 ${minCut.value?.capacity ?? 0}，与最大流同值。`
}

function augment(path: number[]): void {
  if (path.length < 2) {
    finish()
    return
  }
  let delta = Infinity
  for (let index = 0; index < path.length - 1; index++) {
    delta = Math.min(delta, residualOf(path[index]!, path[index + 1]!))
  }
  if (!Number.isFinite(delta) || delta <= 1e-12) {
    finish()
    return
  }
  for (let index = 0; index < path.length - 1; index++) {
    const from = path[index]!
    const to = path[index + 1]!
    flow[from]![to] = (flow[from]?.[to] ?? 0) + delta
    flow[to]![from] = (flow[to]?.[from] ?? 0) - delta
  }
  totalFlow.value += delta
  bottleneck.value = delta
  lastPath.value = [...path]
  augmentCount.value++
  snapshot.value = buildSnapshot()
  checkConservation()
  candidates.value = listCandidates()
  codeLine.value = 6
  const directionNote = path.some((node, index) => {
    if (index === 0) return false
    const prev = path[index - 1]!
    return !flowGraph.edges.some((edge) => edge.from === prev && edge.to === node)
  })
    ? '这条路径用到了反向边：它把之前推过去的一部分流量退回来，残量图里因此出现可退回的容量。'
    : ''
  narration.value = `增广路 ${path.map((id) => label(id)).join(' → ')}：残量最小为 ${delta}，推入后累计流量 ${totalFlow.value}。${directionNote}${
    candidates.value.length === 0 ? ' 残量网络里已经没有 S→T 路径。' : ''
  }`
  if (candidates.value.length === 0) finish()
}

function step(): boolean {
  if (finished.value) {
    narration.value = `已经结束：最大流 ${totalFlow.value}，最小割 ${minCut.value?.capacity ?? 0}。两者相等，是最大流最小割定理的证据；每一步的中间节点都满足流入=流出。`
    codeLine.value = 9
    return false
  }
  const path = bfsPath()
  if (path.length === 0) {
    finish()
    return false
  }
  augment(path)
  return !finished.value
}

function reset(): void {
  frame.pause()
  capacity = Array.from({ length: nodeCount }, () => new Array<number>(nodeCount).fill(0))
  for (const edge of flowGraph.edges) capacity[edge.from]![edge.to] = edge.capacity
  flow = Array.from({ length: nodeCount }, () => new Array<number>(nodeCount).fill(0))
  totalFlow.value = 0
  augmentCount.value = 0
  bottleneck.value = 0
  lastPath.value = []
  snapshot.value = buildSnapshot()
  finished.value = false
  minCut.value = null
  conservation.value = { ok: true, difference: 0 }
  candidates.value = listCandidates()
  codeLine.value = 0
  done.value = false
  narration.value =
    '从源点 S 到汇点 T。每次在残量网络里选一条还能推流量的路径，推过去的最小残量就是本次增广量。你也可以直接点选参数面板里的候选增广路，走一条和 BFS 不同的路。'
  frame.drawNow()
}

// 先建立画布舞台，顶层 reset() 里的 drawNow() 才能提前拿到 context/size
const { bindCanvas, context, size } = useCanvasStage(draw)

const frame = useSimLoop({ step, draw, interval: 850 })
const { playing, speed, done } = frame
reset()

const metrics = computed<MetricItem[]>(() => [
  { label: '当前流量', value: String(totalFlow.value) },
  { label: '增广次数', value: String(augmentCount.value) },
  { label: '本次增广量', value: lastPath.value.length > 1 ? String(bottleneck.value) : '—' },
  {
    label: '最小割容量',
    value: minCut.value ? String(minCut.value.capacity) : '未结束',
  },
  {
    label: '守恒校验',
    value: conservation.value.ok ? '每点流入=流出 ✓' : `最大偏差 ${conservation.value.difference.toFixed(2)}`,
  },
  {
    label: '残量网络',
    value: residualMode.value ? '显示反向边' : '显示流量/容量',
  },
])

function chooseCandidate(candidate: Candidate): void {
  frame.pause()
  augment(candidate.path)
  frame.drawNow()
}

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const area = plotArea(stage, { top: 30, right: 36, bottom: 36, left: 36 })
  const px = (id: number): number => area.x(flowGraph.nodes[id]!.x)
  const py = (id: number): number => area.y(flowGraph.nodes[id]!.y)

  const forwardPath = new Set<string>()
  const reversePath = new Set<string>()
  for (let index = 0; index < lastPath.value.length - 1; index++) {
    const a = lastPath.value[index]!
    const b = lastPath.value[index + 1]!
    const direct = flowGraph.edges.find((edge) => edge.from === a && edge.to === b)
    if (direct) forwardPath.add(`${a}-${b}`)
    else {
      const reverse = flowGraph.edges.find((edge) => edge.from === b && edge.to === a)
      if (reverse) reversePath.add(`${b}-${a}`)
    }
  }

  const cutKeys = new Set(
    (minCut.value?.edges ?? []).map((edge) => `${edge.from}-${edge.to}`),
  )

  const snapshotData = snapshot.value
  for (const edge of snapshotData) {
    const x1 = px(edge.from)
    const y1 = py(edge.from)
    const x2 = px(edge.to)
    const y2 = py(edge.to)
    const angle = Math.atan2(y2 - y1, x2 - x1)
    const startX = x1 + Math.cos(angle) * 16
    const startY = y1 + Math.sin(angle) * 16
    const endX = x2 - Math.cos(angle) * 16
    const endY = y2 - Math.sin(angle) * 16
    const key = `${edge.from}-${edge.to}`
    const isPath = forwardPath.has(key)
    const isReversePath = reversePath.has(key)
    const isCut = cutKeys.has(key)
    const residual = edge.capacity - edge.flow

    ctx.beginPath()
    ctx.moveTo(startX, startY)
    ctx.lineTo(endX, endY)
    ctx.strokeStyle = isCut
      ? palette.danger
      : isPath
        ? palette.brand
        : isReversePath
          ? palette.equiv
          : palette.lineStrong
    ctx.lineWidth = isCut ? 3.2 : isPath ? 2.8 : isReversePath ? 2.4 : 1.3
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(endX, endY)
    ctx.lineTo(endX - Math.cos(angle - 0.4) * 9, endY - Math.sin(angle - 0.4) * 9)
    ctx.lineTo(endX - Math.cos(angle + 0.4) * 9, endY - Math.sin(angle + 0.4) * 9)
    ctx.closePath()
    ctx.fillStyle = isCut
      ? palette.danger
      : isPath
        ? palette.brand
        : isReversePath
          ? palette.equiv
          : palette.lineStrong
    ctx.fill()

    const mx = (startX + endX) / 2
    const my = (startY + endY) / 2
    const text = residualMode.value ? String(Math.max(0, residual)) : `${edge.flow}/${edge.capacity}`
    ctx.fillStyle = palette.paper
    ctx.fillRect(mx - 20, my - 9, 40, 15)
    ctx.fillStyle = isCut ? palette.danger : residual > 0 ? palette.muted : palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(text, mx, my + 2)
    ctx.textAlign = 'left'

    if (residualMode.value && edge.flow > 0) {
      // 反向边：从 to 回到 from，画成弯的虚线，标签是当前可退回的流量
      const offset = 14
      const nx = -(y2 - y1)
      const ny = x2 - x1
      const norm = Math.max(1e-9, Math.hypot(nx, ny))
      const c1x = (x1 + x2) / 2 + (nx / norm) * offset
      const c1y = (y1 + y2) / 2 + (ny / norm) * offset
      ctx.beginPath()
      ctx.moveTo(x2 - Math.cos(angle) * 16, y2 - Math.sin(angle) * 16)
      ctx.quadraticCurveTo(c1x, c1y, x1 + Math.cos(angle) * 16, y1 + Math.sin(angle) * 16)
      ctx.strokeStyle = palette.danger
      ctx.lineWidth = 1.2
      ctx.setLineDash([4, 3])
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = palette.danger
      ctx.font = '9px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(`退回 ${edge.flow}`, c1x, c1y - 2)
      ctx.textAlign = 'left'
    }
  }

  flowGraph.nodes.forEach((node) => {
    const isEnd = node.id === source || node.id === sink
    const reachable = minCut.value?.reachable[node.id] ?? false
    ctx.beginPath()
    ctx.arc(px(node.id), py(node.id), 16, 0, Math.PI * 2)
    ctx.fillStyle = isEnd
      ? palette.brand
      : minCut.value
        ? reachable
          ? palette.paper2
          : palette.paper3
        : palette.paper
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

  if (minCut.value) {
    const sSide = flowGraph.nodes
      .filter((node) => minCut.value!.reachable[node.id])
      .map((node) => node.label)
      .join('')
    const tSide = flowGraph.nodes
      .filter((node) => !minCut.value!.reachable[node.id])
      .map((node) => node.label)
      .join('')
    ctx.fillStyle = palette.danger
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`最小割：{${sSide}} | {${tSide}} · 容量 ${minCut.value.capacity}`, 12, stage.height - 8)
  }

  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(
    residualMode.value
      ? '残量图：实线正向剩余容量，红色虚线是反向边（可退回的流量）'
      : '标签是「流量 / 容量」；蓝色路径为本次增广路',
    12,
    15,
  )
}
</script>

<template>
  <VizFrame
    title="最大流 · 不断找增广路"
    subtitle="可点选候选增广路；切到残量图看反向边；结束时从 S 侧可达集给出同值最小割"
    stage-label="最大流增广路径动画"
    :narration="narration"
    :pseudocode="[
      '初始化容量网络与 $flow \\leftarrow 0$',
      'while 残量网络存在 $s \\rightarrow t$ 路径:',
      '  选一条增广路 $P$（可点选候选）',
      '  $\\delta \\leftarrow P$ 上最小残量',
      '  for $e \\in P$: $flow[e] \\leftarrow flow[e] + \\delta$',
      '  反向边获得可退回的残量 $flow[e^R] \\leftarrow flow[e^R] - \\delta$',
      '  总流量 $\\leftarrow$ 总流量 $+ \\delta$',
      '  检查每条边 $0 \\le flow \\le cap$ 与中间点流入=流出',
      '没有增广路时，最大流 = 总流量',
      '从 $s$ 的残量可达集给出同值最小割',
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
        aria-label="最大流动画：有向网络边上的标签是当前流量与容量；可切换残量图查看反向边，结束时红色边是最小割。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-brand" /> 增广路</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-equiv" /> 用到反向边</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-danger" /> 最小割</span>
      <span>S 是源点，T 是汇点</span>
    </template>

    <template #params>
      <label class="flex min-h-11 items-center gap-2 text-xs text-ink-muted">
        <input v-model="residualMode" type="checkbox" class="h-4 w-4 accent-brand" />
        切到残量图（显示反向边）
      </label>
      <div class="rounded border border-line bg-paper px-2 py-2">
        <p class="text-[11px] font-medium text-ink">候选增广路（点一条直接推流）</p>
        <div class="mt-1 space-y-1">
          <button
            v-for="candidate in candidates"
            :key="candidate.path.join('-')"
            type="button"
            class="block w-full min-h-8 rounded border border-line-strong px-1.5 py-1 text-left text-[11px] leading-snug text-ink-muted transition-colors duration-150 hover:bg-paper-3"
            @click="chooseCandidate(candidate)"
          >
            {{ candidate.path.map((id) => label(id)).join(' → ') }} · 可增广 {{ candidate.delta }}
          </button>
          <p v-if="candidates.length === 0" class="text-[11px] text-ink-subtle">没有 S→T 路径，已达到最大流。</p>
        </div>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        这里用残量网络逐条推流，不依赖固定顺序；点不同候选路会得到不同中间过程，但最大流值相同。
        反向边不是「负流量」，而是把之前推过去的流量退回来；最小割与最大流相等，是结束时的证据。
      </p>
    </template>
  </VizFrame>
</template>
