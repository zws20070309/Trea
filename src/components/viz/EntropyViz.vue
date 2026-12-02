<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import VizFrame from './VizFrame.vue'
import { readPalette } from './palette'
import { useCanvasStage } from './useCanvasStage'
import { useSimLoop } from './useSimLoop'
import { entropyWeights } from '@/algorithms/evaluation'
import type { MetricItem } from './types'

const palette = readPalette()
const indicators = ['人均 GDP', '绿化率', '通勤时间', '房价']
const samples = ['A 市', 'B 市', 'C 市', 'D 市', 'E 市', 'F 市']
const directions = [1, 1, -1, -1]
const base: number[][] = [
  [82, 61, 38, 72],
  [74, 70, 45, 58],
  [91, 52, 52, 88],
  [68, 76, 31, 49],
  [85, 64, 41, 66],
  [77, 69, 36, 55],
]

const constant = ref(false)
const stepIndex = ref(0)
const codeLine = ref(0)
const narration = ref(
  '六个城市、四个指标。熵权法只看数据本身的差异：某个指标在各城市之间越分散，它提供的区分信息越多，权重越高。',
)

const matrix = computed(() =>
  base.map((row) => {
    if (!constant.value) return [...row]
    const next = [...row]
    next[3] = 60
    return next
  }),
)
const result = computed(() => entropyWeights(matrix.value, directions))

const frame = useSimLoop({ step, draw, interval: 900 })
const { playing, speed, done } = frame

const metrics = computed<MetricItem[]>(() => {
  const weights = result.value.weights
  const maxIndex = weights.indexOf(Math.max(...weights))
  const minEntropy = Math.min(...result.value.entropies)
  return [
    { label: '最大权重', value: `${indicators[maxIndex]} ${(weights[maxIndex]! * 100).toFixed(1)}%` },
    { label: '最低熵', value: minEntropy.toFixed(3) },
    { label: '指标数', value: String(indicators.length) },
    { label: '常数指标', value: constant.value ? '第 4 列为常数' : '无' },
  ]
})

function step(): boolean {
  if (stepIndex.value >= 4) {
    narration.value = `权重计算完成：${indicators
      .map((label, index) => `${label} ${(result.value.weights[index]! * 100).toFixed(1)}%`)
      .join('，')}。权重是相对差异的度量，不是重要性判断。`
    codeLine.value = 6
    return false
  }
  stepIndex.value++
  if (stepIndex.value === 1) {
    codeLine.value = 0
    narration.value = '第 1 步：负向指标（通勤时间、房价）先取反，再对所有指标做极差归一化，把所有列压到 0–1。'
  } else if (stepIndex.value === 2) {
    codeLine.value = 2
    narration.value = '第 2 步：每个样本在每个指标下的占比 pᵢⱼ = xᵢⱼ / Σxᵢⱼ，得到一列「分布」。'
  } else if (stepIndex.value === 3) {
    codeLine.value = 3
    narration.value = `第 3 步：按 eⱼ = −k Σ p ln p 计算信息熵。熵越低，说明该列分布越不均匀、区分度越高。${constant.value ? '第 4 列被改成常数，熵为 1，权重接近 0。' : ''}`
  } else {
    codeLine.value = 5
    narration.value = '第 4 步：用差异系数 1−eⱼ 归一化得到权重。某个指标越分散，权重越高；这与「它是否重要」是两件事。'
  }
  return stepIndex.value < 4
}

function reset(): void {
  frame.pause()
  stepIndex.value = 0
  codeLine.value = 0
  done.value = false
  narration.value =
    '六个城市、四个指标。熵权法只看数据本身的差异：某个指标在各城市之间越分散，它提供的区分信息越多，权重越高。'
  frame.drawNow()
}

watch(constant, reset)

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

  const narrow = stage.width < 560
  const originX = 62
  const cellW = narrow
    ? Math.max(24, Math.min(52, (stage.width * 0.54 - originX) / indicators.length))
    : 52
  const cellH = narrow ? 34 : 38
  const originY = narrow ? 82 : 62
  const accent = palette.category.evaluation

  const shown =
    stepIndex.value === 0
      ? matrix.value
      : stepIndex.value === 1
        ? result.value.normalized
        : stepIndex.value === 2
          ? result.value.normalized.map((row) => {
              return row.map((value, column) => {
                const sum = result.value.normalized.reduce((total, item) => total + item[column]!, 0)
                return value / Math.max(1e-9, sum)
              })
            })
          : result.value.normalized

  ctx.fillStyle = palette.muted
  ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(
    stepIndex.value === 0
      ? '原始指标矩阵（+ 越大越好，− 越小越好）'
      : stepIndex.value === 2
        ? '占比矩阵 pᵢⱼ'
        : '极差归一化矩阵',
    originX,
    narrow ? 20 : 30,
  )

  indicators.forEach((label, index) => {
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    const text = `${label}${directions[index] === -1 ? ' ↓' : ' ↑'}`
    const centerX = originX + index * cellW + cellW / 2
    if (cellW < 44) {
      // 窄屏单元格变窄，表头竖排，避免相邻标签互相覆盖
      ctx.save()
      ctx.translate(centerX, originY - 8)
      ctx.rotate(-Math.PI / 2)
      ctx.textAlign = 'left'
      ctx.fillText(text, 0, 0)
      ctx.restore()
    } else {
      ctx.textAlign = 'center'
      ctx.fillText(text, centerX, originY - 10)
    }
  })
  ctx.textAlign = 'left'

  samples.forEach((label, index) => {
    ctx.fillStyle = palette.subtle
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(label, originX - 8, originY + index * cellH + cellH / 2 + 3)
  })
  ctx.textAlign = 'left'

  shown.forEach((row, rowIndex) => {
    row.forEach((value, columnIndex) => {
      const x = originX + columnIndex * cellW
      const y = originY + rowIndex * cellH
      ctx.fillStyle = palette.paper
      ctx.fillRect(x, y, cellW - 2, cellH - 2)
      ctx.globalAlpha = 0.04 + Math.min(1, Math.abs(value)) * 0.22
      ctx.fillStyle = accent
      ctx.fillRect(x, y, cellW - 2, cellH - 2)
      ctx.globalAlpha = 1
      ctx.strokeStyle = palette.line
      ctx.strokeRect(x, y, cellW - 2, cellH - 2)
      ctx.fillStyle = palette.ink
      ctx.font = '10px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(value >= 100 ? value.toFixed(0) : value.toFixed(2), x + cellW / 2 - 1, y + cellH / 2 + 3)
      ctx.textAlign = 'left'
    })
  })

  const barsX = originX + indicators.length * cellW + (narrow ? 12 : 44)
  const barsWidth = Math.max(70, Math.min(320, stage.width - barsX - 12))
  const labelWidth = narrow ? 44 : 62
  const valueWidth = narrow ? 30 : 42
  const trackX = barsX + labelWidth
  const trackWidth = Math.max(14, barsWidth - labelWidth - valueWidth)

  if (stepIndex.value >= 3) {
    ctx.fillStyle = palette.muted
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(narrow ? '熵 eⱼ' : '信息熵 eⱼ（越低越有区分度）', barsX, 30)
    indicators.forEach((label, index) => {
      const y = 48 + index * 30
      const entropy = result.value.entropies[index]!
      ctx.fillStyle = palette.subtle
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText(label, barsX, y + 9)
      ctx.fillStyle = palette.paper3
      ctx.fillRect(trackX, y, trackWidth, 8)
      ctx.fillStyle = palette.equiv
      ctx.fillRect(trackX, y, trackWidth * entropy, 8)
      ctx.fillStyle = palette.ink
      ctx.fillText(entropy.toFixed(3), trackX + trackWidth + 2, y + 9)
    })
  }

  if (stepIndex.value >= 4) {
    const top = 48 + indicators.length * 30 + 30
    ctx.fillStyle = palette.muted
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText('权重 wⱼ', barsX, top - 12)
    indicators.forEach((label, index) => {
      const y = top + index * 30
      const weight = result.value.weights[index]!
      ctx.fillStyle = palette.subtle
      ctx.font = '10px system-ui, sans-serif'
      ctx.fillText(label, barsX, y + 9)
      ctx.fillStyle = palette.paper3
      ctx.fillRect(trackX, y, trackWidth, 8)
      ctx.fillStyle = accent
      ctx.fillRect(trackX, y, trackWidth * Math.min(1, weight / 0.5), 8)
      ctx.fillStyle = palette.ink
      ctx.fillText(`${(weight * 100).toFixed(1)}%`, trackX + trackWidth + 2, y + 9)
    })
  }
}
</script>

<template>
  <VizFrame
    title="熵权法 · 让数据自己决定权重"
    subtitle="负向指标先取反，再看每列分布的离散程度；常数指标权重会归零"
    stage-label="熵权法矩阵与权重动画"
    :narration="narration"
    :pseudocode="[
      '按指标方向正向化后做极差归一化 $X^{\\prime}$',
      'for 每个指标 $j$:',
      '  $p_{ij} \\leftarrow x^{\\prime}_{ij} / \\sum_i x^{\\prime}_{ij}$',
      '  $e_j \\leftarrow -k \\sum_i p_{ij} \\ln p_{ij}$',
      '  $d_j \\leftarrow 1 - e_j$',
      '$w_j \\leftarrow d_j / \\sum d_j$',
      '返回 $w$',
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
        aria-label="熵权法动画：左侧是城市指标矩阵热力图，右侧显示各指标的信息熵与最终权重条形图。"
      />
    </template>

    <template #legend>
      <span>↑ 正向指标，↓ 负向指标</span>
      <span>颜色深浅表示归一化后的数值</span>
    </template>

    <template #params>
      <label class="flex min-h-11 items-center gap-2 text-xs text-ink-muted">
        <input v-model="constant" type="checkbox" class="h-4 w-4 accent-brand" />
        把第 4 列（房价）改成常数
      </label>
      <p class="text-[11px] leading-relaxed text-ink-subtle">
        常数指标没有区分度：它的熵为 1，差异系数为 0，权重会变成 0。这是熵权法最容易被忽视的边界。
      </p>
      <p v-if="result.degenerate" class="text-[11px] leading-relaxed text-equiv">
        输入无差异，已回退等权：所有指标的差异系数之和为 0，权重按指标数平均分配。
      </p>
    </template>
  </VizFrame>
</template>
