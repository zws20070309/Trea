<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import {
  hierarchicalMerge,
  labelsAfterMerges,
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
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '12 个样本，每个先自成一簇。每一步合并距离最近的两个簇，直到只剩一个；合并过程画成右侧的树状图。',
)

const result = computed(() => hierarchicalMerge(points, linkage.value))
const labels = computed(() => labelsAfterMerges(points.length, result.value.merges, stepIndex.value))

const frame = useSimLoop({ step, draw, interval: 800 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '当前簇数', value: String(points.length - stepIndex.value) },
  {
    label: '最近合并高度',
    value: stepIndex.value > 0 ? result.value.merges[stepIndex.value - 1]!.height.toFixed(4) : '—',
  },
  { label: '链接准则', value: linkage.value },
  { label: '样本数', value: String(points.length) },
])

function step(): boolean {
  if (stepIndex.value >= result.value.merges.length) {
    narration.value = `合并完成。在树状图任意高度切一刀，就得到对应数量的簇；切得越高，簇越少、越概括。`
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  // 最后一次合并后树状图完整，直接切分；其余每次高亮“合并两个簇”
  codeLine.value = stepIndex.value >= result.value.merges.length ? 6 : 3
  const merge = result.value.merges[stepIndex.value - 1]!
  narration.value = `第 ${stepIndex.value} 次合并：把两个簇合并，距离 ${merge.height.toFixed(4)}。现在还剩 ${points.length - stepIndex.value} 个簇。`
  return stepIndex.value < result.value.merges.length
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '12 个样本，每个先自成一簇。每一步合并距离最近的两个簇，直到只剩一个；合并过程画成右侧的树状图。'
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
  const scatterWidth = compact ? stage.width - 48 : stage.width * 0.4
  const scatterHeight = compact ? Math.round((stage.height - 92) / 2) : stage.height - 60
  const px = (x: number): number => scatterLeft + x * scatterWidth
  const py = (y: number): number => scatterTop + (1 - y) * scatterHeight

  ctx.strokeStyle = palette.line
  ctx.strokeRect(scatterLeft, scatterTop, scatterWidth, scatterHeight)
  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('样本空间', scatterLeft, compact ? 16 : 20)

  const current = stepIndex.value > 0 ? result.value.merges[stepIndex.value - 1] : null
  points.forEach((point, index) => {
    const label = labels.value[index]!
    const isCurrent = current?.members.includes(index) ?? false
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), isCurrent ? 5 : 3.6, 0, Math.PI * 2)
    ctx.fillStyle = palette.series[(label + 1) % palette.series.length]!
    ctx.globalAlpha = 0.8
    ctx.fill()
    ctx.globalAlpha = 1
    if (isCurrent) {
      ctx.strokeStyle = palette.ink
      ctx.lineWidth = 1.4
      ctx.stroke()
    }
  })

  const dendroLeft = compact ? scatterLeft : scatterLeft + scatterWidth + 50
  const dendroWidth = compact ? stage.width - 48 : stage.width - dendroLeft - 24
  const dendroBottom = compact ? stage.height - 22 : stage.height - 34
  const dendroTop = compact ? scatterTop + scatterHeight + 36 : 30
  const maxHeight = Math.max(...result.value.merges.map((merge) => merge.height), 1e-9)
  const nodeX = new Map<number, number>()
  const nodeY = new Map<number, number>()
  points.forEach((_, index) => {
    nodeX.set(index, dendroLeft + ((index + 0.5) / points.length) * dendroWidth)
    nodeY.set(index, dendroBottom)
  })

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('树状图（凝聚过程）', dendroLeft, compact ? dendroTop - 8 : 20)
  ctx.strokeStyle = palette.line
  ctx.strokeRect(dendroLeft, dendroTop, dendroWidth, dendroBottom - dendroTop)

  for (let index = 0; index < Math.min(stepIndex.value, result.value.merges.length); index++) {
    const merge = result.value.merges[index]!
    const leftX = nodeX.get(merge.left) ?? dendroLeft
    const rightX = nodeX.get(merge.right) ?? dendroLeft
    const leftY = nodeY.get(merge.left) ?? dendroBottom
    const rightY = nodeY.get(merge.right) ?? dendroBottom
    const y = dendroBottom - (merge.height / maxHeight) * (dendroBottom - dendroTop - 12)
    const isLatest = index === stepIndex.value - 1
    ctx.strokeStyle = isLatest ? palette.category.clustering : palette.lineStrong
    ctx.lineWidth = isLatest ? 2 : 1.2
    ctx.beginPath()
    ctx.moveTo(leftX, leftY)
    ctx.lineTo(leftX, y)
    ctx.lineTo(rightX, y)
    ctx.lineTo(rightX, rightY)
    ctx.stroke()
    nodeX.set(points.length + index, (leftX + rightX) / 2)
    nodeY.set(points.length + index, y)
  }

  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(`最大合并高度 ${maxHeight.toFixed(4)}`, dendroLeft + 4, dendroBottom + 16)
}
</script>

<template>
  <VizFrame
    title="层次聚类 · 合并成一棵树"
    subtitle="颜色表示当前簇；树状图每合并一次就长高一节"
    stage-label="层次聚类树状图动画"
    :narration="narration"
    :pseudocode="[
      '每个点自成一簇',
      'while 簇数 $> 1$:',
      '  找到距离最近的两个簇 $A, B$',
      '  合并 $A, B$',
      '  按 single/average/complete 更新距离',
      '  记录合并高度',
      '在目标高度切分树状图',
      '返回簇标签',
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
        aria-label="层次聚类动画：样本点按当前簇着色，树状图随合并逐节生长。"
      />
    </template>

    <template #legend>
      <span>颜色表示当前簇</span>
      <span>树状图从叶子向上合并</span>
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
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        链接准则决定「两个簇有多远」。Single 容易拉出长链，Complete 更紧凑，Average 介于两者之间。
      </p>
    </template>
  </VizFrame>
</template>
