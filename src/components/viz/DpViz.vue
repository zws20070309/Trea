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
const intro =
  '五件物品、容量 10。动态规划把「前 i 件物品、容量 w」拆成格子；每格只需要上一行和左上方的格子，不重复计算。格子里先标出这一格是「选」还是「不选」。'
const narration = ref(intro)

type GuessChoice = '选' | '不选'
const GUESS_CHOICES: GuessChoice[] = ['选', '不选']

interface GuessResult {
  guess: GuessChoice
  actual: GuessChoice
  correct: boolean
  tie: boolean
}

/** 点选的单元格；点已填好的格子会点亮它的两个前驱并回溯 */
const selectedCell = ref<{ row: number; column: number } | null>(null)
/** 「先猜」的格子与猜测：只允许猜下一行，填完这一行才揭晓 */
const guessCell = ref<{ row: number; column: number } | null>(null)
const guesses = ref<Record<string, GuessChoice>>({})
const guessResults = ref<Record<string, GuessResult>>({})

const result = computed(() => knapsack(sampleItems, capacity.value))
const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

interface CellFacts {
  row: number
  column: number
  item: { name: string; weight: number; value: number }
  skipValue: number
  /** 放这件物品时的候选值；装不下时为 null */
  takeValue: number | null
  takeBase: number
  best: number
  decision: '选' | '不选' | '平局'
}

/** 单格事实：表格值、两种取法与决定；猜测揭晓与选中回溯共用同一套计算 */
function describeCell(row: number, column: number): CellFacts | null {
  if (row < 1 || row > sampleItems.length || column < 0 || column > capacity.value) return null
  const item = sampleItems[row - 1]!
  const skipValue = result.value.table[row - 1]![column]!
  const fits = item.weight <= column
  const takeBase = fits ? result.value.table[row - 1]![column - item.weight]! : 0
  const takeValue = fits ? takeBase + item.value : null
  const best = result.value.table[row]![column]!
  const decision: CellFacts['decision'] =
    takeValue === null
      ? '不选'
      : Math.abs(takeValue - skipValue) < 1e-9
        ? '平局'
        : takeValue > skipValue
          ? '选'
          : '不选'
  return { row, column, item, skipValue, takeValue, takeBase, best, decision }
}

interface CellInfo extends CellFacts {
  path: { row: number; column: number }[]
  chosen: number[]
}

const cellInfo = computed<CellInfo | null>(() => {
  const cell = selectedCell.value
  if (!cell) return null
  const facts = describeCell(cell.row, cell.column)
  if (!facts) return null
  // 未填的行只用于「先猜」，不提前泄露答案
  if (cell.row > Math.min(stepIndex.value, sampleItems.length)) return null
  const { row, column } = facts

  // 从这个格子本身开始回溯，而不是从右下角
  const path: { row: number; column: number }[] = []
  const chosen: number[] = []
  let weight = column
  for (let index = row; index > 0; index--) {
    path.push({ row: index, column: weight })
    if (result.value.table[index]![weight]! !== result.value.table[index - 1]![weight]!) {
      chosen.push(index - 1)
      weight -= sampleItems[index - 1]!.weight
    }
    if (weight < 0) break
  }
  path.push({ row: 0, column: weight })
  chosen.reverse()
  return { ...facts, path, chosen }
})

const guessPrompt = computed(() => {
  const cell = guessCell.value
  if (!cell) return null
  const facts = describeCell(cell.row, cell.column)
  if (!facts) return null
  const key = `${cell.row}-${cell.column}`
  return { ...facts, key, guess: guesses.value[key] ?? null, result: guessResults.value[key] ?? null }
})

const guessStats = computed(() => {
  const values = Object.values(guessResults.value)
  return { total: values.length, correct: values.filter((item) => item.correct).length }
})

/** 填完一行后揭晓这一行所有猜测；平局时选/不选都算对，并列解释见旁白 */
function resolveGuesses(row: number): void {
  const next = { ...guessResults.value }
  let changed = false
  for (const [key, guess] of Object.entries(guesses.value)) {
    const [guessRow, guessColumn] = key.split('-').map(Number)
    if (guessRow !== row) continue
    const facts = describeCell(row, guessColumn ?? 0)
    if (!facts) continue
    const actual: GuessChoice = facts.decision === '选' ? '选' : '不选'
    next[key] = {
      guess,
      actual,
      correct: facts.decision === '平局' ? true : guess === actual,
      tie: facts.decision === '平局',
    }
    changed = true
  }
  if (changed) guessResults.value = next
  if (guessCell.value && guessCell.value.row <= row) guessCell.value = null
}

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

const chosenWeight = computed(() =>
  result.value.chosen.reduce((sum, index) => sum + sampleItems[index]!.weight, 0),
)
const chosenValue = computed(() =>
  result.value.chosen.reduce((sum, index) => sum + sampleItems[index]!.value, 0),
)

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
  {
    label: '所选总重',
    value: stepIndex.value > sampleItems.length ? `${chosenWeight.value} / ${capacity.value}` : '—',
  },
  {
    label: '价值核对',
    value:
      stepIndex.value > sampleItems.length
        ? `${chosenValue.value} = ${result.value.best} ${chosenValue.value === result.value.best ? '✓' : '✗'}`
        : '—',
  },
  {
    label: '先猜命中',
    value: guessStats.value.total ? `${guessStats.value.correct} / ${guessStats.value.total}` : '—',
  },
])

function guessResultText(key: string, item: GuessResult): string {
  const [row, column] = key.split('-')
  return `dp[${row}][${column}] 猜「${item.guess}」→ 实际「${item.actual}」${
    item.tie ? '（平局，两种取法都最优）' : item.correct ? ' ✓' : ' ✗'
  }`
}

function step(): boolean {
  if (stepIndex.value > sampleItems.length) {
    narration.value = `回溯完成：选择 ${result.value.chosen.map((index) => sampleItems[index]!.name).join('、')}，总重 ${chosenWeight.value} ≤ ${capacity.value}，总价值 ${chosenValue.value} = dp[${sampleItems.length}][${capacity.value}] = ${result.value.best}。点任意一个已填格，可以单独回溯到这一格。${
      guessStats.value.total ? ` 先猜共 ${guessStats.value.total} 格，命中 ${guessStats.value.correct} 格。` : ''
    }`
    codeLine.value = 7
    return false
  }
  stepIndex.value++
  if (stepIndex.value <= sampleItems.length) {
    resolveGuesses(stepIndex.value)
    codeLine.value = 5
    const item = sampleItems[stepIndex.value - 1]!
    const rowResults = Object.entries(guessResults.value).filter(([key]) =>
      key.startsWith(`${stepIndex.value}-`),
    )
    const guessed = rowResults.length
      ? ` 本行揭晓：${rowResults.map(([key, value]) => guessResultText(key, value)).join('；')}。`
      : ''
    narration.value = `第 ${stepIndex.value} 行：考虑「${item.name}」（重量 ${item.weight}，价值 ${item.value}）。对每个容量 w，先看「不放」的上一行值，再看「放」的 dp[i−1][w−wᵢ]+vᵢ；格子里标 ↖ 表示这一格选了它，↑ 表示没选，= 表示两种取法同值。${guessed}`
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
  selectedCell.value = null
  guessCell.value = null
  guesses.value = {}
  guessResults.value = {}
  done.value = false
  narration.value = intro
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

const layout = { originX: 0, originY: 0, cellW: 0, cellH: 0, rows: 0, columns: 0 }

function onPointerDown(event: PointerEvent): void {
  if (layout.cellW <= 0 || layout.cellH <= 0) return
  const rect = (event.currentTarget as HTMLCanvasElement).getBoundingClientRect()
  const x = event.clientX - rect.left
  const y = event.clientY - rect.top
  const column = Math.floor((x - layout.originX) / layout.cellW)
  const row = Math.floor((y - layout.originY) / layout.cellH)
  if (row < 1 || row >= layout.rows || column < 0 || column >= layout.columns) return
  const filledRows = Math.min(stepIndex.value, sampleItems.length)
  if (row > filledRows) {
    if (row === filledRows + 1) {
      // 下一行还没填：只开「先猜」，不提前显示答案
      guessCell.value = { row, column }
      selectedCell.value = null
      const item = sampleItems[row - 1]!
      narration.value = `第 ${row} 行还没填。先猜：dp[${row}][${column}] 面对「${item.name}」（重量 ${item.weight}、价值 ${item.value}、当前容量 ${column}），会选它还是不选？填完这一行自动揭晓。`
      frame.drawNow()
    } else {
      narration.value = `第 ${row} 行还没填到，先单步把前面的行算出来；只能猜下一行。`
    }
    return
  }
  selectedCell.value = { row, column }
  guessCell.value = null
  const info = cellInfo.value
  if (!info) return
  narration.value =
    info.decision === '不选'
      ? `dp[${info.row}][${info.column}]：不放得 ${info.skipValue}；${info.takeValue === null ? `容量 ${info.column} 装不下「${info.item.name}」` : `放「${info.item.name}」得 ${info.takeBase} + ${info.item.value} = ${info.takeValue}`}，取 ${info.best}，所以这一格不选它。`
      : info.decision === '平局'
        ? `dp[${info.row}][${info.column}]：不放与放都得 ${info.best}，两种取法同值，说明存在多个最优物品组合。`
        : `dp[${info.row}][${info.column}]：不放得 ${info.skipValue}，放「${info.item.name}」得 ${info.takeBase} + ${info.item.value} = ${info.takeValue}，取 ${info.best}，所以这一格选了它。`
  frame.drawNow()
}

/** 记录一次猜测；同一格可以改，填行后以最后一次为准 */
function makeGuess(choice: GuessChoice): void {
  const cell = guessCell.value
  if (!cell) return
  if (cell.row <= Math.min(stepIndex.value, sampleItems.length)) return
  const key = `${cell.row}-${cell.column}`
  guesses.value = { ...guesses.value, [key]: choice }
  narration.value = `已记下：dp[${cell.row}][${cell.column}] 猜「${choice}」。这一行填完后揭晓；若两种取法同值，选或不选都算对。`
  frame.drawNow()
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const rows = sampleItems.length + 1
  const columns = capacity.value + 1
  const originX = 118
  const originY = 58
  const cellW = Math.min(46, (stage.width - originX - 28) / columns)
  const cellH = Math.min(42, (stage.height - originY - 52) / rows)
  layout.originX = originX
  layout.originY = originY
  layout.cellW = cellW
  layout.cellH = cellH
  layout.rows = rows
  layout.columns = columns

  ctx.font = '10px system-ui, sans-serif'
  ctx.fillStyle = palette.subtle
  ctx.textAlign = 'center'
  for (let column = 0; column < columns; column++) {
    ctx.fillText(String(column), originX + column * cellW + cellW / 2, originY - 10)
  }
  ctx.fillText('容量 w', originX + (columns * cellW) / 2, originY - 28)
  ctx.textAlign = 'right'
  ctx.fillText('无物品', originX - 10, originY + cellH / 2 + 3)
  ctx.font = '9px system-ui, sans-serif'
  sampleItems.forEach((item, index) => {
    ctx.fillText(
      `${item.name} ${item.weight}/${item.value}`,
      originX - 10,
      originY + (index + 1) * cellH + cellH / 2 + 3,
    )
  })
  ctx.textAlign = 'left'

  const info = cellInfo.value
  const pathKeys = new Set(info ? info.path.map((cell) => `${cell.row}-${cell.column}`) : [])
  const filledRows = Math.min(stepIndex.value, sampleItems.length)

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = originX + column * cellW
      const y = originY + row * cellH
      const filled = row === 0 || row <= filledRows
      const isCurrentRow = row === stepIndex.value && row > 0
      const key = `${row}-${column}`
      const isTrace = stepIndex.value > sampleItems.length && tracebackCells.value.has(key)
      const isSelected = info !== null && info.row === row && info.column === column
      const isPath = pathKeys.has(key) && !isSelected
      const isGuess = guessCell.value !== null && guessCell.value.row === row && guessCell.value.column === column
      const guess = guesses.value[key]
      const guessResult = guessResults.value[key]

      ctx.fillStyle = isSelected || isGuess
        ? palette.paper3
        : isPath
          ? palette.win
          : isTrace
            ? palette.win
            : isCurrentRow
              ? palette.paper3
              : palette.paper
      ctx.fillRect(x, y, cellW - 1, cellH - 1)
      ctx.strokeStyle = isSelected || isGuess ? palette.brand : isTrace || isPath ? palette.win : palette.line
      ctx.lineWidth = isSelected || isGuess ? 2 : isTrace || isPath ? 1.6 : 1
      ctx.strokeRect(x, y, cellW - 1, cellH - 1)

      if (filled) {
        ctx.fillStyle = isTrace || isPath ? palette.paper : palette.ink
        ctx.font = '10px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(String(result.value.table[row]![column]!), x + cellW / 2 - 0.5, y + cellH / 2 + 3)
        ctx.textAlign = 'left'

        if (row > 0) {
          // 每格标出这一格是「选」（来自左上）还是「不选」（来自上方）
          const item = sampleItems[row - 1]!
          const skipValue = result.value.table[row - 1]![column]!
          const fits = item.weight <= column
          const takeValue = fits ? result.value.table[row - 1]![column - item.weight]! + item.value : null
          ctx.font = '8px system-ui, sans-serif'
          if (!fits) {
            ctx.fillStyle = palette.subtle
            ctx.fillText('↑', x + 1.5, y + 8)
          } else if (Math.abs(takeValue! - skipValue) < 1e-9) {
            ctx.fillStyle = palette.danger
            ctx.fillText('=', x + 2, y + 8)
          } else if (takeValue! > skipValue) {
            ctx.fillStyle = palette.series[2]!
            ctx.fillText('↖', x + 1.5, y + 8)
          } else {
            ctx.fillStyle = palette.subtle
            ctx.fillText('↑', x + 1.5, y + 8)
          }
        }

        if (guessResult) {
          ctx.font = '9px system-ui, sans-serif'
          ctx.textAlign = 'right'
          ctx.fillStyle = guessResult.correct ? palette.win : palette.danger
          ctx.fillText(guessResult.correct ? '✓' : '✗', x + cellW - 3, y + 9)
          ctx.textAlign = 'left'
        }
      } else {
        ctx.fillStyle = palette.line
        ctx.fillRect(x + 4, y + cellH / 2 - 0.5, cellW - 9, 1)
        if (guess) {
          ctx.fillStyle = palette.brand
          ctx.font = '9px system-ui, sans-serif'
          ctx.fillText('?', x + 2, y + 9)
          ctx.textAlign = 'right'
          ctx.fillText(guess, x + cellW - 3, y + cellH - 4)
          ctx.textAlign = 'left'
        }
      }
    }
  }

  // 选中格的两个前驱：上方与左上方
  if (info) {
    const target = {
      x: originX + info.column * cellW + cellW / 2,
      y: originY + info.row * cellH + cellH / 2,
    }
    const predecessors: { row: number; column: number }[] = [
      { row: info.row - 1, column: info.column },
    ]
    if (info.takeValue !== null) {
      predecessors.push({ row: info.row - 1, column: info.column - info.item.weight })
    }
    for (const predecessor of predecessors) {
      const from = {
        x: originX + predecessor.column * cellW + cellW / 2,
        y: originY + predecessor.row * cellH + cellH / 2,
      }
      ctx.beginPath()
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(target.x, target.y)
      ctx.strokeStyle = palette.brand
      ctx.lineWidth = 1.6
      ctx.setLineDash([3, 2])
      ctx.stroke()
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.arc(from.x, from.y, 3.4, 0, Math.PI * 2)
      ctx.strokeStyle = palette.brand
      ctx.lineWidth = 1.4
      ctx.stroke()
    }
  }

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(
    stepIndex.value > sampleItems.length
      ? '回溯路径（绿色格）；点任意已填格可单独回溯'
      : `正在填第 ${Math.min(stepIndex.value, sampleItems.length)} 行`,
    24,
    22,
  )
  ctx.fillStyle = palette.subtle
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(
    `dp[i][w] = max(不放, 放) · dp[${sampleItems.length}][${capacity.value}] = ${result.value.best}`,
    24,
    stage.height - 18,
  )
}
</script>

<template>
  <VizFrame
    title="动态规划 · 0-1 背包的表格"
    subtitle="每行一件物品，每列一个容量；格内 ↖ 表示选这件、↑ 表示不选、= 表示两种取法同值。点已填格可点亮两个前驱并回溯；点下一行可先猜选/不选"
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
        class="h-[330px] w-full cursor-pointer sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="0-1 背包动态规划表格动画：逐行填入最大价值，格内标出选或不选；点击格子会点亮两个前驱并沿回溯路径标出所选物品。"
        @pointerdown="onPointerDown"
      />

      <div class="mt-3 rounded border border-line bg-paper-2 px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
        <p class="text-xs font-medium text-ink">
          {{ guessPrompt
            ? `先猜 dp[${guessPrompt.row}][${guessPrompt.column}]`
            : cellInfo
              ? `单元格 dp[${cellInfo.row}][${cellInfo.column}]`
              : '选一个格子看它是怎么来的' }}
        </p>
        <div v-if="guessPrompt" class="mt-1 rounded border border-brand/40 bg-paper px-2 py-1">
          <p>
            面对「{{ guessPrompt.item.name }}」（重量 {{ guessPrompt.item.weight }}、价值 {{ guessPrompt.item.value }}、当前容量 {{ guessPrompt.column }}），
            这一格会选它还是不选？填完第 {{ guessPrompt.row }} 行后揭晓。
          </p>
          <div class="mt-1 flex flex-wrap gap-1">
            <button
              v-for="choice in GUESS_CHOICES"
              :key="choice"
              type="button"
              class="inline-flex min-h-9 items-center rounded border px-2 text-xs transition-colors duration-150"
              :class="
                guessPrompt.guess === choice
                  ? 'border-brand bg-brand-soft font-medium text-brand'
                  : 'border-line-strong text-ink hover:bg-paper-3'
              "
              @click="makeGuess(choice)"
            >
              {{ choice === '选' ? '猜：选它' : '猜：不选' }}
            </button>
          </div>
          <p v-if="guessPrompt.guess" class="mt-1 text-brand">
            已记下「{{ guessPrompt.guess }}」；填行后格子里会出现 ✓ 或 ✗。平局时两种取法都算对。
          </p>
        </div>
        <template v-if="cellInfo">
          <p class="num mt-1">
            不选：dp[{{ cellInfo.row - 1 }}][{{ cellInfo.column }}] = {{ cellInfo.skipValue }}；
            选「{{ cellInfo.item.name }}」：
            <template v-if="cellInfo.takeValue === null">容量 {{ cellInfo.column }} &lt; 重量 {{ cellInfo.item.weight }}，装不下</template>
            <template v-else>
              dp[{{ cellInfo.row - 1 }}][{{ cellInfo.column - cellInfo.item.weight }}] + {{ cellInfo.item.value }}
              = {{ cellInfo.takeBase }} + {{ cellInfo.item.value }} = {{ cellInfo.takeValue }}
            </template>
          </p>
          <p class="mt-1">
            结论：max = <span class="num">{{ cellInfo.best }}</span>，这一格
            <span :class="cellInfo.decision === '选' ? 'text-brand' : ''">{{ cellInfo.decision }}</span>
            <span v-if="cellInfo.decision === '平局'">：两种取法同值，说明最优物品组合可能不止一组</span>
          </p>
          <p class="mt-1">
            从这一格回溯：{{ cellInfo.chosen.length ? cellInfo.chosen.map((index) => sampleItems[index]!.name).join('、') : '什么都不选' }}；
            总重
            <span class="num">{{ cellInfo.chosen.reduce((sum, index) => sum + sampleItems[index]!.weight, 0) }}</span>
            ≤ {{ cellInfo.column }}，价值合计
            <span class="num">{{ cellInfo.chosen.reduce((sum, index) => sum + sampleItems[index]!.value, 0) }}</span>
            = {{ cellInfo.best }}
          </p>
        </template>
        <p v-else-if="!guessPrompt" class="mt-1 text-ink-subtle">
          单步填表后点任意已填格：虚线箭头指向「不放」与「放」两个前驱，绿色格是这一格的回溯路径；也可以先点下一行的格子做一次猜测。
        </p>
        <div v-if="Object.keys(guessResults).length" class="mt-2 rounded border border-line bg-paper px-2 py-1">
          <p class="text-ink">已揭晓的猜测（{{ guessStats.correct }} / {{ guessStats.total }}）</p>
          <p
            v-for="(item, key) in guessResults"
            :key="key"
            class="num mt-0.5"
            :class="item.correct ? 'text-win' : 'text-danger'"
          >
            {{ guessResultText(key, item) }}
          </p>
        </div>
        <p class="num mt-1">
          右下角核对：所选物品 {{ result.chosen.map((index) => sampleItems[index]!.name).join('、') }}，
          总重 {{ chosenWeight }} ≤ {{ capacity }}，总价值 {{ chosenValue }} = dp[{{ sampleItems.length }}][{{ capacity }}] = {{ result.best }}
          <span v-if="chosenValue === result.best && chosenWeight <= capacity" class="text-win">✓</span>
        </p>
      </div>
    </template>

    <template #legend>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 border border-line bg-paper-3" /> 当前行</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 bg-win" /> 回溯格</span>
      <span class="flex items-center gap-1.5"><span class="inline-block h-2 w-2 border-2 border-brand" /> 选中格 / 前驱 / 待猜格</span>
      <span>↖ 选 · ↑ 不选 · = 平局 · ? 已猜 · ✓/✗ 揭晓</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>背包容量 W</span><span class="num">{{ capacity }}</span>
        </span>
        <input v-model.number="capacity" type="range" min="6" max="12" step="1" class="mt-1 w-full accent-brand" />
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        物品固定为帐篷 2/3、水 3/4、食物 4/5、相机 5/6、药品 1/2（重量/价值）。容量越大，需要填的格子越多——这就是 O(nW) 的来源。
        先点下一行的任意格，再选「猜：选它 / 不选」，单步填完这一行后格子里会标出 ✓ 或 ✗。
      </p>
    </template>
  </VizFrame>
</template>
