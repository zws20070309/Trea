<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { ahpWeights } from '@/algorithms/evaluation'
import type { MetricItem } from './types'

const palette = readPalette()
const criteria = ['价格', '距离', '面积', '环境']
const weights = [0.45, 0.25, 0.18, 0.12]

const pair = ref(1.8)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '四个准则两两比较。拖动滑块改变「价格相对距离」的重要性，观察权重与一致性比率如何变化。',
)

const matrix = computed(() => {
  const base = weights.map((rowWeight) =>
    weights.map((columnWeight) => rowWeight / columnWeight),
  )
  base[0]![1] = pair.value
  base[1]![0] = 1 / pair.value
  return base
})

const result = computed(() => ahpWeights(matrix.value))

const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '最大权重', value: `${(Math.max(...result.value.weights) * 100).toFixed(1)}%` },
  { label: 'λmax', value: result.value.lambdaMax.toFixed(4) },
  { label: 'CI', value: result.value.ci.toFixed(4) },
  { label: 'CR', value: result.value.cr.toFixed(4) },
])

function step(): boolean {
  if (stepIndex.value >= 3) {
    narration.value = `计算完成。权重从高到低：${criteria
      .map((label, index) => ({ label, value: result.value.weights[index]! }))
      .sort((a, b) => b.value - a.value)
      .map((item) => `${item.label} ${(item.value * 100).toFixed(1)}%`)
      .join('，')}。CR=${result.value.cr.toFixed(4)}，${result.value.cr < 0.1 ? '通过一致性检验' : '超过 0.1，需要回去调整比较'}。`
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 1
    narration.value = `第 1 步：每一列除以列和，得到列归一化矩阵；矩阵里的数不再有量纲。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = `第 2 步：对归一化矩阵按行求平均，得到四个准则的权重：${result.value.weights
      .map((value) => `${(value * 100).toFixed(1)}%`)
      .join(' / ')}。`
  } else {
    codeLine.value = 5
    narration.value = `第 3 步：用 Aw 与 w 的逐项比值估计 λmax=${result.value.lambdaMax.toFixed(4)}，CI=${result.value.ci.toFixed(4)}，CR=${result.value.cr.toFixed(4)}。${result.value.cr < 0.1 ? '一致性可以接受。' : 'CR 超过 0.1，这套比较自相矛盾。'}`
  }
  return stepIndex.value < 3
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '四个准则两两比较。拖动滑块改变「价格相对距离」的重要性，观察权重与一致性比率如何变化。'
  frame.drawNow()
}

watch(pair, reset)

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

  const shown = stepIndex.value >= 1 ? result.value.normalized : matrix.value
  const compact = stage.width < 560
  const sizeCell = Math.max(
    24,
    Math.min(44, (stage.height - 120) / criteria.length, compact ? (stage.width - 180) / criteria.length : 44),
  )
  const matrixX = 24
  const matrixY = 58
  const accent = palette.category.evaluation

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(stepIndex.value >= 1 ? '列归一化矩阵' : '两两比较矩阵（1–9 标度）', matrixX, 34)

  criteria.forEach((label, index) => {
    ctx.fillStyle = palette.subtle
    ctx.textAlign = 'center'
    ctx.fillText(label, matrixX + index * sizeCell + sizeCell / 2, matrixY - 8)
    ctx.textAlign = 'right'
    ctx.fillText(label, matrixX - 6, matrixY + index * sizeCell + sizeCell / 2 + 4)
    ctx.textAlign = 'left'
  })

  shown.forEach((row, rowIndex) => {
    row.forEach((value, columnIndex) => {
      const x = matrixX + columnIndex * sizeCell
      const y = matrixY + rowIndex * sizeCell
      const normalized = Math.max(0, Math.log(Math.max(1e-9, value)) / Math.log(9))
      ctx.fillStyle = palette.paper
      ctx.fillRect(x, y, sizeCell - 2, sizeCell - 2)
      ctx.globalAlpha = 0.06 + Math.min(1, normalized) * 0.3
      ctx.fillStyle = accent
      ctx.fillRect(x, y, sizeCell - 2, sizeCell - 2)
      ctx.globalAlpha = 1
      ctx.strokeStyle = rowIndex === 0 && columnIndex === 1 ? palette.brand : palette.line
      ctx.lineWidth = rowIndex === 0 && columnIndex === 1 ? 2 : 1
      ctx.strokeRect(x, y, sizeCell - 2, sizeCell - 2)
      ctx.fillStyle = palette.ink
      ctx.font = '10px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(value >= 10 ? value.toFixed(0) : value.toFixed(2), x + sizeCell / 2 - 1, y + sizeCell / 2 + 3)
      ctx.textAlign = 'left'
    })
  })

  const barsX = matrixX + criteria.length * sizeCell + (compact ? 20 : 70)
  const barsWidth = Math.min(320, stage.width - barsX - (compact ? 16 : 40))
  const barLabelWidth = compact ? 30 : 40
  const barValueWidth = 44
  const barTrackWidth = Math.max(14, barsWidth - barLabelWidth - barValueWidth)
  const barTrackX = barsX + barLabelWidth
  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('权重', barsX, 34)

  if (stepIndex.value >= 2) {
    criteria.forEach((label, index) => {
      const y = 62 + index * 38
      const value = result.value.weights[index]!
      ctx.fillStyle = palette.subtle
      ctx.font = '11px system-ui, sans-serif'
      ctx.fillText(label, barsX, y + 10)
      ctx.fillStyle = palette.paper3
      ctx.fillRect(barTrackX, y, barTrackWidth, 10)
      ctx.fillStyle = accent
      ctx.fillRect(barTrackX, y, barTrackWidth * Math.min(1, value / 0.5), 10)
      ctx.fillStyle = palette.ink
      ctx.font = '11px system-ui, sans-serif'
      ctx.fillText(`${(value * 100).toFixed(1)}%`, barTrackX + barTrackWidth + 2, y + 10)
    })
  } else {
    ctx.fillStyle = palette.subtle
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText('播放后显示权重', barsX, 66)
  }

  const gaugeY = 62 + criteria.length * 38 + 26
  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText('一致性比率 CR', barsX, gaugeY)
  ctx.fillStyle = palette.paper3
  ctx.fillRect(barsX, gaugeY + 10, barsWidth - 40, 8)
  const cr = stepIndex.value >= 3 ? result.value.cr : 0
  ctx.fillStyle = cr >= 0.1 ? palette.danger : palette.win
  ctx.fillRect(barsX, gaugeY + 10, (barsWidth - 40) * Math.min(1, cr / 0.2), 8)
  ctx.strokeStyle = palette.lineStrong
  ctx.beginPath()
  const thresholdX = barsX + (barsWidth - 40) * 0.5
  ctx.moveTo(thresholdX, gaugeY + 6)
  ctx.lineTo(thresholdX, gaugeY + 22)
  ctx.stroke()
  ctx.fillStyle = stepIndex.value >= 3 ? palette.ink : palette.subtle
  ctx.fillText(
    stepIndex.value >= 3 ? `${cr.toFixed(4)} ${cr < 0.1 ? '通过' : '未通过'}` : '播放后显示',
    barsX,
    gaugeY + 38,
  )
}
</script>

<template>
  <VizFrame
    title="AHP · 把主观比较变成权重"
    subtitle="拖动滑块改变「价格 / 距离」，矩阵、权重与一致性会一起更新"
    stage-label="层次分析法判断矩阵与权重动画"
    :narration="narration"
    :pseudocode="[
      '构造判断矩阵 $A$（正互反）',
      '$A$ 的每一列归一化',
      '按行求和并归一化 $\\rightarrow$ 权重 $w$',
      '$\\lambda_{\\max} \\leftarrow \\operatorname{mean}\\{(Aw)_i / w_i\\}$',
      '$CI \\leftarrow (\\lambda_{\\max} - n)/(n-1)$',
      '$CR \\leftarrow CI / RI$',
      'if $CR \\ge 0.1$: 调整判断矩阵',
      '返回 $w$ 与 $CR$',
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
        aria-label="层次分析法动画：左侧是判断矩阵（第 1 步为热力图，之后为归一化矩阵），右侧是权重条形图与一致性比率 CR 指示条。"
      />
    </template>

    <template #legend>
      <span v-if="stepIndex === 0">矩阵颜色越深表示该比较越偏向「行准则更重要」</span>
      <span v-else>第 2 步起为列归一化矩阵，颜色不再编码强弱</span>
      <span>CR 阈值 0.1</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>价格 / 距离</span><span class="num">{{ pair.toFixed(1) }}</span>
        </span>
        <input v-model.number="pair" type="range" min="1" max="9" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        1 表示同等重要，9 表示价格远比距离重要。改变一个格子会同时改它的倒数，从而可能破坏一致性。
      </p>
    </template>
  </VizFrame>
</template>
