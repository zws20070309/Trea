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
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '两个类别、52 个样本。KNN 不训练参数：预测时直接找离查询点最近的 k 个样本，按它们的标签投票。',
)

const result = computed(() => knnClassify(points, query, k.value))
const frame = useSimLoop({ step, draw, interval: 750 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: 'k', value: String(k.value) },
  {
    label: '预测类别',
    value: stepIndex.value >= 4 ? (result.value.prediction === 0 ? '类别 A' : '类别 B') : '—',
  },
  {
    label: '票数 A / B',
    value: stepIndex.value >= 3 ? `${result.value.votes[0]} / ${result.value.votes[1]}` : '—',
  },
  {
    label: '第 k 近邻距离',
    value: stepIndex.value >= 2 ? result.value.distances[result.value.distances.length - 1]!.toFixed(3) : '—',
  },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = `最终预测：类别 ${result.value.prediction === 0 ? 'A' : 'B'}。k=${k.value}，投票 ${result.value.votes[0]} : ${result.value.votes[1]}。k 太小会被噪声带偏，太大又会把远处的异类拉进来。`
    codeLine.value = 3
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 1
    narration.value = '第 1 步：计算查询点到所有训练样本的距离；距离要先统一量纲，否则数值大的特征会主导结果。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = `第 2 步：取最近的 ${k.value} 个邻居。虚线圆覆盖到第 ${k.value} 近邻，圆内的样本进入投票。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 3
    narration.value = `第 3 步：邻居投票，类别 A 得 ${result.value.votes[0]} 票，类别 B 得 ${result.value.votes[1]} 票。`
  } else {
    codeLine.value = 3
    narration.value = `第 4 步：多数票决定预测为类别 ${result.value.prediction === 0 ? 'A' : 'B'}。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '两个类别、52 个样本。KNN 不训练参数：预测时直接找离查询点最近的 k 个样本，按它们的标签投票。'
  frame.drawNow()
}

watch([k, query], reset, { deep: true })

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
  const left = 40
  const top = 26
  const barsReserve = compact ? Math.round(stage.width * 0.4) : 280
  const width = Math.min(stage.width - left - barsReserve, 620)
  const height = Math.min(stage.height - 80, 400)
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
    // 数据空间的等距圆在非等比画布上必须画成椭圆，才能真的经过第 k 近邻
    const radius = result.value.distances[result.value.distances.length - 1]!
    ctx.beginPath()
    ctx.ellipse(px(query.x), py(query.y), radius * width, radius * height, 0, 0, Math.PI * 2)
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = palette.category.clustering
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.setLineDash([])

    result.value.neighbors.forEach((index) => {
      const point = points[index]!
      ctx.beginPath()
      ctx.moveTo(px(query.x), py(query.y))
      ctx.lineTo(px(point.x), py(point.y))
      ctx.strokeStyle = palette.lineStrong
      ctx.lineWidth = 1
      ctx.stroke()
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

  if (stepIndex.value >= 3) {
    const barsX = left + width + (compact ? 20 : 30)
    const barsY = top + 10
    const barsWidth = Math.max(60, stage.width - barsX - 12)
    const trackX = barsX + 18
    const trackWidth = Math.max(20, Math.min(110, barsWidth - 34))
    ctx.fillStyle = palette.muted
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText('邻居投票', barsX, barsY)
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
  }

  if (stepIndex.value >= 4) {
    ctx.fillStyle = palette.category.clustering
    ctx.font = '600 12px system-ui, sans-serif'
    ctx.fillText(
      `预测：类别 ${result.value.prediction === 0 ? 'A' : 'B'}`,
      left + width + (compact ? 20 : 30),
      top + 120,
    )
  }
}
</script>

<template>
  <VizFrame
    title="K 近邻 · 最近的 k 个邻居投票"
    subtitle="星星是查询点，虚线圆覆盖到第 k 近邻；右侧是票数"
    stage-label="K 近邻分类动画"
    :narration="narration"
    :pseudocode="[
      '标准化训练集与查询点',
      '$D \\leftarrow$ 查询点到所有训练点的距离',
      '$N \\leftarrow$ 距离最小的 $k$ 个样本',
      '分类：返回 $N$ 中最多类别',
      '回归：返回 $N$ 的均值',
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
        aria-label="K 近邻动画：两类样本按颜色分布，查询点用星星表示，虚线圆展示第 k 近邻范围，右侧是投票条形图。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full bg-s1" /> 类别 A</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full bg-s2" /> 类别 B</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 rounded-full bg-ink" /> 查询点</span>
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
          <span>查询点 x</span><span class="num">{{ query.x.toFixed(2) }}</span>
        </span>
        <input v-model.number="query.x" type="range" min="0.05" max="0.95" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>查询点 y</span><span class="num">{{ query.y.toFixed(2) }}</span>
        </span>
        <input v-model.number="query.y" type="range" min="0.05" max="0.95" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
    </template>
  </VizFrame>
</template>
