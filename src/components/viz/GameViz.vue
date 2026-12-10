<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { analyzeMatrixGame, noSaddleGameMatrix, saddleGameMatrix } from '@/algorithms/game'
import type { MetricItem } from './types'

const palette = readPalette()
const preset = ref<'saddle' | 'noSaddle'>('saddle')
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '支付矩阵里，行是甲的策略、列是乙的策略。甲每一行取最坏结果再取最好，乙每一列取最坏结果再取最好；如果两个值相等，就出现鞍点。',
)

const matrix = computed(() => (preset.value === 'saddle' ? saddleGameMatrix : noSaddleGameMatrix))
const result = computed(() => analyzeMatrixGame(matrix.value))
const rowLabels = computed(() => matrix.value.map((_, index) => `α${index + 1}`))
const columnLabels = computed(() => (matrix.value[0] ?? []).map((_, index) => `β${index + 1}`))
const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '最大最小', value: String(result.value.maximin) },
  { label: '最小最大', value: String(result.value.minimax) },
  {
    label: '鞍点',
    value: result.value.saddle ? `(${rowLabels.value[result.value.saddle.row]}, ${columnLabels.value[result.value.saddle.column]})` : '无',
  },
  { label: '对策值', value: result.value.saddle ? String(result.value.value) : '需混合策略' },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = result.value.saddle
      ? `最大最小 = 最小最大 = ${result.value.value}，对应局势就是鞍点。双方都没有动力单独改变策略。`
      : '最大最小与最小最大不相等，纯策略没有稳定解。猜硬币这类问题必须按概率混合出招。'
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 1
    narration.value = `第 1 步：甲逐行看最坏结果：${result.value.rowMin.join('、')}。甲会选择其中最不坏的那个，得到最大最小 ${result.value.maximin}。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = `第 2 步：乙逐列看最坏结果：${result.value.columnMax.join('、')}。乙会选择其中支付最小的那个，得到最小最大 ${result.value.minimax}。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 3
    narration.value = result.value.saddle
      ? '第 3 步：两个值相等，说明存在鞍点。这个格子既是所在行的最小，也是所在列的最大。'
      : '第 3 步：两个值不相等，说明纯策略下没有鞍点。此时任何一方固定出某一招，都可能被对方针对。'
  } else {
    codeLine.value = 4
    narration.value = result.value.saddle
      ? `第 4 步：对策值 ${result.value.value}。这就是双方理性决策下的稳定结果。`
      : '第 4 步：无鞍点时需要用混合策略，按一定概率随机选择各策略，让对方无法预测。'
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '支付矩阵里，行是甲的策略、列是乙的策略。甲每一行取最坏结果再取最好，乙每一列取最坏结果再取最好；如果两个值相等，就出现鞍点。'
  frame.drawNow()
}

watch(preset, reset)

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

  const rows = matrix.value.length
  const columns = matrix.value[0]?.length ?? 0
  const top = 46
  const left = 58
  const cellWidth = Math.min(110, (stage.width - left - 40) / columns)
  const cellHeight = Math.min(82, (stage.height - top - 54) / rows)

  ctx.font = '11px system-ui, sans-serif'
  ctx.fillStyle = palette.muted
  ctx.fillText('甲 ╲ 乙', 10, top - 16)
  columnLabels.value.forEach((label, column) => {
    ctx.textAlign = 'center'
    ctx.fillStyle = stage.width > 500 ? palette.muted : palette.subtle
    ctx.fillText(label, left + column * cellWidth + cellWidth / 2, top - 14)
  })
  rowLabels.value.forEach((label, row) => {
    ctx.textAlign = 'right'
    ctx.fillStyle = palette.muted
    ctx.fillText(label, left - 12, top + row * cellHeight + cellHeight / 2 + 4)
  })
  ctx.textAlign = 'left'

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = left + column * cellWidth
      const y = top + row * cellHeight
      const isSaddle =
        result.value.saddle?.row === row && result.value.saddle?.column === column
      const isRowMin = stepIndex.value >= 1 && result.value.rowMin[row] === matrix.value[row]![column]
      const isColumnMax =
        stepIndex.value >= 2 && result.value.columnMax[column] === matrix.value[row]![column]

      ctx.fillStyle = isSaddle && stepIndex.value >= 3 ? palette.win : palette.paper
      ctx.fillRect(x, y, cellWidth - 1, cellHeight - 1)
      ctx.strokeStyle = isSaddle && stepIndex.value >= 3 ? palette.win : palette.line
      ctx.lineWidth = isSaddle && stepIndex.value >= 3 ? 2.2 : 1
      ctx.strokeRect(x, y, cellWidth - 1, cellHeight - 1)

      ctx.font = '16px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = isSaddle && stepIndex.value >= 3 ? palette.paper : palette.ink
      ctx.fillText(String(matrix.value[row]![column]), x + cellWidth / 2, y + cellHeight / 2 + 6)
      ctx.textAlign = 'left'

      if (isRowMin) {
        ctx.fillStyle = isSaddle && stepIndex.value >= 3 ? palette.paper : palette.brand
        ctx.beginPath()
        ctx.arc(x + 9, y + 9, 2.5, 0, Math.PI * 2)
        ctx.fill()
      }
      if (isColumnMax) {
        ctx.fillStyle = isSaddle && stepIndex.value >= 3 ? palette.paper : palette.danger
        ctx.beginPath()
        ctx.arc(x + cellWidth - 10, y + 9, 2.5, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  ctx.font = '10px system-ui, sans-serif'
  ctx.fillStyle = palette.subtle
  ctx.fillText('● 行最小值    ● 列最大值', left, top + rows * cellHeight + 22)
  if (stepIndex.value >= 3 && result.value.saddle) {
    ctx.fillStyle = palette.win
    ctx.fillText('绿色格：鞍点（行最小且列最大）', left, top + rows * cellHeight + 38)
  }
  if (stepIndex.value >= 3 && !result.value.saddle) {
    ctx.fillStyle = palette.danger
    ctx.fillText('两个值不相等：纯策略无鞍点', left, top + rows * cellHeight + 38)
  }
}
</script>

<template>
  <VizFrame
    title="对策论 · 最大最小与鞍点"
    subtitle="行玩家求每行最小里的最大，列玩家求每列最大里的最小"
    stage-label="矩阵对策鞍点动画"
    :narration="narration"
    :pseudocode="[
      '输入支付矩阵 A（甲行、乙列）',
      'rowMin[i] ← min_j A[i][j]',
      'columnMax[j] ← max_i A[i][j]',
      'maximin ← max_i rowMin[i]',
      'minimax ← min_j columnMax[j]',
      'if maximin = minimax: 鞍点，值 = maximin',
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
        aria-label="矩阵对策动画：支付矩阵中的行最小、列最大与鞍点。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-brand" /> 行最小值</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-danger" /> 列最大值</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 bg-win" /> 鞍点</span>
    </template>

    <template #params>
      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="min-h-9 rounded border px-2 text-xs transition-colors"
          :class="preset === 'saddle' ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
          @click="preset = 'saddle'"
        >
          有鞍点
        </button>
        <button
          type="button"
          class="min-h-9 rounded border px-2 text-xs transition-colors"
          :class="preset === 'noSaddle' ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
          @click="preset = 'noSaddle'"
        >
          无鞍点
        </button>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        「有鞍点」是 3×3 支付矩阵；「无鞍点」是猜硬币矩阵，纯策略下没有稳定解。
      </p>
    </template>
  </VizFrame>
</template>
