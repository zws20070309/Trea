<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import {
  hierarchicalMerge,
  labelsAfterMerges,
  mergeLinkage,
  type Linkage,
} from '@/algorithms/hierarchical'
import { makeBlobs } from '@/algorithms/kmeans'
import type { MetricItem } from './types'

const palette = readPalette()
const points = makeBlobs(
  [
    { x: 0.22, y: 0.3 },
    { x: 0.72, y: 0.28 },
    { x: 0.48, y: 0.74 },
  ],
  4,
  0.085,
  20261211,
)
const linkage = ref<Linkage>('single')
const cut = ref(0)
const selectedMerge = ref<number | null>(null)
const codeLine = ref(0)
const narration = ref(
  '12 个样本，每个先自成一簇。合并过程按高度画成树状图；拖树状图里的水平切线，左侧点云与簇数会即时跟着变。',
)

const result = computed(() => hierarchicalMerge(points, linkage.value))
const maxHeight = computed(() =>
  Math.max(...result.value.merges.map((merge) => merge.height), 1e-9),
)
const revealedCount = computed(
  () => result.value.merges.filter((merge) => merge.height <= cut.value + 1e-9).length,
)
const labels = computed(() =>
  labelsAfterMerges(points.length, result.value.merges, revealedCount.value),
)
const clusterCount = computed(() => points.length - revealedCount.value)

const frame = useSimLoop({ step, draw, interval: 800 })
const { playing, speed, done } = frame

const selectedInfo = computed(() => {
  const index = selectedMerge.value
  if (index === null) return null
  const merge = result.value.merges[index]
  if (!merge) return null
  return {
    index,
    height: merge.height,
    members: merge.members,
    linkage: mergeLinkage(points, result.value.merges, index),
  }
})

const metrics = computed<MetricItem[]>(() => {
  const info = selectedInfo.value
  return [
    { label: '当前簇数', value: String(clusterCount.value) },
    { label: '切线高度', value: cut.value.toFixed(4) },
    { label: '已合并', value: `${revealedCount.value} / ${points.length - 1}` },
    {
      label: '选中合并高度',
      value: info ? info.height.toFixed(4) : '点击树状图节点',
    },
    {
      label: '选中平均连接',
      value: info?.linkage ? info.linkage.average.toFixed(4) : '—',
    },
    {
      label: '选中成员数',
      value: info ? String(info.members.length) : '—',
    },
    { label: '链接准则', value: linkage.value },
  ]
})

function cutCountAt(height: number): number {
  return result.value.merges.filter((merge) => merge.height <= height + 1e-9).length
}

function applyCut(height: number, fromDrag = false): void {
  const clamped = Math.max(0, Math.min(maxHeight.value, height))
  cut.value = clamped
  const count = cutCountAt(clamped)
  codeLine.value = fromDrag ? 7 : 2
  const ties = result.value.merges.filter((merge) => Math.abs(merge.height - clamped) < 1e-9).length
  narration.value =
    count === 0
      ? `切线在最低合并之下：${points.length} 个样本各自成簇。把切线往上拖，最相似的两簇先合并。`
      : `切线高度 ${clamped.toFixed(4)}：切线下方的 ${count} 次合并生效，得到 ${points.length - count} 个簇。${
          ties > 1 ? `此处有 ${ties} 次同高合并，会同时被切到，簇数一次减少 ${ties} 个。` : ''
        }`
}

function step(): boolean {
  if (revealedCount.value >= result.value.merges.length) {
    narration.value = `合并完成：12 个样本合成 1 个簇。把切线向下拖，就能回到更细的划分；簇数、切线与点云颜色始终一致。`
    codeLine.value = 8
    return false
  }
  // 只把切线推到下一个不同的合并高度，同高合并会一起生效
  let next = Infinity
  for (const merge of result.value.merges) {
    if (merge.height > cut.value + 1e-9 && merge.height < next) next = merge.height
  }
  cut.value = next
  const count = cutCountAt(next)
  const latest = result.value.merges[count - 1]
  selectedMerge.value = latest ? count - 1 : null
  codeLine.value = 3
  narration.value = `切线升到 ${next.toFixed(4)}：把距离最近的两个簇合并，当前还剩 ${points.length - count} 个簇。${
    count > 1 && Math.abs(result.value.merges[count - 2]!.height - next) < 1e-9 ? '有同高合并，一次跨过。' : ''
  }`
  return count < result.value.merges.length
}

function reset(): void {
  frame.pause()
  cut.value = 0
  selectedMerge.value = null
  codeLine.value = 0
  done.value = false
  narration.value =
    '12 个样本，每个先自成一簇。合并过程按高度画成树状图；拖树状图里的水平切线，左侧点云与簇数会即时跟着变。'
  frame.drawNow()
}

watch(linkage, reset)

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

interface DendroGeo {
  left: number
  top: number
  width: number
  bottom: number
  merges: { index: number; x1: number; x2: number; y: number }[]
}

let dendro: DendroGeo = { left: 0, top: 0, width: 0, bottom: 0, merges: [] }
let dragging = false

function heightFromY(y: number): number {
  const usable = Math.max(1, dendro.bottom - dendro.top - 12)
  return ((dendro.bottom - y) / usable) * maxHeight.value
}

function onPointerDown(event: PointerEvent): void {
  if (dendro.width <= 0) return
  const x = event.offsetX
  const y = event.offsetY
  if (x < dendro.left - 6 || x > dendro.left + dendro.width + 6) return
  if (y < dendro.top - 6 || y > dendro.bottom + 6) return
  dragging = true
  frame.pause()
  canvasesCapture(event)
  const nearest = dendro.merges.reduce<{ index: number; distance: number } | null>(
    (best, item) => {
      if (x < item.x1 - 6 || x > item.x2 + 6) return best
      const distance = Math.abs(item.y - y)
      if (!best || distance < best.distance) return { index: item.index, distance }
      return best
    },
    null,
  )
  if (nearest && nearest.distance < 10) {
    selectedMerge.value = nearest.index
    const merge = result.value.merges[nearest.index]!
    const expanded = mergeLinkage(points, result.value.merges, nearest.index)
    const linkageNote = expanded
      ? `展开两个子簇共 ${expanded.pairs} 对样本：最短 ${expanded.single.toFixed(4)}、平均 ${expanded.average.toFixed(4)}、最长 ${expanded.complete.toFixed(4)}；当前 ${linkage.value} 链接记录的合并高度正是其中对应的那一个。`
      : ''
    narration.value = `第 ${nearest.index + 1} 次合并：合并两个簇，链接距离 ${merge.height.toFixed(4)}，合并后共 ${merge.members.length} 个成员：${merge.members
      .slice(0, 8)
      .map((member) => `#${member + 1}`)
      .join('、')}${merge.members.length > 8 ? '…' : ''}。${linkageNote}`
  }
  applyCut(heightFromY(y), true)
  frame.drawNow()
}

function onPointerMove(event: PointerEvent): void {
  if (!dragging) return
  applyCut(heightFromY(event.offsetY), true)
  frame.drawNow()
}

function onPointerUp(): void {
  dragging = false
}

function canvasesCapture(event: PointerEvent): void {
  const target = event.target
  if (target instanceof HTMLCanvasElement) target.setPointerCapture?.(event.pointerId)
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const compact = stage.width < 560
  const scatterLeft = 24
  const scatterTop = compact ? 28 : 30
  const scatterWidth = compact ? stage.width - 48 : stage.width * 0.38
  const scatterHeight = compact ? Math.round((stage.height - 100) / 2) : stage.height - 64
  const px = (x: number): number => scatterLeft + x * scatterWidth
  const py = (y: number): number => scatterTop + (1 - y) * scatterHeight

  ctx.strokeStyle = palette.line
  ctx.strokeRect(scatterLeft, scatterTop, scatterWidth, scatterHeight)
  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(`样本空间 · ${clusterCount.value} 簇`, scatterLeft, compact ? 16 : 20)

  points.forEach((point, index) => {
    const label = labels.value[index]!
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 4, 0, Math.PI * 2)
    ctx.fillStyle = palette.series[label % palette.series.length]!
    ctx.globalAlpha = 0.85
    ctx.fill()
    ctx.globalAlpha = 1
  })

  const dendroLeft = compact ? scatterLeft : scatterLeft + scatterWidth + 44
  const dendroWidth = compact ? stage.width - 48 : stage.width - dendroLeft - 24
  const dendroBottom = compact ? stage.height - 28 : stage.height - 40
  const dendroTop = compact ? scatterTop + scatterHeight + 38 : 34
  const nodeX = new Map<number, number>()
  const nodeY = new Map<number, number>()
  points.forEach((_, index) => {
    nodeX.set(index, dendroLeft + ((index + 0.5) / points.length) * dendroWidth)
    nodeY.set(index, dendroBottom)
  })

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('树状图（凝聚过程）· 拖水平切线', dendroLeft, compact ? dendroTop - 10 : 20)
  ctx.strokeStyle = palette.line
  ctx.strokeRect(dendroLeft, dendroTop, dendroWidth, dendroBottom - dendroTop)

  const geometry: DendroGeo['merges'] = []
  result.value.merges.forEach((merge, index) => {
    const leftX = nodeX.get(merge.left) ?? dendroLeft
    const rightX = nodeX.get(merge.right) ?? dendroLeft
    const leftY = nodeY.get(merge.left) ?? dendroBottom
    const rightY = nodeY.get(merge.right) ?? dendroBottom
    const y = dendroBottom - (merge.height / maxHeight.value) * (dendroBottom - dendroTop - 12)
    const active = merge.height <= cut.value + 1e-9
    const isSelected = index === selectedMerge.value
    ctx.strokeStyle = isSelected
      ? palette.brand
      : active
        ? palette.category.clustering
        : palette.lineStrong
    ctx.lineWidth = isSelected ? 2.8 : active ? 1.8 : 1
    ctx.globalAlpha = active || isSelected ? 1 : 0.35
    ctx.beginPath()
    ctx.moveTo(leftX, leftY)
    ctx.lineTo(leftX, y)
    ctx.lineTo(rightX, y)
    ctx.lineTo(rightX, rightY)
    ctx.stroke()
    ctx.globalAlpha = 1
    geometry.push({ index, x1: Math.min(leftX, rightX), x2: Math.max(leftX, rightX), y })
    nodeX.set(points.length + index, (leftX + rightX) / 2)
    nodeY.set(points.length + index, y)
  })
  dendro = { left: dendroLeft, top: dendroTop, width: dendroWidth, bottom: dendroBottom, merges: geometry }

  const cutY = dendroBottom - (cut.value / maxHeight.value) * (dendroBottom - dendroTop - 12)
  ctx.beginPath()
  ctx.moveTo(dendroLeft - 4, cutY)
  ctx.lineTo(dendroLeft + dendroWidth + 4, cutY)
  ctx.strokeStyle = palette.danger
  ctx.lineWidth = 1.8
  ctx.setLineDash([6, 4])
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.danger
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(`切线 ${cut.value.toFixed(4)} · ${clusterCount.value} 簇`, dendroLeft + 4, cutY - 5)

  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(`最大合并高度 ${maxHeight.value.toFixed(4)}`, dendroLeft + 4, dendroBottom + 15)
}
</script>

<template>
  <VizFrame
    title="层次聚类 · 合并成一棵树"
    subtitle="拖树状图上的水平切线：切线越高，簇越少；点合并横线可展开该次合并的最短/平均/最长连接距离"
    stage-label="层次聚类树状图动画"
    :narration="narration"
    :pseudocode="[
      '每个点自成一簇',
      'while 簇数 $> 1$:',
      '  找到距离最近的两个簇 $A, B$',
      '  合并 $A, B$，记录合并高度',
      '  按 single/average/complete 更新簇间距离',
      '得到完整树状图（$n-1$ 次合并）',
      '在高度 $h$ 处画水平切线',
      '切线下方的合并生效，得到簇划分',
      '返回簇标签与每次合并的距离、成员',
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
        class="h-[330px] w-full cursor-row-resize touch-none sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="层次聚类动画：样本点按当前切线对应的簇着色，树状图随合并生长；拖动水平切线会即时改变簇数与颜色。"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      />
    </template>

    <template #legend>
      <span>颜色表示切线以下的簇</span>
      <span>红色虚线是切线；点在合并横线上可查看该次合并的成员与距离</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="text-ink-muted">链接准则</span>
        <select v-model="linkage" class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs">
          <option value="single">Single（最近点）</option>
          <option value="average">Average（平均距离）</option>
          <option value="complete">Complete（最远点）</option>
        </select>
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>切线高度</span><span class="num">{{ cut.toFixed(4) }}</span>
        </span>
        <input
          :value="cut"
          type="range"
          min="0"
          :max="maxHeight"
          step="0.0005"
          class="mt-1 w-full accent-brand"
          @input="applyCut(Number(($event.target as HTMLInputElement).value), true)"
        />
      </label>
      <div v-if="selectedInfo" class="rounded border border-line bg-paper px-2 py-2 text-[11px] leading-relaxed text-ink-muted">
        <p class="font-medium text-ink">第 {{ selectedInfo.index + 1 }} 次合并 · 距离 {{ selectedInfo.height.toFixed(4) }}</p>
        <p v-if="selectedInfo.linkage" class="mt-1">
          子簇展开 {{ selectedInfo.linkage.pairs }} 对：最短 {{ selectedInfo.linkage.single.toFixed(4) }} ·
          平均 {{ selectedInfo.linkage.average.toFixed(4) }} ·
          最长 {{ selectedInfo.linkage.complete.toFixed(4) }}。
        </p>
        <p class="mt-1">合并后成员数 {{ selectedInfo.members.length }}：{{ selectedInfo.members.slice(0, 8).map((member) => `#${member + 1}`).join('、') }}{{ selectedInfo.members.length > 8 ? '…' : '' }}</p>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        链接准则决定「两个簇有多远」。Single 容易拉出长链，Complete 更紧凑，Average 介于两者之间。
        切线正好落在同高合并处时，这些合并会一起生效，簇数一次减少多个。
      </p>
    </template>
  </VizFrame>
</template>
