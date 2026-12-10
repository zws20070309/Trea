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
const narration = ref(
  '六个站点，先用高斯相似度算出两两「有多像」，再做 max-min 传递闭包，得到模糊等价关系。最后选一个 λ，把相似度够高的点并成一类。',
)

const similarity = computed(() => similarityMatrix(fuzzyClusterPoints))
const closure = computed(() => transitiveClosure(similarity.value))
const labels = computed(() => lambdaClusters(closure.value.closure, lambda.value))
const clusterCount = computed(() => new Set(labels.value).size)
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '当前 λ', value: lambda.value.toFixed(2) },
  { label: '类别数', value: String(clusterCount.value) },
  { label: '传递闭包迭代', value: String(closure.value.iterations) },
  { label: '样本数', value: String(fuzzyClusterPoints.length) },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = `λ=${lambda.value.toFixed(2)} 时分成 ${clusterCount.value} 类。λ 越高分类越细，越低越粗——这就是动态聚类图的意义。`
    codeLine.value = 4
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：收集每个站点的多个指标并标准化，消掉量纲与数量级差异。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 1
    narration.value = '第 2 步：用高斯相似度计算两两相似系数，得到模糊相似矩阵 R。对角线为 1，越像越接近 1。'
  } else if (stepIndex.value === 3) {
    codeLine.value = 2
    narration.value = `第 3 步：反复做 R←R∘R，直到矩阵不再变化，得到传递闭包（模糊等价矩阵）；本例迭代 ${closure.value.iterations} 次。`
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
    '六个站点，先用高斯相似度算出两两「有多像」，再做 max-min 传递闭包，得到模糊等价关系。最后选一个 λ，把相似度够高的点并成一类。'
  frame.drawNow()
}

watch(lambda, reset)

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
  const left = 46
  const top = 34
  const chartSize = compact ? Math.min(stage.width * 0.42, 150) : Math.min(stage.width * 0.42, 300)
  const px = (x: number): number => left + x * chartSize
  const py = (y: number): number => top + (1 - y) * chartSize

  ctx.strokeStyle = palette.line
  ctx.strokeRect(left, top, chartSize, chartSize)
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('指标 1', left + chartSize / 2 - 14, top + chartSize + 18)
  ctx.fillText('指标 2', left - 38, top + chartSize / 2)

  fuzzyClusterPoints.forEach((point, index) => {
    const label = labels.value[index] ?? 0
    ctx.beginPath()
    ctx.arc(px(point.x), py(point.y), 6, 0, Math.PI * 2)
    ctx.fillStyle = palette.series[label % palette.series.length]!
    ctx.globalAlpha = stepIndex.value >= 2 ? 0.95 : 0.25
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = palette.ink
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText(point.label, px(point.x) + 8, py(point.y) - 6)
  })

  if (stepIndex.value >= 1) {
    ctx.fillStyle = palette.muted
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(`λ = ${lambda.value.toFixed(2)} · ${clusterCount.value} 类`, left, top - 12)
  }

  const matrixLeft = compact ? left : left + chartSize + 54
  const matrixTop = compact ? top + chartSize + 40 : top
  const cell = Math.min(compact ? 15 : 32, Math.max(12, (stage.width - matrixLeft - 34) / 6))
  const matrixAlpha = stepIndex.value >= 2 ? 1 : 0.35
  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(stepIndex.value >= 3 ? '模糊等价矩阵 R*' : '模糊相似矩阵 R', matrixLeft, matrixTop - 12)
  for (let row = 0; row < 6; row++) {
    for (let column = 0; column < 6; column++) {
      const value =
        stepIndex.value >= 3 ? closure.value.closure[row]![column]! : similarity.value[row]![column]!
      const x = matrixLeft + column * cell
      const y = matrixTop + row * cell
      const above = value >= lambda.value
      ctx.fillStyle = above ? palette.brand : palette.lineStrong
      ctx.globalAlpha = (above ? 0.35 + value * 0.55 : 0.12) * matrixAlpha
      ctx.fillRect(x, y, cell - 1, cell - 1)
      ctx.globalAlpha = 1
      if (cell >= 26) {
        ctx.fillStyle = palette.ink
        ctx.font = '8px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(value.toFixed(1), x + cell / 2, y + cell / 2 + 3)
        ctx.textAlign = 'left'
      }
    }
  }
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('深色格：相似度 ≥ λ', matrixLeft, matrixTop + 6 * cell + 18)
}
</script>

<template>
  <VizFrame
    title="模糊聚类 · 相似矩阵与 λ 截集"
    subtitle="左图点的颜色随 λ 变化；右侧是相似矩阵/传递闭包，深色格表示相似度达到阈值"
    stage-label="模糊聚类动态分类动画"
    :narration="narration"
    :pseudocode="[
      '对原始数据标准化',
      '计算两两相似度 r_ij，得到模糊相似矩阵 R',
      'R ← R∘R（max-min 合成），直到 R 不再变化',
      '给定 λ，若 R*_ij ≥ λ 则把 i、j 并为一类',
      '改变 λ 得到不同粒度的分类',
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
        class="h-[330px] w-full sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="模糊聚类动画：六个样本点随 λ 合并分类，并显示模糊相似矩阵。"
      />
    </template>

    <template #legend>
      <span>同色为同一类</span>
      <span>λ 从高到低，类别由细到粗</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>截集水平 λ</span><span class="num">{{ lambda.toFixed(2) }}</span>
        </span>
        <input v-model.number="lambda" type="range" min="0.3" max="0.99" step="0.01" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        拖动 λ：阈值越低，越多点被并成一类；阈值接近 1 时几乎每点自成一类。
      </p>
    </template>
  </VizFrame>
</template>
