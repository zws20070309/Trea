<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { knapsack, sampleItems } from '@/algorithms/dp'
import type { MetricItem } from './types'

const palette = readPalette()
const capacity = ref(10)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '五件物品、容量 10。动态规划把「前 i 件物品、容量 w」拆成格子；每格只需要上一行和左上方的格子，不重复计算。',
)

const result = computed(() => knapsack(sampleItems, capacity.value))
const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const tracebackCells = computed(() => {
  const cells = new Set<string>()
  let weight = capacity.value
  for (let row = sampleItems.length; row > 0; row--) {
    if (result.value.table[row]![weight]! !== result.value.table[row - 1]![weight]!) {
      cells.add(`${row}-${weight}`)
      weight -= sampleItems[row - 1]!.weight
      cells.add(`${row - 1}-${weight}`)
    }
  }
  return cells
})

const metrics = computed<MetricItem[]>(() => [
  { label: '容量 W', value: String(capacity.value) },
  { label: '已填行', value: `${Math.min(stepIndex.value, sampleItems.length)} / ${sampleItems.length}` },
  { label: '最大价值', value: stepIndex.value > sampleItems.length ? String(result.value.best) : '—' },
  {
    label: '已选物品',
    value:
      stepIndex.value > sampleItems.length
        ? result.value.chosen.map((index) => sampleItems[index]!.name).join('、')
        : '—',
  },
])

function step(): boolean {
  if (stepIndex.value > sampleItems.length) {
    narration.value = `回溯完成：选择 ${result.value.chosen.map((index) => sampleItems[index]!.name).join('、')}，总价值 ${result.value.best}。回溯时从右下角出发，若该格与上一行不同，说明这件物品被选中。`
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  if (stepIndex.value <= sampleItems.length) {
    codeLine.value = 5
    const item = sampleItems[stepIndex.value - 1]!
    narration.value = `第 ${stepIndex.value} 行：考虑「${item.name}」（重量 ${item.weight}，价值 ${item.value}）。对每个容量 w，取「不放」的上一行值，与「放」的 dp[i−1][w−wᵢ]+vᵢ 的较大者。`
  } else {
    codeLine.value = 6
    narration.value = '所有行已填完。现在从右下角回溯：与上一行不同，说明当前物品被选中；减去它的重量，继续往左上走。'
  }
  return stepIndex.value <= sampleItems.length + 1
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '五件物品、容量 10。动态规划把「前 i 件物品、容量 w」拆成格子；每格只需要上一行和左上方的格子，不重复计算。'
  frame.drawNow()
}

watch(capacity, reset)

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

  const rows = sampleItems.length + 1
  const columns = capacity.value + 1
  const originX = 150
  const originY = 58
  const cellW = Math.min(42, (stage.width - originX - 40) / columns)
  const cellH = Math.min(42, (stage.height - originY - 50) / rows)

  ctx.font = '10px system-ui, sans-serif'
  ctx.fillStyle = palette.subtle
  ctx.textAlign = 'center'
  for (let column = 0; column < columns; column++) {
    ctx.fillText(String(column), originX + column * cellW + cellW / 2, originY - 10)
  }
  ctx.fillText('容量 w', originX + (columns * cellW) / 2, originY - 28)
  ctx.textAlign = 'right'
  ctx.fillText('无物品', originX - 10, originY + cellH / 2 + 3)
  sampleItems.forEach((item, index) => {
    ctx.fillText(
      `${item.name} w${item.weight} v${item.value}`,
      originX - 10,
      originY + (index + 1) * cellH + cellH / 2 + 3,
    )
  })
  ctx.textAlign = 'left'

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = originX + column * cellW
      const y = originY + row * cellH
      const filled = row === 0 || row <= stepIndex.value
      const isCurrentRow = row === stepIndex.value && row > 0
      const key = `${row}-${column}`
      const isTrace = stepIndex.value > sampleItems.length && tracebackCells.value.has(key)

      ctx.fillStyle = isTrace ? palette.win : isCurrentRow ? palette.paper3 : palette.paper
      ctx.fillRect(x, y, cellW - 1, cellH - 1)
      ctx.strokeStyle = isTrace ? palette.win : palette.line
      ctx.lineWidth = isTrace ? 1.6 : 1
      ctx.strokeRect(x, y, cellW - 1, cellH - 1)

      if (filled) {
        ctx.fillStyle = isTrace ? palette.paper : palette.ink
        ctx.font = '10px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(String(result.value.table[row]![column]!), x + cellW / 2 - 0.5, y + cellH / 2 + 3)
        ctx.textAlign = 'left'
      } else {
        ctx.fillStyle = palette.line
        ctx.fillRect(x + 6, y + cellH / 2 - 0.5, cellW - 13, 1)
      }
    }
  }

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(
    stepIndex.value > sampleItems.length ? '回溯路径（绿色格）' : `正在填第 ${Math.min(stepIndex.value, sampleItems.length)} 行`,
    24,
    22,
  )
  ctx.fillStyle = palette.subtle
  ctx.fillText(
    `dp[i][w] = max(不放, 放) · 右下角 dp[${sampleItems.length}][${capacity.value}] = ${result.value.best}`,
    24,
    stage.height - 18,
  )
}
</script>

<template>
  <VizFrame
    title="动态规划 · 0-1 背包的表格"
    subtitle="每行一件物品，每列一个容量；浅灰行是当前计算，绿色格是回溯路径"
    stage-label="动态规划背包表格动画"
    :narration="narration"
    :pseudocode="[
      '$dp[0][w] \\leftarrow 0$',
      'for $i$ in $1 \\dots n$:',
      '  for $w$ in $0 \\dots W$:',
      '    $dp[i][w] \\leftarrow dp[i-1][w]$',
      '    if $w \\ge w_i$:',
      '      $dp[i][w] \\leftarrow \\max(dp[i][w],\\, dp[i-1][w-w_i] + v_i)$',
      '回溯得到选择的物品',
      '返回 $dp[n][W]$',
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
        aria-label="0-1 背包动态规划表格动画：逐行填入最大价值，最后用绿色格标出回溯路径。"
      />
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 border border-line bg-paper-3" /> 当前行</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 bg-win" /> 回溯格</span>
      <span>每格只依赖上方与左上方的格子</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>背包容量 W</span><span class="num">{{ capacity }}</span>
        </span>
        <input v-model.number="capacity" type="range" min="6" max="12" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        物品固定为帐篷、水、食物、相机、药品。容量越大，需要填的格子越多——这就是 O(nW) 的来源。
      </p>
    </template>
  </VizFrame>
</template>
