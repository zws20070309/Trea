<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { knnClassify, makeLabeledPoints } from '@/algorithms/knn'
import type { MetricItem } from './types'

const palette = readPalette()
const points = makeLabeledPoints(20261212)
const query = reactive({ x: 0.5, y: 0.5 })
const k = ref(5)
const xScale = ref(1)
const mode = ref<'classify' | 'regression'>('classify')
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '两个类别、52 个样本。KNN 不训练参数：预测时直接找离查询点最近的 k 个样本，按它们的标签投票。把横轴单位放大，距离和邻居都会变。',
)

/** 轴单位放大等价于给 x 方向的差乘权重；用拉伸后的坐标调用真实 kNN */
const scaledPoints = computed(() =>
  points.map((point) => ({ ...point, x: point.x * xScale.value })),
)
const scaledQuery = computed(() => ({ x: query.x * xScale.value, y: query.y }))
const result = computed(() => knnClassify(scaledPoints.value, scaledQuery.value, k.value))
const frame = useSimLoop({ step, draw, interval: 750 })
const { playing, speed, done } = frame

/** 回归口径的目标值：把纵坐标映射成 40–95 分，邻居取平均 */
function targetOf(index: number): number {
  const point = points[index]!
  return 40 + 55 * point.y
}
const regression = computed(() => {
  if (result.value.neighbors.length === 0) return 0
  return (
    result.value.neighbors.reduce((sum, index) => sum + targetOf(index), 0) /
    result.value.neighbors.length
  )
})

const ranked = computed(() =>
  result.value.neighbors.map((index, rank) => ({
    rank: rank + 1,
    index,
    label: points[index]!.label,
    distance: result.value.distances[rank] ?? 0,
    target: targetOf(index),
  })),
)

const metrics = computed<MetricItem[]>(() => [
  { label: 'k', value: String(k.value) },
  { label: '横轴权重', value: `×${xScale.value.toFixed(1)}` },
  {
    label: mode.value === 'classify' ? '预测类别' : '回归预测',
    value:
      stepIndex.value >= 4
        ? mode.value === 'classify'
          ? result.value.prediction === 0
            ? '类别 A'
            : '类别 B'
          : `${regression.value.toFixed(1)} 分`
        : '—',
  },
  {
    label: '票数 A / B',
    value: stepIndex.value >= 3 ? `${result.value.votes[0]} / ${result.value.votes[1]}` : '—',
  },
  {
    label: '第 k 近邻距离',
    value: stepIndex.value >= 2
      ? (result.value.distances[result.value.distances.length - 1] ?? 0).toFixed(3)
      : '—',
  },
  {
    label: '邻居目标均值',
    value: stepIndex.value >= 3 ? regression.value.toFixed(1) : '—',
  },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value =
      mode.value === 'classify'
        ? `最终预测：类别 ${result.value.prediction === 0 ? 'A' : 'B'}。k=${k.value}，投票 ${result.value.votes[0]} : ${result.value.votes[1]}。k 太小会被噪声带偏，太大又会把远处的异类拉进来。`
        : `回归口径：把邻居的目标值取平均，预测 ${regression.value.toFixed(1)} 分；分类口径则是投票。两者用的是同一批邻居，汇总方式不同。`
    codeLine.value = 6
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 1
    narration.value = `第 1 步：计算查询点到所有训练样本的距离。当前横轴权重 ×${xScale.value.toFixed(1)}，x 方向的差会被放大，邻居排序可能因此改变。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 3
    narration.value = `第 2 步：按加权距离取最近的 ${k.value} 个邻居。虚线椭圆覆盖到第 ${k.value} 近邻，圆内样本进入汇总。`
  } else if (stepIndex.value === 3) {
    codeLine.value = mode.value === 'classify' ? 4 : 5
    narration.value =
      mode.value === 'classify'
        ? `第 3 步：邻居投票，类别 A 得 ${result.value.votes[0]} 票，类别 B 得 ${result.value.votes[1]} 票。`
        : `第 3 步：回归不投票，而是把 ${k.value} 个邻居的目标值取平均，得到 ${regression.value.toFixed(1)} 分。`
  } else {
    codeLine.value = 6
    narration.value =
      mode.value === 'classify'
        ? `第 4 步：多数票决定预测为类别 ${result.value.prediction === 0 ? 'A' : 'B'}。平票时实现约定取 A。`
        : `第 4 步：输出回归值 ${regression.value.toFixed(1)} 分。第五章的 kNN 做回归时只看这个均值，不会出现「票数」。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '两个类别、52 个样本。KNN 不训练参数：预测时直接找离查询点最近的 k 个样本，按它们的标签投票。把横轴单位放大，距离和邻居都会变。'
  frame.drawNow()
}

watch([k, query, xScale, mode], reset, { deep: true })

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

const pad = { top: 26, right: 22, bottom: 30, left: 38 }
let dragging = false

function moveQuery(event: PointerEvent): void {
  const stage = size()
  if (stage.width === 0) return
  const left = pad.left
  const top = pad.top
  const width = stage.width - pad.left - pad.right
  const height = stage.height - pad.top - pad.bottom
  const x = (event.offsetX - left) / width
  const y = 1 - (event.offsetY - top) / height
  if (x < 0.02 || x > 0.98 || y < 0.02 || y > 0.98) return
  query.x = Math.round(x * 100) / 100
  query.y = Math.round(y * 100) / 100
  frame.drawNow()
}

function onPointerDown(event: PointerEvent): void {
  const target = event.target
  if (target instanceof HTMLCanvasElement) target.setPointerCapture?.(event.pointerId)
  dragging = true
  moveQuery(event)
}

function onPointerMove(event: PointerEvent): void {
  if (!dragging) return
  moveQuery(event)
}

function onPointerUp(): void {
  dragging = false
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const compact = stage.width < 560
  const left = pad.left
  const top = pad.top
  const width = stage.width - pad.left - pad.right
  const height = stage.height - pad.top - pad.bottom
  const px = (x: number): number => left + x * width
  const py = (y: number): number => top + (1 - y) * height

  ctx.strokeStyle = palette.line
  ctx.strokeRect(left, top, width, height)
  const classColors = [palette.series[0]!, palette.series[1]!]

  points.forEach((point, index) => {
    const isNeighbor = stepIndex.value >= 2 && result.value.neighbors.includes(index)
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), isNeighbor ? 4.6 : 3.4, 0, Math.PI * 2)
    ctx.fillStyle = classColors[point.label]!
    ctx.globalAlpha = 0.7
    ctx.fill()
    ctx.globalAlpha = 1
    if (isNeighbor) {
      ctx.strokeStyle = palette.ink
      ctx.lineWidth = 1.2
      ctx.stroke()
    }
  })

  if (stepIndex.value >= 2) {
    // 加权距离的等距线是椭圆：x 半轴 = d / 权重，y 半轴 = d
    const distance = result.value.distances[result.value.distances.length - 1] ?? 0
    ctx.beginPath()
    ctx.ellipse(
      px(query.x),
      py(query.y),
      (distance / xScale.value) * width,
      distance * height,
      0,
      0,
      Math.PI * 2,
    )
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = palette.category.clustering
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.setLineDash([])

    result.value.neighbors.forEach((index, rank) => {
      const point = points[index]!
      ctx.beginPath()
      ctx.moveTo(px(query.x), py(query.y))
      ctx.lineTo(px(point.x), py(point.y))
      ctx.strokeStyle = palette.lineStrong
      ctx.lineWidth = 1
      ctx.stroke()
      const distance = result.value.distances[rank] ?? 0
      const midX = (px(query.x) + px(point.x)) / 2
      const midY = (py(query.y) + py(point.y)) / 2
      ctx.fillStyle = palette.muted
      ctx.font = '9px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(distance.toFixed(3), midX, midY - 3)
      ctx.textAlign = 'left'
      if (mode.value === 'regression') {
        ctx.fillStyle = palette.brand
        ctx.font = '9px system-ui, sans-serif'
        ctx.fillText(`${targetOf(index).toFixed(0)}分`, px(point.x) + 5, py(point.y) - 6)
      }
    })
  }

  const qx = px(query.x)
  const qy = py(query.y)
  ctx.beginPath()
  const outer = 9
  for (let arm = 0; arm < 10; arm++) {
    const radius = arm % 2 === 0 ? outer : outer / 2.4
    const angle = (Math.PI / 5) * arm - Math.PI / 2
    const x = qx + Math.cos(angle) * radius
    const y = qy + Math.sin(angle) * radius
    if (arm === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fillStyle = palette.ink
  ctx.fill()
  ctx.strokeStyle = palette.paper
  ctx.lineWidth = 1.4
  ctx.stroke()

  if (!compact && stepIndex.value >= 3) {
    const barsX = left + width + 18
    const barsY = top + 10
    const barsWidth = Math.max(50, stage.width - barsX - 10)
    const trackX = barsX + 16
    const trackWidth = Math.max(16, Math.min(90, barsWidth - 30))
    ctx.fillStyle = palette.muted
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(mode.value === 'classify' ? '邻居投票' : '回归均值', barsX, barsY)
    if (mode.value === 'classify') {
      const maxVotes = Math.max(1, ...result.value.votes)
      result.value.votes.forEach((votes, index) => {
        const y = barsY + 18 + index * 32
        ctx.fillStyle = palette.subtle
        ctx.font = '10px system-ui, sans-serif'
        ctx.fillText(index === 0 ? 'A' : 'B', barsX, y + 10)
        ctx.fillStyle = palette.paper3
        ctx.fillRect(trackX, y, trackWidth, 10)
        ctx.fillStyle = classColors[index]!
        ctx.fillRect(trackX, y, (trackWidth * votes) / maxVotes, 10)
        ctx.fillStyle = palette.ink
        ctx.fillText(String(votes), trackX + trackWidth + 4, y + 10)
      })
    } else {
      const value = regression.value
      ctx.fillStyle = palette.paper3
      ctx.fillRect(trackX, barsY + 16, trackWidth, 10)
      ctx.fillStyle = palette.brand
      ctx.fillRect(trackX, barsY + 16, (trackWidth * (value - 40)) / 55, 10)
      ctx.fillStyle = palette.ink
      ctx.font = '11px system-ui, sans-serif'
      ctx.fillText(`${value.toFixed(1)} 分`, trackX + trackWidth + 4, barsY + 25)
    }
  }

  if (stepIndex.value >= 4) {
    ctx.fillStyle = palette.category.clustering
    ctx.font = '600 12px system-ui, sans-serif'
    const text =
      mode.value === 'classify'
        ? `预测：类别 ${result.value.prediction === 0 ? 'A' : 'B'}`
        : `预测：${regression.value.toFixed(1)} 分`
    ctx.fillText(text, left, top + height + 20)
  }

  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(`横轴权重 ×${xScale.value.toFixed(1)} · 拖动可移动查询点`, 12, 15)
}
</script>

<template>
  <VizFrame
    title="K 近邻 · 最近的 k 个邻居投票"
    subtitle="星星是查询点（可拖动），虚线椭圆覆盖到第 k 近邻；参数面板逐个列出距离与票数/回归均值"
    stage-label="K 近邻分类动画"
    :narration="narration"
    :pseudocode="[
      '标准化训练集与查询点（本例同量纲）',
      '$D \\leftarrow$ 查询点到所有训练点的加权距离',
      '按 $D$ 升序排序',
      '$N \\leftarrow$ 距离最小的 $k$ 个样本',
      '分类：返回 $N$ 中最多的类别（投票）',
      '回归：返回 $N$ 目标值的平均',
      '输出预测标签或数值',
      '改变 $k$、查询点或轴单位后重新计算',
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
        aria-label="K 近邻动画：两类样本按颜色分布，查询点用星星表示并可拖动；虚线椭圆展示加权后的第 k 近邻范围，连线上标注距离。"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full bg-s1" /> 类别 A</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full bg-s2" /> 类别 B</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 bg-ink" /> 查询点</span>
      <span>虚线椭圆按加权距离绘制</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>邻居数 k</span><span class="num">{{ k }}</span>
        </span>
        <input v-model.number="k" type="range" min="1" max="15" step="2" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>横轴单位权重</span><span class="num">×{{ xScale.toFixed(1) }}</span>
        </span>
        <input v-model.number="xScale" type="range" min="0.5" max="2.5" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="font-medium text-ink">汇总口径</span>
        <select v-model="mode" class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs">
          <option value="classify">分类：邻居投票</option>
          <option value="regression">回归：邻居目标均值</option>
        </select>
      </label>
      <div class="rounded border border-line bg-paper px-2 py-2">
        <p class="text-[11px] font-medium text-ink">最近 {{ k }} 个邻居（按加权距离）</p>
        <ol class="mt-1 space-y-0.5 text-[11px] text-ink-muted">
          <li v-for="item in ranked" :key="item.index" class="flex justify-between gap-2">
            <span class="min-w-0 truncate">{{ item.rank }}. #{{ item.index + 1 }} · {{ item.label === 0 ? 'A' : 'B' }}</span>
            <span class="num shrink-0">{{ item.distance.toFixed(3) }}</span>
          </li>
        </ol>
        <p class="mt-1 text-[11px] text-ink-subtle">
          票数 A/B = {{ result.votes[0] }} / {{ result.votes[1] }}；回归均值 = {{ regression.toFixed(1) }} 分。
        </p>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        横轴权重 ×1 时就是普通欧氏距离；调到 ×2，同样的横向差距会被算得更远，邻居可能整批换掉。
        分类投票和第五章的 kNN 回归用的是同一批邻居，但前者数票、后者取目标值平均，输出含义完全不同。
      </p>
    </template>
  </VizFrame>
</template>
