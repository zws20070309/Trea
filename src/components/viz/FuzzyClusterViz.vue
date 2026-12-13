<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { fuzzyClusterPoints, lambdaClusters, similarityMatrix, transitiveClosure } from '@/algorithms/fuzzycluster'
import type { MetricItem } from './types'

const palette = readPalette()
const lambda = ref(0.72)
const stepIndex = ref(0)
const codeLine = ref(0)
const pair = ref<[number, number]>([0, 2])
const narration = ref(
  '六个站点，先用高斯相似度算出两两「有多像」，再做 max-min 传递闭包，得到模糊等价关系。点 P1 和 P3（或点矩阵格子）看哪个中间点提高了它们的相似度，再拖 λ 截集。',
)

const similarity = computed(() => similarityMatrix(fuzzyClusterPoints))
const closure = computed(() => transitiveClosure(similarity.value))
const labels = computed(() => lambdaClusters(closure.value.closure, lambda.value))
const clusterCount = computed(() => new Set(labels.value).size)
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const pairInfo = computed(() => {
  const [i, j] = pair.value
  const direct = similarity.value[i]?.[j] ?? 0
  const closed = closure.value.closure[i]?.[j] ?? 0
  let bridge = -1
  let best = 0
  let bridgeLeft = 0
  let bridgeRight = 0
  for (let k = 0; k < fuzzyClusterPoints.length; k++) {
    if (k === i || k === j) continue
    const left = closure.value.closure[i]?.[k] ?? 0
    const right = closure.value.closure[k]?.[j] ?? 0
    const value = Math.min(left, right)
    if (value > best) {
      best = value
      bridge = k
      bridgeLeft = left
      bridgeRight = right
    }
  }
  return {
    i,
    j,
    direct,
    closed,
    bridge,
    bridgeValue: best,
    bridgeLeft,
    bridgeRight,
    raised: closed > direct + 1e-9,
  }
})

const spectrum = computed(() => {
  const list: { lambda: number; count: number }[] = []
  for (let index = 0; index <= 36; index++) {
    const value = 0.3 + (0.69 * index) / 36
    list.push({
      lambda: value,
      count: new Set(lambdaClusters(closure.value.closure, value)).size,
    })
  }
  return list
})

const nextLambdaCount = computed(
  () =>
    new Set(lambdaClusters(closure.value.closure, Math.min(0.99, lambda.value + 0.05)))
      .size,
)

const metrics = computed<MetricItem[]>(() => [
  { label: '当前 λ', value: lambda.value.toFixed(2) },
  { label: '类别数', value: String(clusterCount.value) },
  {
    label: 'λ + 0.05 类别数',
    value: `${nextLambdaCount.value}（${nextLambdaCount.value >= clusterCount.value ? '不减少' : '异常'}）`,
  },
  {
    label: '当前对',
    value: `P${pairInfo.value.i + 1}–P${pairInfo.value.j + 1}`,
  },
  { label: '原始相似 r', value: pairInfo.value.direct.toFixed(2) },
  { label: '闭包相似 r*', value: pairInfo.value.closed.toFixed(2) },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = `λ=${lambda.value.toFixed(2)} 时分成 ${clusterCount.value} 类。λ 越高分类越细，越低越粗；在同一个传递闭包下，提高 λ 只会拆类，不会让分组无故变粗（λ+0.05 时为 ${nextLambdaCount.value} 类）。`
    codeLine.value = 4
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：收集每个站点的多个指标并标准化，消掉量纲与数量级差异。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 1
    narration.value = '第 2 步：用高斯相似度计算两两相似系数，得到模糊相似矩阵 R。对角线为 1。'
  } else if (stepIndex.value === 3) {
    codeLine.value = 2
    narration.value = `第 3 步：反复做 R←R∘R，直到矩阵不再变化，得到传递闭包；本例迭代 ${closure.value.iterations} 次。P${pairInfo.value.i + 1} 与 P${pairInfo.value.j + 1} 的相似度从 ${pairInfo.value.direct.toFixed(2)} 提高到 ${pairInfo.value.closed.toFixed(2)}。`
  } else {
    codeLine.value = 3
    narration.value = `第 4 步：取 λ=${lambda.value.toFixed(2)} 的截集，把相似度不低于 λ 的点并类，当前得到 ${clusterCount.value} 类。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '六个站点，先用高斯相似度算出两两「有多像」，再做 max-min 传递闭包，得到模糊等价关系。点 P1 和 P3（或点矩阵格子）看哪个中间点提高了它们的相似度，再拖 λ 截集。'
  frame.drawNow()
}

watch(lambda, () => {
  narration.value = `λ=${lambda.value.toFixed(2)}：类别数 ${clusterCount.value}。把 λ 再提高 0.05 得到 ${nextLambdaCount.value} 类，数量不会下降——提高阈值只能拆类。`
  frame.drawNow()
})

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

interface Rect {
  left: number
  top: number
  size: number
}

let chart: Rect = { left: 0, top: 0, size: 0 }
let matrix: Rect & { cell: number } = { left: 0, top: 0, size: 0, cell: 0 }

function setPair(first: number, second: number): void {
  if (first === second) {
    narration.value = `同一个点 P${first + 1} 与自身的相似度恒为 1，请再选一个不同的点。`
    return
  }
  pair.value = first < second ? [first, second] : [second, first]
  frame.pause()
  describePair()
  frame.drawNow()
}

function describePair(): void {
  const info = pairInfo.value
  if (info.bridge < 0) {
    narration.value = `P${info.i + 1} 与 P${info.j + 1}：原始相似度 ${info.direct.toFixed(2)}，闭包后 ${info.closed.toFixed(2)}。`
    return
  }
  narration.value = info.raised
    ? `P${info.i + 1} 与 P${info.j + 1} 原始相似度只有 ${info.direct.toFixed(2)}；经过中间点 P${info.bridge + 1}，max-min 合成取 min(${info.bridgeLeft.toFixed(2)}, ${info.bridgeRight.toFixed(2)}) 后提高到 ${info.closed.toFixed(2)}。这就是传递闭包补上的「间接关系」。`
    : `P${info.i + 1} 与 P${info.j + 1} 的原始相似度 ${info.direct.toFixed(2)} 已经不低于间接路径（经 P${info.bridge + 1} 只有 ${info.bridgeValue.toFixed(2)}），闭包保持 ${info.closed.toFixed(2)}。`
}

let pendingFirst: number | null = null

function onPointerDown(event: PointerEvent): void {
  const x = event.offsetX
  const y = event.offsetY
  if (chart.size > 0 && x >= chart.left - 6 && x <= chart.left + chart.size + 6 && y >= chart.top - 6 && y <= chart.top + chart.size + 6) {
    let best = -1
    let bestDistance = 14
    fuzzyClusterPoints.forEach((point, index) => {
      const dx = chart.left + point.x * chart.size - x
      const dy = chart.top + (1 - point.y) * chart.size - y
      const distance = Math.hypot(dx, dy)
      if (distance < bestDistance) {
        bestDistance = distance
        best = index
      }
    })
    if (best >= 0) {
      if (pendingFirst === null || pendingFirst === best) {
        pendingFirst = best
        narration.value = `已选 P${best + 1}，再点另一个点组成一对，查看传递闭包如何改变它们的相似度。`
      } else {
        const first = pendingFirst
        pendingFirst = null
        setPair(first, best)
      }
    }
    return
  }
  if (matrix.cell > 0) {
    const column = Math.floor((x - matrix.left) / matrix.cell)
    const row = Math.floor((y - matrix.top) / matrix.cell)
    if (row >= 0 && row < 6 && column >= 0 && column < 6) {
      pendingFirst = null
      setPair(row, column)
    }
  }
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const compact = stage.width < 560
  const left = compact ? 28 : 40
  const top = compact ? 30 : 38
  const chartSize = compact
    ? Math.min(stage.width * 0.38, 132)
    : Math.min(stage.width * 0.38, 230)
  const px = (x: number): number => left + x * chartSize
  const py = (y: number): number => top + (1 - y) * chartSize

  ctx.strokeStyle = palette.line
  ctx.strokeRect(left, top, chartSize, chartSize)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('指标 1', left + chartSize / 2 - 14, top + chartSize + 16)
  ctx.fillText('指标 2', left - 32, top + chartSize / 2)

  const [pairA, pairB] = pair.value
  fuzzyClusterPoints.forEach((point, index) => {
    const label = labels.value[index] ?? 0
    const inPair = index === pairA || index === pairB
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), inPair ? 7 : 5.4, 0, Math.PI * 2)
    ctx.fillStyle = palette.series[label % palette.series.length]!
    ctx.globalAlpha = stepIndex.value >= 2 ? 0.95 : 0.3
    ctx.fill()
    ctx.globalAlpha = 1
    if (inPair) {
      ctx.strokeStyle = palette.ink
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
    ctx.fillStyle = palette.ink
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(point.label, px(point.x) + 8, py(point.y) - 6)
  })

  // 选中对：直接相似度与经中间点的间接路径
  if (pairInfo.value.bridge >= 0) {
    const middle = fuzzyClusterPoints[pairInfo.value.bridge]!
    ctx.beginPath()
    ctx.moveTo(px(fuzzyClusterPoints[pairA]!.x), py(fuzzyClusterPoints[pairA]!.y))
    ctx.lineTo(px(middle.x), py(middle.y))
    ctx.lineTo(px(fuzzyClusterPoints[pairB]!.x), py(fuzzyClusterPoints[pairB]!.y))
    ctx.strokeStyle = palette.brand
    ctx.lineWidth = 1.6
    ctx.setLineDash([4, 3])
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = palette.brand
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(`经 P${pairInfo.value.bridge + 1}`, px(middle.x) + 8, py(middle.y) + 12)
  }

  chart = { left, top, size: chartSize }

  const matrixLeft = compact ? left + chartSize + 34 : left + chartSize + 54
  const matrixTop = top
  const cell = Math.min(
    compact ? 15 : 30,
    Math.max(12, (stage.width - matrixLeft - 28) / 6),
  )
  const matrixAlpha = stepIndex.value >= 2 ? 1 : 0.4
  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(stepIndex.value >= 3 ? '模糊等价矩阵 R* · 点击格子' : '模糊相似矩阵 R · 点击格子', matrixLeft, matrixTop - 12)
  for (let row = 0; row < 6; row++) {
    for (let column = 0; column < 6; column++) {
      const value =
        stepIndex.value >= 3
          ? closure.value.closure[row]![column]!
          : similarity.value[row]![column]!
      const x = matrixLeft + column * cell
      const y = matrixTop + row * cell
      const above = value >= lambda.value
      const inPair =
        (row === pairA && column === pairB) || (row === pairB && column === pairA)
      const onBridge =
        pairInfo.value.bridge >= 0 &&
        ((row === pairA && column === pairInfo.value.bridge) ||
          (row === pairInfo.value.bridge && column === pairB))
      ctx.fillStyle = onBridge ? palette.brand : above ? palette.brand : palette.lineStrong
      ctx.globalAlpha = (above ? 0.35 + value * 0.55 : 0.12) * matrixAlpha
      ctx.fillRect(x, y, cell - 1, cell - 1)
      ctx.globalAlpha = 1
      if (inPair) {
        ctx.strokeStyle = palette.ink
        ctx.lineWidth = 1.6
        ctx.strokeRect(x + 0.5, y + 0.5, cell - 2, cell - 2)
      }
      if (cell >= 24) {
        ctx.fillStyle = palette.ink
        ctx.font = '8px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(value.toFixed(1), x + cell / 2, y + cell / 2 + 3)
        ctx.textAlign = 'left'
      }
    }
  }
  matrix = { left: matrixLeft, top: matrixTop, size: cell * 6, cell }
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(
    `深色格：≥ λ · P${pairA + 1}–P${pairB + 1} 原始 ${pairInfo.value.direct.toFixed(2)} → 闭包 ${pairInfo.value.closed.toFixed(2)}`,
    matrixLeft,
    matrixTop + cell * 6 + 16,
  )

  // λ 谱：类别数随 λ 单调不降，直观看到更高的 λ 不会把类并粗
  const spectrumTop = compact ? top + chartSize + 44 : top + chartSize + 48
  const spectrumLeft = compact ? left : left
  const spectrumWidth = stage.width - spectrumLeft - 30
  const spectrumHeight = Math.max(44, stage.height - spectrumTop - 26)
  ctx.fillStyle = palette.muted
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('动态聚类图：λ ↑ 时类别数不会下降', spectrumLeft, spectrumTop - 6)
  ctx.strokeStyle = palette.line
  ctx.strokeRect(spectrumLeft, spectrumTop, spectrumWidth, spectrumHeight)
  const maxCount = 6
  const sx = (value: number): number => spectrumLeft + ((value - 0.3) / 0.69) * spectrumWidth
  const sy = (value: number): number =>
    spectrumTop + spectrumHeight - ((value - 1) / Math.max(1, maxCount - 1)) * (spectrumHeight - 8) - 4
  ctx.beginPath()
  spectrum.value.forEach((item, index) => {
    const x = sx(item.lambda)
    const y = sy(item.count)
    if (index === 0) ctx.moveTo(x, y)
    else {
      ctx.lineTo(x, sy(spectrum.value[index - 1]!.count))
      ctx.lineTo(x, y)
    }
  })
  ctx.strokeStyle = palette.category.clustering
  ctx.lineWidth = 1.6
  ctx.stroke()
  ctx.strokeStyle = palette.danger
  ctx.setLineDash([4, 3])
  ctx.beginPath()
  ctx.moveTo(sx(lambda.value), spectrumTop)
  ctx.lineTo(sx(lambda.value), spectrumTop + spectrumHeight)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.beginPath()
  ctx.arc(sx(lambda.value), sy(clusterCount.value), 3, 0, Math.PI * 2)
  ctx.fillStyle = palette.danger
  ctx.fill()
  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText('λ=0.3', spectrumLeft + 2, spectrumTop + spectrumHeight + 12)
  ctx.fillText('0.99', spectrumLeft + spectrumWidth - 20, spectrumTop + spectrumHeight + 12)
}
</script>

<template>
  <VizFrame
    title="模糊聚类 · 相似矩阵与 λ 截集"
    subtitle="点 P1 与 P3（或点矩阵格）追踪提高相似度的中间点；拖 λ 看类别数；底部动态聚类图验证「λ 升高不会变粗」"
    stage-label="模糊聚类动态分类动画"
    :narration="narration"
    :pseudocode="[
      '对原始数据标准化',
      '计算两两相似度 $r_{ij}$，得到模糊相似矩阵 $R$',
      '$R \\leftarrow R \\circ R$（max-min 合成），直到不再变化',
      '给定 $\\lambda$，若 $R^*_{ij} \\ge \\lambda$ 则把 $i, j$ 并为一类',
      '提高 $\\lambda$ 只会拆类，不会合并',
      '改变 $\\lambda$ 得到不同粒度的分类',
      '返回动态聚类结果',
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
        aria-label="模糊聚类动画：六个样本点随 λ 合并分类；右侧矩阵可点选格子查看传递闭包，底部是类别数随 λ 单调不降的动态聚类图。"
        @pointerdown="onPointerDown"
      />
    </template>

    <template #legend>
      <span>同色为同一类</span>
      <span>λ 从高到低，类别由细到粗</span>
      <span>蓝色虚线：经中间点的间接相似路径</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>截集水平 λ</span><span class="num">{{ lambda.toFixed(2) }}</span>
        </span>
        <input v-model.number="lambda" type="range" min="0.3" max="0.99" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
      <div class="rounded border border-line bg-paper px-2 py-2 text-[11px] leading-relaxed text-ink-muted">
        <p class="font-medium text-ink">当前对 P{{ pairInfo.i + 1 }}–P{{ pairInfo.j + 1 }}</p>
        <p class="mt-1">原始相似度 r = {{ pairInfo.direct.toFixed(2) }}，传递闭包 r* = {{ pairInfo.closed.toFixed(2) }}。</p>
        <p v-if="pairInfo.bridge >= 0" class="mt-1">
          提高关系的关键中间点：P{{ pairInfo.bridge + 1 }}，
          max-min 合成值为 {{ pairInfo.bridgeValue.toFixed(2) }}；
          {{ pairInfo.raised ? '闭包因此比直接相似度更高。' : '闭包没有超过原始相似度。' }}
        </p>
        <p class="mt-1">λ + 0.05 时类别数 = {{ nextLambdaCount }}，不低于当前的 {{ clusterCount }}，符合截集单调性。</p>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        相似度用高斯核；传递闭包用 max-min 合成。λ 越低，越多点被并成一类；λ 接近 1 时几乎每点自成一类。
        提高 λ 后，同一个闭包下分组只会变细，不会无故变粗。
      </p>
    </template>
  </VizFrame>
</template>
