<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { plotArea, useCanvasStage, type StageSize } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { makePcaPoints, pca2d } from '@/algorithms/pca'
import type { MetricItem } from './types'

const palette = readPalette()
const correlation = ref(0.85)
const angleDeg = ref(35)
/** raw：原尺度（两列各自单位）；standardized：先 z-score，等价于对相关矩阵做 PCA */
const scaleMode = ref<'raw' | 'standardized'>('raw')
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '一团相关的二维点。PCA 以均值为中心，找投影方差最大的方向。拖动橙色投影线：点会垂直投到轴上，面板同时显示投影方差与重构误差；PC1 是方差最大的那条。',
)

const points = computed(() => {
  const raw = makePcaPoints(correlation.value)
  if (scaleMode.value === 'raw') return raw
  const count = Math.max(1, raw.length)
  const meanX = raw.reduce((sum, point) => sum + point.x, 0) / count
  const meanY = raw.reduce((sum, point) => sum + point.y, 0) / count
  const sdX = Math.sqrt(raw.reduce((sum, point) => sum + (point.x - meanX) ** 2, 0) / count) || 1
  const sdY = Math.sqrt(raw.reduce((sum, point) => sum + (point.y - meanY) ** 2, 0) / count) || 1
  return raw.map((point) => ({ x: (point.x - meanX) / sdX, y: (point.y - meanY) / sdY }))
})
const result = computed(() => pca2d(points.value))
const totalVariance = computed(() => result.value.eigenvalues[0] + result.value.eigenvalues[1])
/** 画布坐标域：原尺度是 0…1；标准化后以 0 为中心、按实际跨度对称 */
const bounds = computed(() => {
  if (scaleMode.value === 'raw') return { minX: 0, maxX: 1, minY: 0, maxY: 1 }
  let extent = 0.5
  points.value.forEach((point) => {
    extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y))
  })
  extent *= 1.15
  return { minX: -extent, maxX: extent, minY: -extent, maxY: extent }
})

const user = computed(() => {
  const radians = (angleDeg.value * Math.PI) / 180
  const axis = { x: Math.cos(radians), y: Math.sin(radians) }
  const mean = result.value.mean
  let projectedVariance = 0
  let reconstruction = 0
  const projections: { x: number; y: number; t: number }[] = []
  for (const point of points.value) {
    const dx = point.x - mean.x
    const dy = point.y - mean.y
    const t = dx * axis.x + dy * axis.y
    projectedVariance += t * t
    reconstruction += dx * dx + dy * dy - t * t
    projections.push({ x: mean.x + t * axis.x, y: mean.y + t * axis.y, t })
  }
  const count = Math.max(1, points.value.length)
  const explained = totalVariance.value > 1e-12 ? projectedVariance / count / totalVariance.value : 0
  const cos = Math.abs(axis.x * result.value.axis1.x + axis.y * result.value.axis1.y)
  return {
    axis,
    projections,
    variance: projectedVariance / count,
    error: Math.max(0, reconstruction / count),
    explained,
    angleToPc1: (Math.acos(Math.min(1, cos)) * 180) / Math.PI,
  }
})

const frame = useSimLoop({ step, draw, interval: 850 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '口径', value: scaleMode.value === 'raw' ? '原尺度' : '标准化（相关阵）' },
  { label: 'PC1 解释率', value: `${(result.value.explained * 100).toFixed(1)}%` },
  { label: '你的轴解释率', value: `${(user.value.explained * 100).toFixed(1)}%` },
  { label: '与 PC1 夹角', value: `${user.value.angleToPc1.toFixed(1)}°` },
  { label: '投影方差', value: user.value.variance.toFixed(4) },
  { label: '重构误差 MSE', value: user.value.error.toFixed(4) },
  {
    label: 'λ₁ / λ₂',
    value: `${result.value.eigenvalues[0].toFixed(3)} / ${result.value.eigenvalues[1].toFixed(3)}`,
  },
  { label: '相关系数', value: correlation.value.toFixed(2) },
])

function step(): boolean {
  if (stepIndex.value >= 3) {
    narration.value = `PC1 解释了 ${(result.value.explained * 100).toFixed(1)}% 的方差。你的方向 ${angleDeg.value}° 解释 ${(user.value.explained * 100).toFixed(1)}%，重构误差 ${user.value.error.toFixed(4)}；旋转到 ${(
      user.value.angleToPc1
    ).toFixed(1)}° 夹角时方差达到最大。θ 与 θ+180° 是同一条轴，正负方向不改变方差和误差。当前是${scaleMode.value === 'raw' ? '原尺度口径：两列方差不同时会由大方差列主导' : '标准化口径：先 z-score，等价于对相关矩阵做 PCA'}。`
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：求两个特征的均值并标出数据中心；PCA 只关心围绕均值的变化，不关心数据的绝对位置。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = `第 2 步：对协方差矩阵做特征分解，得到两个互相垂直的主成分。λ₁=${result.value.eigenvalues[0].toFixed(4)}，λ₂=${result.value.eigenvalues[1].toFixed(4)}。`
  } else {
    codeLine.value = 5
    narration.value = `第 3 步：把每个点垂直投影到橙色方向。当前投影方差 ${user.value.variance.toFixed(4)}（PC1 为 ${(result.value.eigenvalues[0] / Math.max(1, points.value.length)).toFixed(4)}），重构误差 ${user.value.error.toFixed(4)}。`
  }
  return stepIndex.value < 3
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '一团相关的二维点。PCA 以均值为中心，找投影方差最大的方向。拖动橙色投影线：点会垂直投到轴上，面板同时显示投影方差与重构误差；PC1 是方差最大的那条。'
  frame.drawNow()
}

watch([correlation, scaleMode], reset)

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

const pad = { top: 28, right: 24, bottom: 28, left: 24 }
let dragging = false

/** 正方形绘图区，保证标准化后角度与垂直关系不被画布长宽比拉伸 */
function boxOf(stage: StageSize): {
  left: number
  top: number
  side: number
} {
  const area = plotArea(stage, pad)
  const side = Math.max(1, Math.min(area.width, area.height))
  return {
    left: pad.left + (area.width - side) / 2,
    top: pad.top + (area.height - side) / 2,
    side,
  }
}

function dataPoint(event: PointerEvent): { x: number; y: number } | null {
  const stage = size()
  if (stage.width === 0) return null
  const box = boxOf(stage)
  const b = bounds.value
  const x = b.minX + ((event.offsetX - box.left) / box.side) * (b.maxX - b.minX)
  const y = b.maxY - ((event.offsetY - box.top) / box.side) * (b.maxY - b.minY)
  if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) return null
  return { x, y }
}

function angleFromEvent(event: PointerEvent): void {
  const point = dataPoint(event)
  if (!point) return
  const mean = result.value.mean
  const radians = Math.atan2(point.y - mean.y, point.x - mean.x)
  angleDeg.value = Math.round((((radians * 180) / Math.PI) + 180) % 180)
  frame.drawNow()
}

function onPointerDown(event: PointerEvent): void {
  const target = event.target
  if (target instanceof HTMLCanvasElement) target.setPointerCapture?.(event.pointerId)
  dragging = true
  frame.pause()
  angleFromEvent(event)
}

function onPointerMove(event: PointerEvent): void {
  if (dragging) angleFromEvent(event)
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

  const box = boxOf(stage)
  const b = bounds.value
  const px = (x: number): number =>
    box.left + ((x - b.minX) / (b.maxX - b.minX)) * box.side
  const py = (y: number): number =>
    box.top + ((b.maxY - y) / (b.maxY - b.minY)) * box.side

  ctx.strokeStyle = palette.line
  ctx.strokeRect(box.left, box.top, box.side, box.side)
  if (scaleMode.value === 'standardized') {
    ctx.globalAlpha = 0.35
    ctx.beginPath()
    ctx.moveTo(px(0), box.top)
    ctx.lineTo(px(0), box.top + box.side)
    ctx.moveTo(box.left, py(0))
    ctx.lineTo(box.left + box.side, py(0))
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  points.value.forEach((point) => {
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 2.8, 0, Math.PI * 2)
    ctx.fillStyle = palette.category.data
    ctx.globalAlpha = 0.5
    ctx.fill()
  })
  ctx.globalAlpha = 1

  const mean = result.value.mean
  ctx.strokeStyle = palette.ink
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(px(mean.x) - 6, py(mean.y))
  ctx.lineTo(px(mean.x) + 6, py(mean.y))
  ctx.moveTo(px(mean.x), py(mean.y) - 6)
  ctx.lineTo(px(mean.x), py(mean.y) + 6)
  ctx.stroke()

  // 用户方向：橙色虚线，贯穿数据中心
  const userAxis = user.value.axis
  const span = (b.maxX - b.minX) * 0.38
  ctx.beginPath()
  ctx.moveTo(px(mean.x - userAxis.x * span), py(mean.y - userAxis.y * span))
  ctx.lineTo(px(mean.x + userAxis.x * span), py(mean.y + userAxis.y * span))
  ctx.strokeStyle = palette.category.simulation
  ctx.lineWidth = 2.2
  ctx.setLineDash([6, 4])
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = palette.category.simulation
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(`你的轴 ${angleDeg.value}°`, px(mean.x + userAxis.x * span) + 5, py(mean.y + userAxis.y * span) - 5)

  // 主成分轴
  const drawPcAxis = (
    axis: { x: number; y: number },
    length: number,
    color: string,
    labelText: string,
  ): void => {
    ctx.beginPath()
    ctx.moveTo(px(mean.x - axis.x * length), py(mean.y - axis.y * length))
    ctx.lineTo(px(mean.x + axis.x * length), py(mean.y + axis.y * length))
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = color
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(labelText, px(mean.x + axis.x * length) + 4, py(mean.y + axis.y * length) - 4)
  }
  drawPcAxis(result.value.axis1, (b.maxX - b.minX) * 0.28, palette.win, 'PC1')
  drawPcAxis(
    result.value.axis2,
    (b.maxX - b.minX) *
      0.28 *
      Math.sqrt(Math.max(0.02, result.value.eigenvalues[1] / Math.max(1e-9, result.value.eigenvalues[0]))),
    palette.muted,
    'PC2',
  )

  // 垂直投影：原始点 → 投影点，并在投影点上标出
  user.value.projections.forEach((projection, index) => {
    const point = points.value[index]
    if (!point) return
    ctx.beginPath()
    ctx.moveTo(px(point.x), py(point.y))
    ctx.lineTo(px(projection.x), py(projection.y))
    ctx.strokeStyle = palette.lineStrong
    ctx.globalAlpha = 0.22
    ctx.lineWidth = 0.8
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.arc(px(projection.x), py(projection.y), 1.8, 0, Math.PI * 2)
    ctx.fillStyle = palette.category.simulation
    ctx.globalAlpha = 0.7
    ctx.fill()
    ctx.globalAlpha = 1
  })

  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(
    `${scaleMode.value === 'raw' ? '原尺度' : '标准化'} · 相关 ${correlation.value.toFixed(2)} · 你的轴解释 ${(user.value.explained * 100).toFixed(1)}% · 重构误差 ${user.value.error.toFixed(4)}`,
    12,
    16,
  )
  ctx.fillStyle = palette.subtle
  ctx.fillText('拖动可旋转投影轴；θ 与 θ+180° 是同一条轴', 12, stage.height - 8)
}
</script>

<template>
  <VizFrame
    title="主成分分析 · 找到方差最大的方向"
    subtitle="拖动橙色投影轴：点垂直投影到轴上，面板实时给出投影方差与重构误差；可切换原尺度/标准化口径"
    stage-label="主成分分析降维动画"
    :narration="narration"
    :pseudocode="[
      '$X \\leftarrow$ 中心化（或标准化的）数据',
      '$\\Sigma \\leftarrow \\operatorname{cov}(X)$',
      '求 $\\Sigma$ 的特征值 $\\lambda$ 与特征向量 $w$',
      '按 $\\lambda$ 降序排列',
      '取前 $k$ 个 $w$ 组成 $W$',
      '$Z \\leftarrow XW$',
      '计算投影方差与重构误差',
      '返回 $Z$ 与方差解释率',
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
        aria-label="主成分分析动画：相关点云、均值十字、两条主成分轴；橙色可拖动投影轴，点垂直投影到轴上，面板显示投影方差与重构误差。"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-win" /> PC1</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 bg-ink-muted" /> PC2</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-0.5 w-4 border-t-2 border-dashed border-cat-sim" /> 你的投影轴</span>
      <span>细线是垂直投影</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>点云相关系数</span><span class="num">{{ correlation.toFixed(2) }}</span>
        </span>
        <input v-model.number="correlation" type="range" min="-0.9" max="0.9" step="0.05" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="text-ink-muted">数据口径</span>
        <select v-model="scaleMode" class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs">
          <option value="raw">原尺度（协方差矩阵）</option>
          <option value="standardized">标准化（相关矩阵）</option>
        </select>
      </label>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>投影轴角度</span><span class="num">{{ angleDeg }}°</span>
        </span>
        <input v-model.number="angleDeg" type="range" min="0" max="179" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        把轴旋转到 PC1 方向时投影方差最大、重构误差最小；偏离越远，一维压缩丢失的信息越多。
        角度 0–179° 已经覆盖所有直线方向：θ 和 θ+180° 指向相反但表示同一条轴，方差与重构误差相同。
        「原尺度」直接对协方差矩阵做 PCA，量纲大/方差大的列会主导；「标准化」先对每列 z-score，等价于对相关矩阵做 PCA，两种口径的解释率不能直接对比。
      </p>
    </template>
  </VizFrame>
</template>
