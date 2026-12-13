<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { algorithms } from '@/data/algorithms'
import { DEFAULT_EXPERIMENT_SPEC } from '@/core/experiments/spec'
import {
  estimateYoyIncrement,
  runExperiment,
  runPairedNoiseExperiment,
  runSeasonToggleExperiment,
  type PairedNoiseExperiment,
} from '@/core/experiments/runner'
import { buildEvidence, type EvidenceRow } from '@/core/experiments/evidence'
import NoiseDrawer from './NoiseDrawer.vue'
import ReplenishmentCompare from './ReplenishmentCompare.vue'
import SalesChart from './SalesChart.vue'

type Stage = 'prior' | 'revealed' | 'aligned' | 'incremented'
type Guess = 'drift' | 'ols-trend' | 'holt' | 'unsure'

const LINE_DEFS = [
  { id: 'drift', short: 'Drift', color: 'var(--color-s1)', dash: 'none' },
  { id: 'ols-trend', short: 'OLS', color: 'var(--color-s2)', dash: '7 4' },
  { id: 'holt', short: 'Holt', color: 'var(--color-s3)', dash: '2 3' },
] as const

/** 主实验：A=9.5、种子 20260303、第 48 月末一次订货；噪声抽屉可临时回放其他种子 */
const run = runExperiment(DEFAULT_EXPERIMENT_SPEC)
const activeSeed = ref(run.seed)
const paired = shallowRef<PairedNoiseExperiment | null>(null)
const activePair = computed(() =>
  activeSeed.value === run.seed
    ? null
    : (paired.value?.perSeed.find((entry) => entry.seed === activeSeed.value) ?? null),
)
const activeRun = computed(() => activePair.value?.seasonal ?? run)
const train = computed(() => activeRun.value.train)
const months = computed(() => activeRun.value.months)
const actual = computed(() => activeRun.value.actual)
const delta = computed(() => estimateYoyIncrement(train.value))
const lastYearValues = computed(() => train.value.slice(train.value.length - 12))

const lines = computed(() =>
  LINE_DEFS.map((definition) => {
    const model = activeRun.value.models.find((entry) => entry.modelId === definition.id)
    return {
      ...definition,
      name: model?.name ?? definition.short,
      rmse: model?.rmse ?? null,
      model,
      points: model?.points.map((point) => point.predicted) ?? [],
    }
  }),
)

const lastYearRmse = computed(
  () => activeRun.value.models.find((model) => model.modelId === 'last-year')?.rmse ?? null,
)
const yoyRmse = computed(
  () => activeRun.value.models.find((model) => model.modelId === 'yoy-increment')?.rmse ?? null,
)
const olsRmse = computed(
  () => activeRun.value.models.find((model) => model.modelId === 'ols-trend')?.rmse ?? null,
)
const seedReplay = computed(() => activeSeed.value !== run.seed)

const stage = ref<Stage>('prior')
const guess = ref<Guess | null>(null)
const selectedMonth = ref(52)
const seasonOn = ref(false)
const season = shallowRef<ReturnType<typeof runSeasonToggleExperiment> | null>(null)
const reducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const revealed = computed(() => stage.value !== 'prior')
const copyValues = computed(() =>
  stage.value === 'aligned' || stage.value === 'incremented' ? lastYearValues.value : null,
)
const increment = computed(() => (stage.value === 'incremented' ? delta.value : 0))
const selectedIndex = computed(() => Math.max(0, months.value.indexOf(selectedMonth.value)))
const selectedActual = computed(() => actual.value[selectedIndex.value] ?? Number.NaN)

const chartLines = computed(() =>
  lines.value.map((line) => ({
    id: line.id,
    short: line.short,
    color: line.color,
    dash: line.dash,
    points: line.points,
  })),
)

function fmt(value: number | null | undefined, digits = 2): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—'
}

function signed(value: number | undefined, digits = 2): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  const text = Math.abs(value).toFixed(digits)
  if (value > 0) return `+${text}`
  if (value < 0) return `−${text}`
  return `±${text}`
}

function pointOf(lineId: string, month: number) {
  const line = lines.value.find((entry) => entry.id === lineId)
  const index = months.value.indexOf(month)
  if (!line || index < 0) return null
  return line.model?.points[index] ?? null
}

const errors52 = computed(() =>
  lines.value.map((line) => signed(pointOf(line.id, 52)?.signedError)).join(' / '),
)

const month52Phrase = computed(() => {
  const errors = lines.value.map((line) => pointOf(line.id, 52)?.signedError ?? Number.NaN)
  if (errors.every((value) => Number.isFinite(value) && value > 0)) return '三条线都低估'
  if (errors.every((value) => Number.isFinite(value) && value < 0)) return '三条线都高估'
  return '三条线方向不一致'
})

const guessVerdict = computed(() => {
  if (guess.value === null || guess.value === 'unsure') {
    return `没先选也可以：第 52 月${month52Phrase.value}。`
  }
  const line = lines.value.find((entry) => entry.id === guess.value)
  const point = pointOf(guess.value, 52)
  if (!line || !point) return ''
  const verb =
    point.signedError > 0 ? '低估' : point.signedError < 0 ? '高估' : '正好命中'
  return `你选了 ${line.short}：第 52 月它${verb} ${fmt(Math.abs(point.signedError), 2)} 件。`
})

const chartCaption = computed(() =>
  revealed.value
    ? '第 1–48 月历史销量与第 49–60 月实测线；三条预测线在揭晓前已冻结，点月份可查看读数与带符号误差。'
    : '第 1–48 月历史销量为墨色实线，第 48 月竖线标为今天；右侧三条预测线伸入尚未揭晓的区域。',
)

const liveMessage = computed(() => {
  if (stage.value === 'prior') return ''
  if (seedReplay.value) {
    return `已回放噪声种子 ${activeSeed.value} 的一次实验：主图与读数已切换到该种子。`
  }
  if (seasonOn.value) return '已切换到关闭季节的两组成绩，并排显示 A=9.5 与 A=0。'
  if (stage.value === 'revealed') return '已揭晓第 49–60 月实测值，月份读数与逐月误差已出现。'
  if (stage.value === 'aligned') return '已把第 37–48 月的真实销量对齐到第 49–60 月。'
  return '已在去年同月上叠加平均同比增量。'
})

const rmseSummary = computed(() =>
  lines.value.map((line) => `${line.short} ${fmt(line.rmse, 3)}`).join(' · '),
)

const titleLines = computed<[string, string]>(() => {
  if (seasonOn.value) return ['关掉旺季，', '优势就没了']
  if (stage.value === 'revealed') return ['第 52 月，', '三条线都低估了']
  if (stage.value === 'aligned') return ['去年同月，', '只补了形状']
  if (stage.value === 'incremented') return ['补上增长，', `误差降到 ${fmt(yoyRmse.value, 3)}`]
  return ['同一份销量，', '三条线，信谁？']
})

const stageIntro = computed(() => {
  if (stage.value === 'prior') return '你有 48 个月的销量记录。接下来 12 个月，该怎么备货？'
  if (stage.value === 'revealed') {
    return `三条线在第 52 月都低估：${errors52.value} 件。它们一起漏掉了旺季。`
  }
  if (stage.value === 'aligned') {
    return `第 37–48 月的真实销量整体右移 12 个月，RMSE ${fmt(lastYearRmse.value, 3)} 件：只复制了季节形状，没有增长。`
  }
  if (seasonOn.value) {
    return `A 从 9.5 改成 0 后，${bestSeasonOff.value?.name ?? '—'} 以 ${fmt(bestSeasonOff.value?.rmse, 3)} 件成为七法最低；新对照二 ${fmt(yoySeasonOff.value, 3)} 件。`
  }
  return `每个点同时上移 Δ = ${fmt(delta.value, 2)} 件，RMSE 降到 ${fmt(yoyRmse.value, 3)} 件；移动的是同一组真实数据。`
})

const primaryLabel = computed(() => {
  if (seasonOn.value) return '恢复 A=9.5'
  if (stage.value === 'prior') return '揭开后 12 个月'
  if (stage.value === 'revealed') return '把去年同月对齐'
  if (stage.value === 'aligned') return `加上平均同比增量（${fmt(delta.value, 2)} 件）`
  return '关闭季节波动'
})

const evidence = computed(() => {
  const entry = activePair.value
  if (entry) {
    return buildEvidence({ seasonal: entry.seasonal, seasonOff: entry.seasonOff })
  }
  const result = season.value
  if (!result) return null
  return buildEvidence({ seasonal: result.seasonal, seasonOff: result.seasonOff })
})

const yoySeasonOff = computed(() => {
  const row = evidence.value?.table.rows.find((item) => item.modelId === 'yoy-increment')
  return row?.seasonOffRmse ?? null
})

function bestOf(
  rows: EvidenceRow[],
  key: 'seasonalRmse' | 'seasonOffRmse',
): { name: string; rmse: number } | null {
  let best: { name: string; rmse: number } | null = null
  for (const row of rows) {
    const value = row[key]
    if (value === null || !Number.isFinite(value)) continue
    if (!best || value < best.rmse) best = { name: row.name, rmse: value }
  }
  return best
}

const bestSeasonal = computed(() => bestOf(evidence.value?.table.rows ?? [], 'seasonalRmse'))
const bestSeasonOff = computed(() => bestOf(evidence.value?.table.rows ?? [], 'seasonOffRmse'))

const selectedRows = computed(() =>
  lines.value.map((line) => {
    const point = line.model?.points[selectedIndex.value]
    return {
      id: line.id,
      short: line.short,
      predicted: point?.predicted ?? Number.NaN,
      error: point?.signedError ?? Number.NaN,
    }
  }),
)

const direction = computed(() => {
  const errors = selectedRows.value.map((row) => row.error)
  if (errors.every((value) => value > 0)) return '三条线都低估了（实际 − 预测 > 0）。'
  if (errors.every((value) => value < 0)) return '三条线都高估了：方向与第 52 月相反。'
  return '三条线方向不一致：有的低估、有的高估。'
})

const errorExtent = computed(() => {
  let max = 1
  for (const line of lines.value) {
    for (const point of line.model?.points ?? []) {
      max = Math.max(max, Math.abs(point.signedError))
    }
  }
  return max
})

function barY(error: number | undefined): number {
  if (typeof error !== 'number' || !Number.isFinite(error)) return 20
  const ratio = Math.max(-1, Math.min(1, error / errorExtent.value))
  return 20 - ratio * 17
}

function errorLabel(month: number): string {
  const index = months.value.indexOf(month)
  const parts = lines.value.map(
    (line) => `${line.short} ${signed(line.model?.points[index]?.signedError)} 件`,
  )
  return `第 ${month} 月，实测 ${fmt(actual.value[index], 1)} 件，误差 ${parts.join('，')}`
}

function selectMonth(month: number): void {
  if (!revealed.value || !months.value.includes(month)) return
  selectedMonth.value = month
}

function stepMonth(step: number): void {
  const index = months.value.indexOf(selectedMonth.value)
  const next = Math.min(months.value.length - 1, Math.max(0, index + step))
  const month = months.value[next]
  if (month !== undefined) selectedMonth.value = month
}

function advance(): void {
  if (seasonOn.value) {
    seasonOn.value = false
    return
  }
  if (stage.value === 'prior') {
    stage.value = 'revealed'
    selectedMonth.value = 52
    return
  }
  if (stage.value === 'revealed') {
    stage.value = 'aligned'
    return
  }
  if (stage.value === 'aligned') {
    stage.value = 'incremented'
    return
  }
  if (!activePair.value && !season.value) season.value = runSeasonToggleExperiment()
  seasonOn.value = true
}

function reset(): void {
  stage.value = 'prior'
  seasonOn.value = false
  selectedMonth.value = 52
  activeSeed.value = run.seed
}

function loadPaired(): void {
  if (!paired.value) paired.value = runPairedNoiseExperiment()
}

function applySeed(seed: number): void {
  if (seed === activeSeed.value) return
  activeSeed.value = seed
  seasonOn.value = false
}

function restoreDefaultSeed(): void {
  activeSeed.value = run.seed
  seasonOn.value = false
}

const guessOptions: { value: Guess; label: string }[] = [
  { value: 'drift', label: 'Drift 漂移' },
  { value: 'ols-trend', label: 'OLS 趋势' },
  { value: 'holt', label: 'Holt 趋势' },
  { value: 'unsure', label: '我还不确定' },
]
</script>

<template>
  <section class="relative overflow-hidden border-b border-line" aria-labelledby="sales-experiment-title">
    <div class="hero-paper pointer-events-none absolute inset-0" aria-hidden="true" />
    <div class="relative mx-auto max-w-[1440px] px-5 pt-4 pb-8 sm:px-8 lg:pt-10">
      <p class="sr-only" aria-live="polite">{{ liveMessage }}</p>
      <div class="hero-in grid gap-5 lg:grid-cols-12 lg:gap-8">
        <div class="lg:col-span-5">
          <p class="text-[11px] tracking-[0.16em] text-ink-subtle uppercase">
            实验 01 · 月度销量 · 约 90 秒
          </p>

          <h1
            v-if="!revealed"
            id="sales-experiment-title"
            class="mt-2 min-h-[76px] text-[30px] leading-[1.22] font-semibold tracking-[0.02em] text-ink sm:text-[40px] lg:min-h-[112px] lg:text-[46px] lg:leading-[1.12]"
          >
            <span class="block">同一份销量，</span>
            <span class="block">三条线，<span class="text-brand">信谁</span>？</span>
          </h1>
          <h1
            v-else
            id="sales-experiment-title"
            class="mt-2 min-h-[76px] text-[30px] leading-[1.22] font-semibold tracking-[0.02em] text-ink sm:text-[40px] lg:min-h-[112px] lg:text-[46px] lg:leading-[1.12]"
          >
            <span class="block">{{ titleLines[0] }}</span>
            <span class="block">{{ titleLines[1] }}</span>
          </h1>

          <p class="mt-2 max-w-[46ch] text-[15px] leading-[1.6] text-ink-muted sm:text-base">
            {{ stageIntro }}
          </p>

          <dl class="mt-7 hidden max-w-[430px] grid-cols-3 gap-4 border-t border-line pt-4 lg:grid">
            <div>
              <dt class="text-[11px] text-ink-subtle">训练</dt>
              <dd class="num mt-1 text-lg font-semibold text-ink">
                {{ DEFAULT_EXPERIMENT_SPEC.data.trainSize }} 期
              </dd>
            </div>
            <div>
              <dt class="text-[11px] text-ink-subtle">评测</dt>
              <dd class="num mt-1 text-lg font-semibold text-ink">
                {{ DEFAULT_EXPERIMENT_SPEC.data.testSize }} 期
              </dd>
            </div>
            <div>
              <dt class="text-[11px] text-ink-subtle">指标</dt>
              <dd class="mt-1 text-lg font-semibold text-ink">
                {{ run.spec.protocol.metric }} · {{ run.unit }}
              </dd>
            </div>
          </dl>

          <template v-if="revealed">
            <p class="mt-3 text-sm leading-relaxed text-ink">{{ guessVerdict }}</p>
            <p class="num mt-2 text-xs text-ink-subtle">12 期 RMSE（件）：{{ rmseSummary }}</p>
            <p
              v-if="seedReplay"
              class="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[11.5px] leading-relaxed text-ink-muted"
            >
              <span>
                正在回放种子 {{ activeSeed }}：新对照二 {{ fmt(yoyRmse, 3) }} 件 · OLS
                {{ fmt(olsRmse, 3) }} 件。
              </span>
              <button
                type="button"
                class="text-brand underline decoration-line-strong underline-offset-4"
                @click="restoreDefaultSeed"
              >
                恢复默认种子 {{ run.seed }}
              </button>
            </p>
          </template>
        </div>

        <div class="lg:col-span-7">
          <figure class="border border-line bg-paper p-2 sm:p-3">
            <figcaption class="sr-only">{{ chartCaption }}</figcaption>
            <SalesChart
              :train="train"
              :months="months"
              :actual="revealed ? actual : null"
              :lines="chartLines"
              :copy="copyValues"
              :increment="increment"
              :selected-month="revealed ? selectedMonth : null"
              :revealed="revealed"
              @select-month="selectMonth"
            />
          </figure>

          <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
            <span class="inline-flex items-center gap-1">
              <svg width="22" height="8" aria-hidden="true">
                <line x1="1" y1="4" x2="21" y2="4" stroke="var(--color-ink)" stroke-width="1.7" />
              </svg>
              历史
            </span>
            <span
              v-for="line in lines"
              :key="`legend-${line.id}`"
              class="inline-flex items-center gap-1"
            >
              <svg width="22" height="8" aria-hidden="true">
                <line
                  x1="1"
                  y1="4"
                  x2="21"
                  y2="4"
                  :stroke="line.color"
                  stroke-width="1.8"
                  :stroke-dasharray="line.dash === 'none' ? undefined : line.dash"
                />
              </svg>
              {{ line.short }}
            </span>
            <span v-if="revealed" class="inline-flex items-center gap-1">
              <svg width="22" height="8" aria-hidden="true">
                <line
                  x1="1"
                  y1="4"
                  x2="21"
                  y2="4"
                  stroke="var(--color-ink)"
                  stroke-width="2.4"
                />
              </svg>
              实测
            </span>
            <span v-if="copyValues" class="inline-flex items-center gap-1">
              <svg width="22" height="8" aria-hidden="true">
                <line
                  x1="1"
                  y1="4"
                  x2="21"
                  y2="4"
                  stroke="var(--color-s4)"
                  stroke-width="1.6"
                  stroke-dasharray="5 3"
                />
              </svg>
              去年同月
            </span>
          </div>

          <p v-if="revealed" class="mt-2 text-[12px] leading-relaxed text-ink-muted">
            第 52 月：{{ month52Phrase }}（实际 − 预测 = {{ errors52 }} 件）；{{
              seedReplay ? '点第 57 月可核对方向。' : '点第 57 月，方向反过来。'
            }}
          </p>

          <div v-if="revealed" class="mt-3 border border-line bg-paper-2 p-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="num text-sm text-ink">
                第 {{ selectedMonth }} 月 · 实测 {{ fmt(selectedActual, 1) }} 件
              </p>
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  class="inline-flex min-h-8 items-center rounded border border-line-strong px-2 text-xs text-ink transition-colors duration-150 hover:bg-paper"
                  :disabled="selectedMonth === months[0]"
                  @click="stepMonth(-1)"
                >
                  上一月
                </button>
                <button
                  type="button"
                  class="inline-flex min-h-8 items-center rounded border border-line-strong px-2 text-xs text-ink transition-colors duration-150 hover:bg-paper"
                  :disabled="selectedMonth === months[months.length - 1]"
                  @click="stepMonth(1)"
                >
                  下一月
                </button>
              </div>
            </div>
            <table class="mt-2 w-full table-fixed border-collapse text-left text-[11.5px] sm:text-xs">
              <caption class="sr-only">
                第 {{ selectedMonth }} 月三条预测与带符号误差，单位件
              </caption>
              <thead>
                <tr class="text-ink-subtle">
                  <th scope="col" class="w-[25%] py-1 font-medium">项目</th>
                  <th v-for="line in lines" :key="`head-${line.id}`" scope="col" class="w-[25%] py-1 text-right font-medium">
                    {{ line.short }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr class="border-t border-line">
                  <th scope="row" class="py-1 font-normal text-ink-subtle">预测</th>
                  <td v-for="row in selectedRows" :key="`pred-${row.id}`" class="num py-1 text-right text-ink">
                    {{ fmt(row.predicted, 2) }}
                  </td>
                </tr>
                <tr class="border-t border-line">
                  <th scope="row" class="py-1 font-normal text-ink-subtle">误差</th>
                  <td v-for="row in selectedRows" :key="`err-${row.id}`" class="num py-1 text-right text-ink">
                    {{ signed(row.error) }}
                  </td>
                </tr>
              </tbody>
            </table>
            <p class="mt-1.5 text-[11px] text-ink-muted">{{ direction }}</p>
          </div>

          <div v-if="revealed" class="mt-3">
            <p class="text-[11px] text-ink-subtle">
              逐月误差（实际 − 预测，件）· 点一个月看读数
            </p>
            <div class="mt-1 grid grid-cols-12 gap-[2px]">
              <button
                v-for="month in months"
                :key="`error-${month}`"
                type="button"
                class="error-cell"
                :class="{ 'is-selected': selectedMonth === month }"
                :aria-pressed="selectedMonth === month"
                :aria-label="errorLabel(month)"
                @click="selectMonth(month)"
              >
                <svg viewBox="0 0 26 40" class="block h-10 w-full" aria-hidden="true">
                  <line
                    x1="2"
                    y1="20"
                    x2="24"
                    y2="20"
                    stroke="var(--color-line-strong)"
                    stroke-width="1"
                  />
                  <line
                    v-for="(line, lineIndex) in lines"
                    :key="`bar-${month}-${line.id}`"
                    :x1="6 + lineIndex * 7"
                    :x2="6 + lineIndex * 7"
                    y1="20"
                    :y2="barY(line.model?.points[months.indexOf(month)]?.signedError)"
                    :stroke="line.color"
                    stroke-width="4"
                  />
                </svg>
                <span class="num block text-[10px] text-ink-subtle">{{ month }}</span>
              </button>
            </div>
            <button
              type="button"
              class="mt-1 text-[11px] text-brand hover:underline"
              @click="selectMonth(57)"
            >
              看第 57 月 →
            </button>
          </div>

          <table
            v-if="reducedMotion && copyValues"
            class="mt-3 w-full table-fixed border-collapse text-left text-[11px]"
          >
            <caption class="sr-only">上年值、增量与预测值，单位件</caption>
            <thead>
              <tr class="border-b border-line text-ink-subtle">
                <th scope="col" class="w-[22%] py-1 font-medium">月份</th>
                <th scope="col" class="w-[26%] py-1 text-right font-medium">上年值</th>
                <th scope="col" class="w-[24%] py-1 text-right font-medium">增量</th>
                <th scope="col" class="w-[28%] py-1 text-right font-medium">预测值</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(value, index) in lastYearValues"
                :key="`reduced-${index}`"
                class="border-b border-line last:border-0"
              >
                <th scope="row" class="num py-1 font-normal text-ink-subtle">
                  第 {{ months[index] }} 月
                </th>
                <td class="num py-1 text-right text-ink">{{ fmt(value, 1) }}</td>
                <td class="num py-1 text-right text-ink">+{{ fmt(delta, 2) }}</td>
                <td class="num py-1 text-right text-ink">{{ fmt(value + delta, 1) }}</td>
              </tr>
            </tbody>
          </table>

          <fieldset class="mt-3">
            <legend class="text-[12px] text-ink-subtle">先猜一条（可不选）</legend>
            <div class="mt-1.5 flex flex-wrap gap-1.5">
              <label
                v-for="option in guessOptions"
                :key="option.value"
                class="guess-chip"
                :class="{ 'is-active': guess === option.value }"
              >
                <input
                  v-model="guess"
                  type="radio"
                  class="sr-only"
                  name="sales-guess"
                  :value="option.value"
                />
                <span>{{ option.label }}</span>
              </label>
            </div>
          </fieldset>

          <div class="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              class="inline-flex min-h-12 w-full items-center justify-center rounded bg-brand-solid px-5 text-[15px] font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover sm:w-auto"
              @click="advance"
            >
              {{ primaryLabel }}
            </button>
            <button
              v-if="revealed"
              type="button"
              class="text-xs text-ink-subtle underline decoration-line-strong underline-offset-4 hover:text-brand"
              @click="reset"
            >
              重新试一次
            </button>
            <RouterLink
              v-if="stage === 'incremented'"
              :to="{ path: '/latex', query: { from: 'experiment' } }"
              class="inline-flex min-h-12 w-full items-center justify-center gap-1 rounded border border-proof bg-paper px-5 text-[15px] font-medium text-proof transition-colors duration-150 hover:bg-proof-soft sm:w-auto"
            >
              带着证据去排版
              <span aria-hidden="true">→</span>
            </RouterLink>
          </div>

          <p v-if="stage === 'incremented'" class="mt-2 text-[11px] leading-relaxed text-ink-subtle">
            第 04 章会接着用这张表：七行 RMSE、两情景对照与第 52 月读数；本机没有运行记录时，用内置主实验并在页面上标明来源。
          </p>

          <div class="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p class="text-[11px] leading-relaxed text-ink-subtle">
              合成销量 · 固定种子 {{ activeSeed }}{{ seedReplay ? '（抽屉回放）' : '' }} · 第 1–48
              月全部参与拟合，第 49–60 月真值先冻结、后评分。
            </p>
            <RouterLink
              to="/algorithms"
              class="inline-flex min-h-8 items-center gap-1 text-sm text-ink-muted underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:text-brand"
            >
              直接查 {{ algorithms.length }} 个算法
              <span aria-hidden="true">→</span>
            </RouterLink>
          </div>
        </div>
      </div>

      <section
        v-if="seasonOn && evidence"
        class="mt-6 border border-line bg-paper p-4 sm:p-6"
        aria-labelledby="season-title"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="season-title" class="text-base font-semibold tracking-tight text-ink">
            关闭季节波动：并排看两组成绩
          </h2>
          <p class="text-xs text-ink-subtle">唯一改动：{{ evidence.change }}</p>
        </div>
        <p class="mt-2 max-w-[78ch] text-sm leading-relaxed text-ink-muted">
          噪声向量、训练/评测切分、模型与超参都不变，只把生成参数 A 从 9.5 改为 0。两份真值因此不同，只能并排看各自 RMSE，不能合并成一个排行榜。
        </p>
        <p class="mt-3 text-sm text-ink">
          <span class="font-medium">
            A=0 最低：{{ bestSeasonOff?.name }} {{ fmt(bestSeasonOff?.rmse, 3) }} 件
          </span>
          <span class="text-ink-subtle">
            · A=9.5 最低：{{ bestSeasonal?.name }} {{ fmt(bestSeasonal?.rmse, 3) }} 件
          </span>
        </p>
        <table class="mt-3 w-full table-fixed border-collapse text-left text-[12.5px] sm:text-[13px]">
          <caption class="sr-only">
            七种方法在 A=9.5 与 A=0 两组数据上的 RMSE，单位件
          </caption>
          <thead>
            <tr class="border-b border-line-strong text-ink-subtle">
              <th scope="col" class="w-[48%] py-2 pr-2 font-medium">方法</th>
              <th scope="col" class="w-[26%] py-2 text-right font-medium">A=9.5</th>
              <th scope="col" class="w-[26%] py-2 text-right font-medium">A=0</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in evidence.table.rows"
              :key="`season-${row.modelId}`"
              class="border-b border-line last:border-0"
            >
              <th scope="row" class="py-2 pr-2 font-normal text-ink">{{ row.name }}</th>
              <td
                class="num py-2 text-right"
                :class="row.seasonalRmse === bestSeasonal?.rmse ? 'font-semibold text-win' : 'text-ink'"
              >
                {{ fmt(row.seasonalRmse, 3) }}
              </td>
              <td
                class="num py-2 text-right"
                :class="row.seasonOffRmse === bestSeasonOff?.rmse ? 'font-semibold text-win' : 'text-ink'"
              >
                {{ fmt(row.seasonOffRmse, 3) }}
              </td>
            </tr>
          </tbody>
        </table>
        <p class="mt-2 text-[11px] leading-relaxed text-ink-subtle">
          单位：件，RMSE 越小越好。这是单条序列的单次结果，不是 30 个种子的平均；30
          个种子的重复性见下方“换一批噪声”，也不构成显著性结论。
        </p>
      </section>

      <NoiseDrawer
        v-if="stage === 'incremented'"
        :paired="paired"
        :active-seed="activeSeed"
        :default-seed="run.seed"
        @open="loadPaired"
        @select-seed="applySeed"
        @reset-seed="restoreDefaultSeed"
      />

      <ReplenishmentCompare v-if="stage === 'incremented'" />
    </div>
  </section>
</template>

<style scoped>
.guess-chip {
  display: inline-flex;
  min-height: 34px;
  align-items: center;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  padding: 0 10px;
  font-size: 12.5px;
  color: var(--color-ink-muted);
  transition:
    border-color 150ms ease,
    background-color 150ms ease,
    color 150ms ease;
}

.guess-chip:hover {
  border-color: var(--color-brand);
  color: var(--color-ink);
}

.guess-chip.is-active {
  border-color: var(--color-brand);
  background: var(--color-brand-soft);
  color: var(--color-brand);
}

.error-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  border: 1px solid transparent;
  border-radius: 2px;
  padding: 1px 0 0;
  transition:
    background-color 150ms ease,
    border-color 150ms ease;
}

.error-cell:hover {
  background: var(--color-paper-2);
}

.error-cell.is-selected {
  border-color: var(--color-brand);
  background: var(--color-brand-soft);
}

.error-cell:focus-visible {
  outline: 2px solid var(--color-brand);
  outline-offset: 1px;
}

@media (prefers-reduced-motion: reduce) {
  .guess-chip,
  .error-cell {
    transition: none;
  }
}
</style>
