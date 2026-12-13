<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { dbscan } from '@/algorithms/dbscan'
import { makeBlobs } from '@/algorithms/kmeans'
import { mulberry32 } from '@/core/math/prng'
import type { Point } from '@/algorithms/tsp'
import type { MetricItem } from './types'

const palette = readPalette()
const centers = [
  { x: 0.24, y: 0.3 },
  { x: 0.73, y: 0.3 },
  { x: 0.48, y: 0.76 },
]
const points: Point[] = makeBlobs(centers, 30, 0.075, 20261210)
const random = mulberry32(20261210)
for (let index = 0; index < 12; index++) {
  points.push({ x: 0.05 + random() * 0.9, y: 0.05 + random() * 0.9 })
}

const eps = ref(0.07)
const minPts = ref(5)
const eventIndex = ref(0)
const selected = ref<number | null>(null)
const narration = ref(
  '三个密度团，外加 12 个散点。拖 eps 改变邻域半径，点任意散点可查看它圆内的样本、是否含自身，以及它是核心点、边界点还是噪声。',
)

const result = computed(() => dbscan(points, eps.value, minPts.value))
const frame = useSimLoop({ step, draw, interval: 130 })
const { playing, speed, done } = frame

const codeLine = ref(0)

const revealed = computed(() => {
  const labels = new Array<number>(points.length).fill(-2)
  const core = new Array<boolean>(points.length).fill(false)
  const events = result.value.events
  for (let index = 0; index < Math.min(eventIndex.value, events.length); index++) {
    const event = events[index]!
    if (event.label >= 0) labels[event.point] = event.label
    else labels[event.point] = -1
    if (event.type === 'core') core[event.point] = true
  }
  return { labels, core }
})

const counts = computed(() => {
  const labels = result.value.labels
  const clusters = new Set(labels.filter((label) => label >= 0))
  let border = 0
  labels.forEach((label, index) => {
    if (label >= 0 && !result.value.core[index]) border++
  })
  return {
    clusters: clusters.size,
    core: result.value.core.filter(Boolean).length,
    border,
    noise: labels.filter((label) => label === -1).length,
  }
})

/** 轮廓系数只在至少两个簇、且不是全噪声时才有意义；单簇/全噪声返回 null */
const silhouette = computed(() => {
  const labels = result.value.labels
  if (counts.value.clusters === 0) return { value: null as number | null, note: '全噪声' }
  if (counts.value.clusters === 1) return { value: null as number | null, note: '单簇' }
  const members = new Map<number, number[]>()
  labels.forEach((label, index) => {
    if (label < 0) return
    const list = members.get(label) ?? []
    list.push(index)
    members.set(label, list)
  })
  const meanDistance = (index: number, group: number[]): number => {
    if (group.length === 0) return 0
    const point = points[index]!
    let total = 0
    let used = 0
    for (const other of group) {
      if (other === index) continue
      const target = points[other]!
      total += Math.hypot(point.x - target.x, point.y - target.y)
      used++
    }
    return used > 0 ? total / used : 0
  }
  let total = 0
  let used = 0
  labels.forEach((label, index) => {
    if (label < 0) return
    const own = members.get(label) ?? []
    if (own.length < 2) {
      total += 0
      used++
      return
    }
    const a = meanDistance(index, own)
    let b = Infinity
    for (const [otherLabel, group] of members) {
      if (otherLabel === label) continue
      b = Math.min(b, meanDistance(index, group))
    }
    const denominator = Math.max(a, b)
    total += denominator > 1e-12 ? (b - a) / denominator : 0
    used++
  })
  return { value: used > 0 ? total / used : null, note: '噪声已排除' }
})

const neighborhood = computed(() => {
  if (selected.value === null) return []
  const point = points[selected.value]!
  const list: number[] = []
  points.forEach((other, index) => {
    if (Math.hypot(other.x - point.x, other.y - point.y) <= eps.value) list.push(index)
  })
  return list
})

const selectedState = computed(() => {
  const index = selected.value
  if (index === null) return null
  if (result.value.core[index]) return '核心点'
  if (result.value.labels[index] === -1) return '噪声'
  if ((result.value.labels[index] ?? -2) >= 0) return '边界点'
  return '未访问'
})

/** 密度可达来源：核心点由自身出发；边界点要指出把它纳入邻域的核心点 */
const reachability = computed(() => {
  const index = selected.value
  if (index === null) return null
  const point = points[index]!
  if (result.value.core[index]) {
    return { kind: 'core' as const, sources: [index] }
  }
  const sources: number[] = []
  result.value.core.forEach((isCore, other) => {
    if (!isCore) return
    const target = points[other]!
    if (Math.hypot(target.x - point.x, target.y - point.y) <= eps.value) sources.push(other)
  })
  if (sources.length > 0) return { kind: 'border' as const, sources }
  return { kind: 'noise' as const, sources: [] }
})

const metrics = computed<MetricItem[]>(() => [
  { label: '簇数', value: String(counts.value.clusters) },
  { label: '核心点', value: String(counts.value.core) },
  { label: '边界点', value: String(counts.value.border) },
  { label: '噪声', value: String(counts.value.noise) },
  {
    label: '选中点圆内',
    value: selected.value === null ? '点击散点' : `${neighborhood.value.length}（含自身）`,
  },
  {
    label: '轮廓系数',
    value:
      silhouette.value.value === null
        ? `不适用（${silhouette.value.note}）`
        : silhouette.value.value.toFixed(3),
  },
])

function describeSelection(): void {
  const index = selected.value
  if (index === null) return
  const size = neighborhood.value.length
  const state = selectedState.value ?? '未访问'
  const sources = reachability.value?.sources ?? []
  const chain =
    reachability.value?.kind === 'border'
      ? `它落在核心点 ${sources.map((source) => `#${source + 1}`).join('、')} 的 eps 圆内，由该核心点直接密度可达，所以并入库。`
      : reachability.value?.kind === 'noise'
        ? '它的 eps 圆内没有核心点，也没有任何核心点把它纳入邻域，因此不与任何簇密度可达。'
        : `它自己是核心点，圆内另外 ${Math.max(0, size - 1)} 个样本与它直接密度可达。`
  const detail =
    state === '核心点'
      ? `邻域样本数 ${size} ≥ MinPts=${minPts.value}，它自己也在圆内，是核心点。`
      : state === '边界点'
        ? `邻域只有 ${size} 个样本（< MinPts=${minPts.value}），本身不是核心点。`
        : `邻域只有 ${size} 个样本（< MinPts=${minPts.value}），也不在任何核心点圆内，标为噪声。`
  narration.value = `点 #${index + 1}：${detail}${chain}轮廓系数按当前参数的最终结果计算。`
}

function step(): boolean {
  if (eventIndex.value >= result.value.events.length) {
    const sil = silhouette.value
    narration.value =
      sil.value === null
        ? `扫描结束：${counts.value.clusters} 个簇、${counts.value.noise} 个噪声。当前是${sil.note}，轮廓系数没有定义，不能把 0 当作有效分数。`
        : `扫描结束：${counts.value.clusters} 个簇、${counts.value.noise} 个噪声。轮廓系数 ${sil.value.toFixed(3)}（噪声已排除）只描述这一组参数的划分，不代表最优。`
    codeLine.value = 9
    return false
  }
  const event = result.value.events[eventIndex.value]!
  eventIndex.value++
  codeLine.value = event.type === 'noise' ? 3 : event.type === 'core' ? 4 : 7
  const label = event.label >= 0 ? `簇 ${event.label + 1}` : '噪声'
  if (event.type === 'core') {
    narration.value = `点 #${event.point + 1} 的 eps 邻域至少有 ${minPts.value} 个点，是核心点；它以 ${label} 为起点扩展。`
  } else if (event.type === 'border') {
    narration.value = `点 #${event.point + 1} 邻域不足 ${minPts.value} 个点，但与核心点密度相连，作为边界点加入${label}。`
  } else if (event.type === 'noise') {
    narration.value = `点 #${event.point + 1} 邻域不足 ${minPts.value} 个点，且不在任何核心点邻域内，标为噪声。`
  } else {
    narration.value = `点 #${event.point + 1} 与已有簇密度相连，并入${label}。`
  }
  return eventIndex.value < result.value.events.length
}

function reset(clearSelection = true): void {
  frame.pause()
  eventIndex.value = 0
  codeLine.value = 0
  done.value = false
  if (clearSelection) selected.value = null
  narration.value =
    '三个密度团，外加 12 个散点。拖 eps 改变邻域半径，点任意散点可查看它圆内的样本、是否含自身，以及它是核心点、边界点还是噪声。'
  frame.drawNow()
}

watch([eps, minPts], () => reset(false))

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

const pad = { top: 22, right: 26, bottom: 30, left: 26 }

function pickPoint(event: PointerEvent): void {
  const stage = size()
  if (stage.width === 0) return
  const area = plotArea(stage, pad)
  const dataX = (event.offsetX - pad.left) / area.width
  const dataY = 1 - (event.offsetY - pad.top) / area.height
  if (dataX < -0.02 || dataX > 1.02 || dataY < -0.02 || dataY > 1.02) return
  let best = -1
  let bestDistance = 16
  points.forEach((point, index) => {
    const dx = (point.x - dataX) * area.width
    const dy = (point.y - dataY) * area.height
    const distance = Math.hypot(dx, dy)
    if (distance < bestDistance) {
      bestDistance = distance
      best = index
    }
  })
  if (best >= 0) {
    selected.value = best
    describeSelection()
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
  const px = (x: number): number => area.x(x)
  const py = (y: number): number => area.y(y)
  const currentEvent = result.value.events[Math.max(0, eventIndex.value - 1)]
  const currentPoint = currentEvent ? points[currentEvent.point]! : null

  if (currentPoint) {
    // eps 是数据空间里的欧氏半径，画布非等比时应映射成椭圆
    ctx.beginPath()
    ctx.ellipse(
      px(currentPoint.x),
      py(currentPoint.y),
      eps.value * area.width,
      eps.value * area.height,
      0,
      0,
      Math.PI * 2,
    )
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = palette.category.clustering
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.setLineDash([])
  }

  // 选中点的 eps 邻域：连线到每个圆内样本，圆用实线以便和动画椭圆区分
  const chosen = selected.value
  if (chosen !== null) {
    const point = points[chosen]!
    ctx.beginPath()
    ctx.ellipse(
      px(point.x),
      py(point.y),
      eps.value * area.width,
      eps.value * area.height,
      0,
      0,
      Math.PI * 2,
    )
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.globalAlpha = 0.45
    for (const index of neighborhood.value) {
      if (index === chosen) continue
      const other = points[index]!
      ctx.beginPath()
      ctx.moveTo(px(point.x), py(point.y))
      ctx.lineTo(px(other.x), py(other.y))
      ctx.strokeStyle = palette.brand
      ctx.lineWidth = 0.8
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  points.forEach((point, index) => {
    const label = revealed.value.labels[index]!
    const isCore = revealed.value.core[index]!
    const isNoise = label === -1
    const isUnseen = label === -2
    const isNeighbor = chosen !== null && neighborhood.value.includes(index)
    if (isUnseen) {
      ctx.beginPath()
      ctx.arc(px(point.x), py(point.y), 2.4, 0, Math.PI * 2)
      ctx.fillStyle = palette.lineStrong
      ctx.fill()
      return
    }
    if (isNoise) {
      ctx.strokeStyle = palette.danger
      ctx.lineWidth = 1.6
      const x = px(point.x)
      const y = py(point.y)
      ctx.beginPath()
      ctx.moveTo(x - 3, y - 3)
      ctx.lineTo(x + 3, y + 3)
      ctx.moveTo(x + 3, y - 3)
      ctx.lineTo(x - 3, y + 3)
      ctx.stroke()
      return
    }
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), isCore ? 4 : 3, 0, Math.PI * 2)
    ctx.fillStyle = palette.series[label % palette.series.length]!
    ctx.globalAlpha = 0.75
    ctx.fill()
    ctx.globalAlpha = 1
    if (isCore) {
      ctx.strokeStyle = palette.paper
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
    if (isNeighbor) {
      ctx.beginPath()
      ctx.arc(px(point.x), py(point.y), isCore ? 6.4 : 5.4, 0, Math.PI * 2)
      ctx.strokeStyle = palette.brand
      ctx.lineWidth = 1.2
      ctx.stroke()
    }
  })

  if (chosen !== null) {
    const point = points[chosen]!
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 7, 0, Math.PI * 2)
    ctx.strokeStyle = palette.ink
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = palette.ink
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`#${chosen + 1} ${selectedState.value ?? ''}`, px(point.x) + 9, py(point.y) - 8)
  }

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(`eps = ${eps.value.toFixed(3)} · MinPts = ${minPts.value}`, 12, 16)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('点击散点查看它的 eps 邻域', 12, stage.height - 8)
}
</script>

<template>
  <VizFrame
    title="DBSCAN · 密度相连的点连成一片"
    subtitle="虚线圆是当前动画点的 eps 邻域；点击散点可固定查看它圆内的样本与核心/边界/噪声身份"
    stage-label="DBSCAN 密度聚类动画"
    :narration="narration"
    :pseudocode="[
      '标记所有点为未访问',
      'for 每个未访问点 $p$:',
      '  $N \\leftarrow p$ 的 $\\varepsilon$ 邻域（含自身）',
      '  if $|N| < \\mathrm{MinPts}$: 暂标 $p$ 为噪声',
      '  else: $p$ 是核心点，新建簇 $C$',
      '    for $q \\in N$:',
      '      若 $q$ 未访问，扩展其 $\\varepsilon$ 邻域',
      '      若 $q$ 属于其他簇，按密度相连并入 $C$',
      '返回簇、核心点与噪声',
      '用轮廓系数评估（全噪声/单簇时不适用）',
    ]"
    :code-line="codeLine"
    :metrics="metrics"
    :playing="playing"
    :done="done"
    :speed="speed"
    @toggle="toggle"
    @step="frame.stepOnce"
    @reset="reset()"
    @update:speed="setSpeed"
  >
    <template #canvas>
      <canvas
        :ref="bindCanvas"
        class="h-[330px] w-full sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="DBSCAN 聚类动画：点按簇着色，大点是核心点，红叉是噪声；虚线圆显示动画点的 eps 邻域，点击散点后实线圆显示所选点的邻域与连线。"
        @pointerdown="pickPoint"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-s1" /> 簇 1</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-s2" /> 簇 2</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-s3" /> 簇 3</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 text-danger">×</span> 噪声</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-3 w-3 rounded-full border-2 border-brand" /> 选中点圆内</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>邻域半径 eps</span><span class="num">{{ eps.toFixed(3) }}</span>
        </span>
        <input v-model.number="eps" type="range" min="0.035" max="0.12" step="0.005" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>最小邻居数 MinPts</span><span class="num">{{ minPts }}</span>
        </span>
        <input v-model.number="minPts" type="range" min="3" max="10" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <div v-if="selected !== null" class="rounded border border-line bg-paper px-2 py-2 text-[11px] leading-relaxed text-ink-muted">
        <p class="font-medium text-ink">点 #{{ selected + 1 }} · {{ selectedState }}</p>
        <p class="mt-1">
          eps 圆内 {{ neighborhood.length }} 个样本（含自身，MinPts={{ minPts }}）；
          {{ selectedState === '核心点' ? '|N| ≥ MinPts' : '|N| < MinPts' }}。
        </p>
        <p class="mt-1">
          圆内编号：{{ neighborhood.slice(0, 10).map((index) => `#${index + 1}`).join('、') }}{{ neighborhood.length > 10 ? '…' : '' }}
        </p>
        <p class="mt-1">
          {{
            reachability?.kind === 'border'
              ? `密度可达来源：核心点 ${reachability.sources.map((source) => `#${source + 1}`).join('、')}`
              : reachability?.kind === 'noise'
                ? '不与任何核心点密度可达'
                : '自身是核心点，邻居由它直接密度可达'
          }}
        </p>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        eps 太小会把簇拆散，太大又会把不同簇连在一起；MinPts 越大，核心点越少、噪声越多。
        全噪声或只剩一个簇时，轮廓系数没有定义，面板会写「不适用」而不是显示 0。
      </p>
    </template>
  </VizFrame>
</template>
