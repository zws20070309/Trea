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

const matrix = computed(() => {
  const base = weights.map((rowWeight) =>
    weights.map((columnWeight) => rowWeight / columnWeight),
  )
  base[0]![1] = pair.value
  base[1]![0] = 1 / pair.value
  return base
})

const result = computed(() => ahpWeights(matrix.value))

/** 冲突三角：当前编辑的 a_ij 与另外两格 a_ik、a_jk 必须满足 a_ij ≈ a_ik / a_jk */
const trianglePair = ref<[number, number]>([0, 1])
const triangleThird = ref(2)
const thirdOptions = computed(() =>
  criteria
    .map((label, index) => ({ label, index }))
    .filter((item) => !trianglePair.value.includes(item.index)),
)
const triangle = computed<[number, number, number]>(() => {
  const third = trianglePair.value.includes(triangleThird.value)
    ? thirdOptions.value[0]!.index
    : triangleThird.value
  return [trianglePair.value[0], trianglePair.value[1], third]
})
const conflict = computed(() => {
  const [i, j, k] = triangle.value
  const entered = matrix.value[i]![j]!
  const implied = matrix.value[i]![k]! / Math.max(1e-12, matrix.value[j]![k]!)
  const factor = entered / Math.max(1e-12, implied)
  return {
    entered,
    implied,
    factor,
    severe: Math.abs(Math.log(Math.max(1e-12, factor))) > Math.log(1.5),
  }
})

function intro(): string {
  const [i, j, k] = triangle.value
  return `四个准则两两比较。拖动滑块改变「价格相对距离」的重要性；当前三角 ${criteria[i]}·${criteria[j]}·${criteria[k]} 的三格要求 a=${conflict.value.entered.toFixed(2)} ≈ ${conflict.value.implied.toFixed(2)}，实际相差 ${conflict.value.factor.toFixed(2)} 倍。点矩阵格子可切换要检查的三角。`
}

const narration = ref(intro())

const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => [
  { label: '最大权重', value: `${(Math.max(...result.value.weights) * 100).toFixed(1)}%` },
  { label: 'λmax', value: result.value.lambdaMax.toFixed(4) },
  { label: 'CI', value: result.value.ci.toFixed(4) },
  { label: 'CR / 阈值', value: `${result.value.cr.toFixed(4)} / 0.1000` },
  { label: '三角冲突', value: `${conflict.value.factor.toFixed(2)}×` },
  {
    label: 'RI（按阶数）',
    value: Number.isFinite(result.value.ri) ? result.value.ri.toFixed(2) : '该阶数无 RI',
  },
])

function step(): boolean {
  if (stepIndex.value >= 3) {
    narration.value = `计算完成。权重从高到低：${criteria
      .map((label, index) => ({ label, value: result.value.weights[index]! }))
      .sort((a, b) => b.value - a.value)
      .map((item) => `${item.label} ${(item.value * 100).toFixed(1)}%`)
      .join('，')}。CR=${result.value.cr.toFixed(4)}（4 阶查表 RI=${Number.isFinite(result.value.ri) ? result.value.ri.toFixed(2) : '—'}），${result.value.cr < 0.1 ? '小于 0.1000，通过一致性检验' : '不小于 0.1000，建议调整判断'}。${criteria[triangle.value[0]]}·${criteria[triangle.value[1]]}·${criteria[triangle.value[2]]} 三角：a=${conflict.value.entered.toFixed(2)}，另两格推得 ${conflict.value.implied.toFixed(2)}（相差 ${conflict.value.factor.toFixed(2)} 倍）；三角越不自洽，CR 越大。`
    codeLine.value = 8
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
    codeLine.value = 6
    narration.value = `第 3 步：用 Aw 与 w 的逐项比值估计 λmax=${result.value.lambdaMax.toFixed(4)}，CI=${result.value.ci.toFixed(4)}；4 阶查表 RI=0.90，CR=CI/RI=${result.value.cr.toFixed(4)}。${result.value.cr < 0.1 ? 'CR 小于 0.1，一致性可以接受。' : 'CR 不小于 0.1，这套比较需要调整。'}`
  }
  return stepIndex.value < 3
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value = intro()
  frame.drawNow()
}

watch(pair, reset)
watch([trianglePair, triangleThird], () => frame.drawNow(), { deep: true })

function toggle(): void {
  if (done.value) reset()
  frame.toggle()
}

function setSpeed(value: number): void {
  speed.value = value
}

const { bindCanvas, context, size } = useCanvasStage(draw)

function layout(): { matrixX: number; matrixY: number; sizeCell: number; compact: boolean } {
  const stage = size()
  const compact = stage.width < 560
  const sizeCell = Math.max(
    24,
    Math.min(44, (stage.height - 120) / criteria.length, compact ? (stage.width - 180) / criteria.length : 44),
  )
  return { matrixX: 24, matrixY: 58, sizeCell, compact }
}

/** 点矩阵里任意非对角格子：以 (行, 列) 为一对，另选一个准则组成冲突三角 */
function pickCell(event: PointerEvent): void {
  const element = event.currentTarget as HTMLCanvasElement | null
  if (!element) return
  const rect = element.getBoundingClientRect()
  const { matrixX, matrixY, sizeCell } = layout()
  const column = Math.floor((event.clientX - rect.left - matrixX) / sizeCell)
  const row = Math.floor((event.clientY - rect.top - matrixY) / sizeCell)
  if (row < 0 || column < 0 || row >= criteria.length || column >= criteria.length || row === column) return
  const pair: [number, number] = [Math.min(row, column), Math.max(row, column)]
  const third = [0, 1, 2, 3].find((index) => !pair.includes(index))!
  trianglePair.value = pair
  triangleThird.value = third
  narration.value = `查看 ${criteria[pair[0]]}·${criteria[pair[1]]}·${criteria[third]} 三角：a=${conflict.value.entered.toFixed(2)}，另两格推得 ${conflict.value.implied.toFixed(2)}，相差 ${conflict.value.factor.toFixed(2)} 倍。${conflict.value.severe ? '三格互相矛盾，一致性会被拖低。' : '三格基本自洽。'}`
  frame.drawNow()
}

function draw(_alpha: number): void {
  const ctx = context()
  const stage = size()
  if (!ctx || stage.width === 0) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, stage.width, stage.height)

  const shown = stepIndex.value >= 1 ? result.value.normalized : matrix.value
  const { matrixX, matrixY, sizeCell, compact } = layout()
  const accent = palette.category.evaluation
  const [triangleI, triangleJ, triangleK] = triangle.value
  const triangleCells = new Set([
    `${triangleI}-${triangleJ}`,
    `${triangleI}-${triangleK}`,
    `${triangleJ}-${triangleK}`,
  ])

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
      const inTriangle = triangleCells.has(`${rowIndex}-${columnIndex}`)
      const normalized = Math.max(0, Math.log(Math.max(1e-9, value)) / Math.log(9))
      ctx.fillStyle = palette.paper
      ctx.fillRect(x, y, sizeCell - 2, sizeCell - 2)
      ctx.globalAlpha = 0.06 + Math.min(1, normalized) * 0.3
      ctx.fillStyle = inTriangle ? palette.brand : accent
      ctx.fillRect(x, y, sizeCell - 2, sizeCell - 2)
      ctx.globalAlpha = 1
      ctx.strokeStyle = inTriangle ? palette.brand : palette.line
      ctx.lineWidth = inTriangle ? 2 : 1
      ctx.strokeRect(x, y, sizeCell - 2, sizeCell - 2)
      ctx.fillStyle = palette.ink
      ctx.font = '10px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(value >= 10 ? value.toFixed(0) : value.toFixed(2), x + sizeCell / 2 - 1, y + sizeCell / 2 + 3)
      ctx.textAlign = 'left'
    })
  })

  // 三角连线：三格在几何上围成三角形，连线说明它们必须互相自洽
  const centers = [triangleI, triangleJ, triangleK].map((index) => ({
    x: matrixX + index * sizeCell + sizeCell / 2 - 1,
    y: matrixY + index * sizeCell + sizeCell / 2 - 1,
  }))
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = conflict.value.severe ? palette.danger : palette.brand
  ctx.lineWidth = 1.4
  ctx.globalAlpha = 0.75
  ctx.beginPath()
  ctx.moveTo(centers[0]!.x, centers[0]!.y)
  ctx.lineTo(centers[1]!.x, centers[1]!.y)
  ctx.lineTo(centers[2]!.x, centers[2]!.y)
  ctx.closePath()
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.setLineDash([])

  const triangleBottom = matrixY + criteria.length * sizeCell
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillStyle = conflict.value.severe ? palette.danger : palette.win
  ctx.fillText(
    `${criteria[triangleI]}·${criteria[triangleJ]}·${criteria[triangleK]}：a=${conflict.value.entered.toFixed(2)}`,
    matrixX,
    triangleBottom + 16,
  )
  ctx.fillText(
    `另两格推得 ${conflict.value.implied.toFixed(2)} · ${conflict.value.factor.toFixed(2)} 倍${conflict.value.severe ? '（不一致）' : '（自洽）'}`,
    matrixX,
    triangleBottom + 30,
  )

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
    stepIndex.value >= 3 ? `CR=${cr.toFixed(4)} ${cr < 0.1 ? '< 0.1000 通过' : '≥ 0.1000 未通过'}` : '播放后显示（阈值 0.1000）',
    barsX,
    gaugeY + 38,
  )
}
</script>

<template>
  <VizFrame
    title="AHP · 把主观比较变成权重"
    subtitle="拖动滑块改变「价格 / 距离」；点矩阵格子可回看冲突的三格"
    stage-label="层次分析法判断矩阵与权重动画"
    :narration="narration"
    :pseudocode="[
      '构造判断矩阵 $A$（正互反）',
      '$A$ 的每一列归一化',
      '按行求和并归一化 $\\rightarrow$ 权重 $w$',
      '$\\lambda_{\\max} \\leftarrow \\operatorname{mean}\\{(Aw)_i / w_i\\}$',
      '$CI \\leftarrow (\\lambda_{\\max} - n)/(n-1)$',
      '$RI \\leftarrow$ 按阶数查表（4 阶为 0.90）',
      '$CR \\leftarrow CI / RI$',
      'if $CR < 0.1$: 通过；否则调整判断矩阵',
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
        class="h-[380px] w-full cursor-crosshair sm:h-[420px] lg:h-[460px]"
        role="img"
        aria-label="层次分析法动画：左侧是判断矩阵（第 1 步为热力图，之后为归一化矩阵），三格冲突三角用虚线连接；右侧是权重条形图与一致性比率 CR 指示条。"
        @pointerdown="pickCell"
      />
    </template>

    <template #legend>
      <span v-if="stepIndex === 0">矩阵颜色越深表示该比较越偏向「行准则更重要」</span>
      <span v-else>第 2 步起为列归一化矩阵，颜色不再编码强弱</span>
      <span>虚线三角 = 当前检查的三格：a_ij ≈ a_ik / a_jk</span>
      <span>CR 阈值 0.1000（CR ≥ 0.1000 不通过）</span>
    </template>

    <template #params>
      <label class="block text-xs">
        <span class="flex justify-between text-ink-muted">
          <span>价格 / 距离</span><span class="num">{{ pair.toFixed(1) }}</span>
        </span>
        <input v-model.number="pair" type="range" min="1" max="9" step="0.1" class="mt-1 w-full accent-brand" />
      </label>
      <label class="block text-xs">
        <span class="text-ink-muted">冲突三角的第三项</span>
        <select
          v-model.number="triangleThird"
          class="mt-1 min-h-11 w-full rounded border border-line-strong bg-paper px-2 text-xs"
        >
          <option v-for="item in thirdOptions" :key="item.index" :value="item.index">
            {{ criteria[trianglePair[0]] }}·{{ criteria[trianglePair[1]] }}·{{ item.label }}
          </option>
        </select>
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        1 表示同等重要，9 表示价格远比距离重要。改一个格子会同时改它的倒数，三角关系随之破坏：
        a₁₂ 应由 a₁₃ / a₂₃ 推得，两者差得越多，CR 越大。把滑块拖到 8.0，四阶矩阵 CR≈0.1106，
        越过 0.1000 的阈值；此时 价格·距离·面积 三角相差约 4.44 倍。
      </p>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        点矩阵里任意非对角格子，可切换到以该对准则为基础的三角，回看冲突的是哪三格。n≤2 不需要一致性检验；
        RI 按阶数查表，4 阶用 0.90，不能拿 3 阶的 0.58 或 5 阶的 1.12 来套。
      </p>
    </template>
  </VizFrame>
</template>
