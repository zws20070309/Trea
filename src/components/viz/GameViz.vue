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
const rowPick = ref(0)
const colPick = ref(0)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '支付矩阵里，一名学生选行（甲）、另一名学生选列（乙）。先按最坏情形各挑一条策略，再核对两个最坏值是否相等；点任意格子可检查双方是否还想单独改变。',
)

const matrix = computed(() => (preset.value === 'saddle' ? saddleGameMatrix : noSaddleGameMatrix))
const result = computed(() => analyzeMatrixGame(matrix.value))
const rows = computed(() => matrix.value.length)
const columns = computed(() => (matrix.value[0] ?? []).length)
const rowLabels = computed(() => matrix.value.map((_, index) => `α${index + 1}`))
const columnLabels = computed(() => (matrix.value[0] ?? []).map((_, index) => `β${index + 1}`))
const selected = computed(() => matrix.value[rowPick.value]?.[colPick.value] ?? 0)
const rowWorst = computed(() => result.value.rowMin[rowPick.value] ?? 0)
const columnWorst = computed(() => result.value.columnMax[colPick.value] ?? 0)
/** 甲在固定列下换行最多能多拿多少；乙在固定行下换列最多能少付多少 */
const rowGain = computed(
  () => Math.max(...matrix.value.map((row) => row[colPick.value] ?? 0)) - selected.value,
)
const columnGain = computed(
  () => selected.value - Math.min(...(matrix.value[rowPick.value] ?? [0])),
)
const stable = computed(() => rowGain.value <= 1e-9 && columnGain.value <= 1e-9)

const frame = useSimLoop({ step, draw, interval: 1000 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '最大最小', value: String(result.value.maximin) },
  { label: '最小最大', value: String(result.value.minimax) },
  {
    label: '鞍点',
    value: result.value.saddle
      ? `${rowLabels.value[result.value.saddle.row]!} × ${columnLabels.value[result.value.saddle.column]!}`
      : '无（纯策略）',
  },
  {
    label: '选中局势',
    value: `${rowLabels.value[rowPick.value]!} × ${columnLabels.value[colPick.value]!} = ${selected.value}`,
  },
  {
    label: '混合策略概率',
    value: result.value.saddle ? '有鞍点，无需混合' : '未计算',
  },
])

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = result.value.saddle
      ? `最大最小 = 最小最大 = ${result.value.value}，对应鞍点 ${rowLabels.value[result.value.saddle.row]!} × ${columnLabels.value[result.value.saddle.column]!}。你选中的 ${rowLabels.value[rowPick.value]!} × ${columnLabels.value[colPick.value]!}：甲换行最多 ${rowGain.value > 0 ? `多拿 ${rowGain.value.toFixed(2)}` : '没有收益'}，乙换列最多 ${columnGain.value > 0 ? `少付 ${columnGain.value.toFixed(2)}` : '没有收益'}。`
      : '最大最小与最小最大不相等，纯策略没有稳定解。混合策略要先解线性规划算出概率，本页没有做这个计算，所以不给任何「各 50%」之类的数字。'
    codeLine.value = 5
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 1
    narration.value = `第 1 步：甲逐行看最坏结果：${rowLabels.value.map((label, index) => `${label} ${result.value.rowMin[index]}`).join('、')}。甲会选其中最不坏的那个，得到最大最小 ${result.value.maximin}。`
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = `第 2 步：乙逐列看最坏结果：${columnLabels.value.map((label, index) => `${label} ${result.value.columnMax[index]}`).join('、')}。乙会选其中支付最小的那个，得到最小最大 ${result.value.minimax}。`
  } else if (stepIndex.value === 3) {
    codeLine.value = 3
    narration.value = result.value.saddle
      ? `第 3 步：两个值相等，存在鞍点。鞍点必须同时是该行最小、该列最大，不能只看数值相等。`
      : `第 3 步：${result.value.maximin} ≠ ${result.value.minimax}，纯策略无鞍点。此时任何一方固定出某一招，都可能被对方针对。`
  } else {
    codeLine.value = 4
    narration.value = stable.value
      ? `第 4 步：你选中的 ${rowLabels.value[rowPick.value]!} × ${columnLabels.value[colPick.value]!} 满足「甲换行不多拿、乙换列不少付」，是一个稳定局势。`
      : `第 4 步：你选中的 ${rowLabels.value[rowPick.value]!} × ${columnLabels.value[colPick.value]!}：甲换行可多拿 ${rowGain.value.toFixed(2)}，乙换列可少付 ${columnGain.value.toFixed(2)}，双方都还有单方面改进的动力，不是鞍点。`
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  rowPick.value = 0
  colPick.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '支付矩阵里，一名学生选行（甲）、另一名学生选列（乙）。先按最坏情形各挑一条策略，再核对两个最坏值是否相等；点任意格子可检查双方是否还想单独改变。'
  frame.drawNow()
}

watch(preset, reset)
watch([rowPick, colPick], () => frame.drawNow())

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

function geometry(): { left: number; top: number; cellWidth: number; cellHeight: number } {
  const stage = size()
  return {
    left: 58,
    top: 46,
    cellWidth: Math.max(34, Math.min(96, (stage.width - 58 - 40 - 6) / Math.max(1, columns.value))),
    cellHeight: Math.max(28, Math.min(66, (stage.height - 46 - 24 - 70) / Math.max(1, rows.value))),
  }
}

function pickCell(event: PointerEvent): void {
  const element = event.currentTarget as HTMLCanvasElement | null
  if (!element) return
  const rect = element.getBoundingClientRect()
  const { left, top, cellWidth, cellHeight } = geometry()
  const column = Math.floor((event.clientX - rect.left - left) / cellWidth)
  const row = Math.floor((event.clientY - rect.top - top) / cellHeight)
  if (row < 0 || column < 0 || row >= rows.value || column >= columns.value) return
  rowPick.value = row
  colPick.value = column
  narration.value = `选中 ${rowLabels.value[row]!} × ${columnLabels.value[column]!} = ${matrix.value[row]![column]!}。本行最坏 ${result.value.rowMin[row]!}，本列最坏 ${result.value.columnMax[column]!}；${stable.value ? '双方都不想单独偏离。' : `甲换行可多拿 ${rowGain.value.toFixed(2)}，乙换列可少付 ${columnGain.value.toFixed(2)}。`}`
  frame.drawNow()
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const { left, top, cellWidth: cellWidth, cellHeight } = geometry()
  const matrixWidth = columns.value * cellWidth
  const matrixHeight = rows.value * cellHeight
  const rightX = left + matrixWidth + 6
  const bottomY = top + matrixHeight + 6

  ctx.font = '11px system-ui, sans-serif'
  ctx.fillStyle = palette.muted
  ctx.fillText('甲 ╲ 乙', 10, top - 16)
  columnLabels.value.forEach((label, column) => {
    ctx.textAlign = 'center'
    ctx.fillStyle = column === colPick.value ? palette.brand : palette.muted
    ctx.font = `${column === colPick.value ? '600 ' : ''}11px system-ui, sans-serif`
    ctx.fillText(label, left + column * cellWidth + cellWidth / 2, top - 14)
  })
  rowLabels.value.forEach((label, row) => {
    ctx.textAlign = 'right'
    ctx.fillStyle = row === rowPick.value ? palette.brand : palette.muted
    ctx.font = `${row === rowPick.value ? '600 ' : ''}11px system-ui, sans-serif`
    ctx.fillText(label, left - 10, top + row * cellHeight + cellHeight / 2 + 4)
  })
  ctx.textAlign = 'left'
  ctx.font = '11px system-ui, sans-serif'

  // 选中行列的底色，帮助把「边际最坏值」和格子对应起来
  ctx.fillStyle = palette.brand
  ctx.globalAlpha = 0.06
  ctx.fillRect(left, top + rowPick.value * cellHeight, matrixWidth + 34, cellHeight)
  ctx.fillRect(left + colPick.value * cellWidth, top, cellWidth, matrixHeight)
  ctx.globalAlpha = 1

  for (let row = 0; row < rows.value; row++) {
    for (let column = 0; column < columns.value; column++) {
      const x = left + column * cellWidth
      const y = top + row * cellHeight
      const value = matrix.value[row]![column]!
      const isSaddle =
        stepIndex.value >= 3 &&
        result.value.saddle?.row === row &&
        result.value.saddle?.column === column
      const isRowMin = stepIndex.value >= 1 && result.value.rowMin[row] === value
      const isColumnMax = stepIndex.value >= 2 && result.value.columnMax[column] === value
      const isPicked = row === rowPick.value && column === colPick.value

      ctx.fillStyle = isSaddle ? palette.win : palette.paper
      ctx.globalAlpha = isSaddle ? 0.16 : 1
      ctx.fillRect(x, y, cellWidth - 1, cellHeight - 1)
      ctx.globalAlpha = 1
      ctx.strokeStyle = isPicked ? palette.brand : palette.line
      ctx.lineWidth = isPicked ? 2.2 : 1
      ctx.strokeRect(x, y, cellWidth - 1, cellHeight - 1)

      ctx.font = '15px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = palette.ink
      ctx.fillText(String(value), x + cellWidth / 2, y + cellHeight / 2 + 5)
      ctx.textAlign = 'left'
      ctx.font = '11px system-ui, sans-serif'

      if (isRowMin) {
        ctx.fillStyle = palette.brand
        ctx.beginPath()
        ctx.arc(x + 8, y + 8, 2.4, 0, Math.PI * 2)
        ctx.fill()
      }
      if (isColumnMax) {
        ctx.fillStyle = palette.danger
        ctx.beginPath()
        ctx.arc(x + cellWidth - 9, y + 8, 2.4, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  // 右侧行最小、下方列最大：先按最坏情形挑策略，再逐列比较
  if (stepIndex.value >= 1) {
    ctx.fillStyle = palette.muted
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText('行最小（甲的最坏）', rightX, top - 8)
    result.value.rowMin.forEach((value, row) => {
      const best = value === result.value.maximin
      ctx.fillStyle = best ? palette.brand : palette.subtle
      ctx.font = `${best ? '600 ' : ''}10px system-ui, sans-serif`
      ctx.fillText(String(value), rightX, top + row * cellHeight + cellHeight / 2 + 3)
    })
  } else {
    ctx.fillStyle = palette.subtle
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText('单步：先算每行最小', rightX, top - 8)
  }
  if (stepIndex.value >= 2) {
    ctx.fillStyle = palette.muted
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText('列最大（乙的最坏）', left, bottomY + 12)
    result.value.columnMax.forEach((value, column) => {
      const best = value === result.value.minimax
      ctx.fillStyle = best ? palette.danger : palette.subtle
      ctx.font = `${best ? '600 ' : ''}10px system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.fillText(String(value), left + column * cellWidth + cellWidth / 2, bottomY + 12)
      ctx.textAlign = 'left'
    })
  } else {
    ctx.fillStyle = palette.subtle
    ctx.font = '9px system-ui, sans-serif'
    ctx.fillText('单步：再算每列最大', left, bottomY + 12)
  }

  if (stepIndex.value >= 2) {
    ctx.fillStyle = palette.ink
    ctx.font = '10px system-ui, sans-serif'
    ctx.fillText(
      `maximin ${result.value.maximin} · minimax ${result.value.minimax}`,
      left,
      bottomY + 28,
    )
  }

  ctx.fillStyle = palette.subtle
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText('点击格子选择局势', left, bottomY + 44)
  ctx.fillStyle = palette.brand
  ctx.fillText('● 行最小', left + 92, bottomY + 44)
  ctx.fillStyle = palette.danger
  ctx.fillText('● 列最大', left + 136, bottomY + 44)

  if (stepIndex.value >= 3) {
    if (result.value.saddle) {
      ctx.fillStyle = palette.win
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText('绿格：鞍点（行最小且列最大）', left, bottomY + 60)
    } else {
      ctx.fillStyle = palette.danger
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText('纯策略无鞍点；混合策略需解 LP，本页不输出概率', left, bottomY + 60)
    }
  }
}
</script>

<template>
  <VizFrame
    title="对策论 · 最大最小与鞍点"
    subtitle="一名学生选行、另一名选列；先看行最小，再看列最大，最后判断鞍点"
    stage-label="矩阵对策鞍点动画"
    :narration="narration"
    :pseudocode="[
      '输入支付矩阵 A（甲行、乙列）',
      'rowMin[i] ← min_j A[i][j]',
      'columnMax[j] ← max_i A[i][j]',
      'maximin ← max_i rowMin[i]；minimax ← min_j columnMax[j]',
      'if maximin = minimax: 鞍点，值 = maximin',
      '否则纯策略无解；混合策略需另行求解',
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
        class="h-[330px] w-full cursor-crosshair sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="矩阵对策动画：支付矩阵右侧标出每行最小值、下方标出每列最大值，点击格子查看双方是否还有单方面改进空间。"
        @pointerdown="pickCell"
      />

      <div class="mt-2 grid gap-1 rounded border border-line bg-paper-2 px-3 py-2 text-[11px] leading-relaxed text-ink-muted sm:grid-cols-3">
        <p>
          甲选 {{ rowLabels[rowPick] }}：本行最坏
          <span class="num text-ink">{{ rowWorst }}</span>；最大最小 <span class="num text-ink">{{ result.maximin }}</span>
        </p>
        <p>
          乙选 {{ columnLabels[colPick] }}：本列最坏
          <span class="num text-ink">{{ columnWorst }}</span>；最小最大 <span class="num text-ink">{{ result.minimax }}</span>
        </p>
        <p>
          单方面偏离：甲 {{ rowGain > 0 ? `+${rowGain.toFixed(2)}` : '无收益' }}，乙
          {{ columnGain > 0 ? `−${columnGain.toFixed(2)}` : '无收益' }}
        </p>
      </div>
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-brand" /> 行最小值</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-full bg-danger" /> 列最大值</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 bg-win" /> 鞍点</span>
      <span>选中格子用蓝色边框标出</span>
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
      <div>
        <p class="text-[11px] text-ink-subtle">甲的行策略</p>
        <div class="mt-1 grid grid-cols-3 gap-1">
          <button
            v-for="(label, index) in rowLabels"
            :key="label"
            type="button"
            class="min-h-9 rounded border px-1 text-[11px] transition-colors"
            :class="rowPick === index ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
            @click="rowPick = index"
          >
            {{ label }}
          </button>
        </div>
      </div>
      <div>
        <p class="text-[11px] text-ink-subtle">乙的列策略</p>
        <div class="mt-1 grid grid-cols-3 gap-1">
          <button
            v-for="(label, index) in columnLabels"
            :key="label"
            type="button"
            class="min-h-9 rounded border px-1 text-[11px] transition-colors"
            :class="colPick === index ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
            @click="colPick = index"
          >
            {{ label }}
          </button>
        </div>
      </div>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        「无鞍点」是猜硬币矩阵：纯策略下没有稳定解。混合策略概率要解线性规划，这里不算，也不猜。
      </p>
    </template>
  </VizFrame>
</template>
