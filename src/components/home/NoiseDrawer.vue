<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import type { PairedNoiseExperiment } from '@/core/experiments/runner'

const props = defineProps<{
  paired: PairedNoiseExperiment | null
  activeSeed: number
  defaultSeed: number
}>()

const emit = defineEmits<{
  (event: 'open'): void
  (event: 'select-seed', seed: number): void
  (event: 'reset-seed'): void
}>()

interface NoisePoint {
  seed: number
  x: number
  y: number
  diff: number
  yoyRmse: number
  olsRmse: number
  yoyRank: number | null
  olsRank: number | null
}

const id = useId()
const expanded = ref(false)
const previewSeed = ref<number | null>(null)

/** 只从 API 返回的逐种子 RMSE 取差值，不在这里重算任何预测或指标 */
const chart = computed(() => {
  const list = props.paired?.perSeed ?? []
  const rows = list.map((entry, index) => {
    const yoy = entry.seasonal.models.find((model) => model.modelId === 'yoy-increment')
    const ols = entry.seasonal.models.find((model) => model.modelId === 'ols-trend')
    const yoyRmse = yoy?.rmse
    const olsRmse = ols?.rmse
    if (typeof yoyRmse !== 'number' || typeof olsRmse !== 'number') return null
    return {
      seed: entry.seed,
      index,
      diff: yoyRmse - olsRmse,
      yoyRmse,
      olsRmse,
      yoyRank:
        entry.seasonal.leaderboard.find((row) => row.modelId === 'yoy-increment')?.rank ?? null,
      olsRank: entry.seasonal.leaderboard.find((row) => row.modelId === 'ols-trend')?.rank ?? null,
    }
  })
  const valid = rows.filter((row): row is NonNullable<typeof row> => row !== null)
  const diffs = valid.map((row) => row.diff)
  const low = Math.min(0, ...diffs)
  const high = Math.max(0, ...diffs)
  const pad = Math.max(0.25, (high - low) * 0.12)
  const min = low - pad
  const max = high + pad
  const range = max - min || 1
  const span = Math.max(1, list.length - 1)
  return {
    points: valid.map(({ index, ...row }) => ({
      ...row,
      x: (index / span) * 100,
      y: 100 - ((row.diff - min) / range) * 100,
    })),
    zeroTop: 100 - ((0 - min) / range) * 100,
  }
})

const points = computed(() => chart.value.points)
const zeroTop = computed(() => chart.value.zeroTop)

const firstSeed = computed(() => points.value[0]?.seed ?? null)
const middleSeed = computed(
  () => points.value[Math.floor(points.value.length / 2)]?.seed ?? null,
)
const lastSeed = computed(() => points.value[points.value.length - 1]?.seed ?? null)

const readoutSeed = computed(() => {
  const preview = previewSeed.value
  if (preview !== null && points.value.some((point) => point.seed === preview)) return preview
  return points.value.some((point) => point.seed === props.activeSeed) ? props.activeSeed : null
})

const readout = computed(
  () => points.value.find((point) => point.seed === readoutSeed.value) ?? null,
)

const activeIndex = computed(() => {
  const index = points.value.findIndex((point) => point.seed === props.activeSeed)
  return index >= 0 ? index : 0
})

/** A=0 时每条序列各自的获胜次数，直接取 paired.models 的 seasonOffWins */
const winRows = computed(() =>
  [...(props.paired?.models ?? [])].sort((a, b) => b.seasonOffWins - a.seasonOffWins),
)

const seasonalBestWins = computed(
  () =>
    props.paired?.models.find((model) => model.modelId === 'yoy-increment')?.seasonalWins ?? 0,
)

function fmt(value: number | null | undefined, digits = 3): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—'
}

function signed(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return '—'
  const text = Math.abs(value).toFixed(digits)
  if (value > 0) return `+${text}`
  if (value < 0) return `−${text}`
  return `±${text}`
}

function dotAria(point: NoisePoint): string {
  return `种子 ${point.seed}：新对照二 RMSE ${fmt(point.yoyRmse)} 件，OLS RMSE ${fmt(point.olsRmse)} 件，差 ${signed(point.diff)} 件。按回车或方向键在主图回放。`
}

function onToggle(event: Event): void {
  const open = event.currentTarget instanceof HTMLDetailsElement && event.currentTarget.open
  expanded.value = open
  if (open) emit('open')
}

function focusDot(index: number): void {
  const target = points.value[index]
  if (!target) return
  previewSeed.value = target.seed
  document.getElementById(`${id}-dot-${index}`)?.focus()
}

function onDotKeydown(event: KeyboardEvent, index: number): void {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
  event.preventDefault()
  const step = event.key === 'ArrowRight' ? 1 : -1
  const next = Math.min(points.value.length - 1, Math.max(0, index + step))
  const target = points.value[next]
  if (!target) return
  focusDot(next)
  apply(target.seed)
}

function apply(seed: number): void {
  previewSeed.value = seed
  emit('select-seed', seed)
}

function resetToDefault(): void {
  previewSeed.value = null
  emit('reset-seed')
}
</script>

<template>
  <details class="noise-drawer mt-6 border border-line bg-paper" @toggle="onToggle">
    <summary
      class="flex cursor-pointer flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 py-3 text-ink sm:px-6"
    >
      <span class="text-base font-semibold tracking-tight">换一批噪声（30 个种子）</span>
      <span class="text-[11px] text-ink-subtle">
        A=9.5 · 检验名次是否只是这一个种子的偶然
        <span class="ml-1 text-brand">{{ expanded ? '收起' : '展开' }}</span>
      </span>
    </summary>

    <div
      v-if="expanded"
      class="border-t border-line px-4 pt-3 pb-4 sm:px-6 sm:pb-5"
      @mouseleave="previewSeed = null"
    >
      <template v-if="paired">
        <p class="max-w-[78ch] text-[11px] leading-relaxed text-ink-subtle">
          每个点是一个种子：纵轴为新对照二 RMSE − OLS RMSE（A=9.5，件），横轴为种子
          {{ firstSeed }}–{{ lastSeed }}。悬停或聚焦看读数；方向键、点按或回车把该种子回放到主图。
        </p>

        <div
          class="noise-plot relative mt-4 h-32 w-full"
          role="group"
          aria-label="30 个种子的新对照二与 OLS 的 RMSE 差；零线上方新对照二更差，零线下方新对照二更小"
        >
          <div
            class="absolute inset-x-0 border-t border-dashed border-line-strong"
            :style="{ top: `${zeroTop}%` }"
            aria-hidden="true"
          />
          <button
            v-for="(point, index) in points"
            :id="`${id}-dot-${index}`"
            :key="point.seed"
            type="button"
            class="noise-dot"
            :class="{
              'is-preview': point.seed === readoutSeed,
              'is-active': point.seed === activeSeed,
            }"
            :style="{ left: `${point.x}%`, top: `${point.y}%` }"
            :tabindex="index === activeIndex ? 0 : -1"
            :aria-label="dotAria(point)"
            @mouseenter="previewSeed = point.seed"
            @focus="previewSeed = point.seed"
            @click="apply(point.seed)"
            @keydown="onDotKeydown($event, index)"
          />
        </div>

        <div class="num mt-1 flex justify-between text-[10px] text-ink-subtle">
          <span>{{ firstSeed }}</span>
          <span>{{ middleSeed }}</span>
          <span>{{ lastSeed }}</span>
        </div>
        <div class="mt-1.5 space-y-0.5 text-[11px] leading-relaxed text-ink-subtle">
          <p>零线上方：新对照二 RMSE 更大，OLS 更小。</p>
          <p>零线下方：新对照二 RMSE 更小，新对照二胜。</p>
        </div>

        <div class="mt-3 min-h-[172px] border border-line bg-paper-2 p-3" aria-live="polite">
          <template v-if="readout">
            <div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
              <p class="text-sm font-medium text-ink">种子 {{ readout.seed }}</p>
              <p class="text-[11px] text-ink-subtle">
                新对照二第 {{ readout.yoyRank ?? '—' }} 名 · OLS 第
                {{ readout.olsRank ?? '—' }} 名
              </p>
            </div>
            <dl class="mt-1 divide-y divide-line text-[11.5px]">
              <div class="flex items-baseline justify-between gap-3 py-1">
                <dt class="text-ink-muted">新对照二 RMSE</dt>
                <dd class="num text-ink">{{ fmt(readout.yoyRmse) }} 件</dd>
              </div>
              <div class="flex items-baseline justify-between gap-3 py-1">
                <dt class="text-ink-muted">OLS RMSE</dt>
                <dd class="num text-ink">{{ fmt(readout.olsRmse) }} 件</dd>
              </div>
              <div class="flex items-baseline justify-between gap-3 py-1">
                <dt class="text-ink-muted">差（新对照二 − OLS）</dt>
                <dd class="num text-ink">{{ signed(readout.diff) }} 件</dd>
              </div>
            </dl>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <span
                v-if="activeSeed === readout.seed"
                class="inline-flex min-h-8 items-center text-xs text-win"
              >
                已在主图回放
              </span>
              <button
                v-else
                type="button"
                class="inline-flex min-h-8 items-center rounded bg-brand-solid px-3 text-xs font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
                @click="apply(readout.seed)"
              >
                在主图回放这个种子
              </button>
              <button
                v-if="activeSeed !== defaultSeed"
                type="button"
                class="inline-flex min-h-8 items-center rounded border border-line-strong px-3 text-xs text-ink transition-colors duration-150 hover:bg-paper"
                @click="resetToDefault"
              >
                恢复默认种子 {{ defaultSeed }}
              </button>
            </div>
          </template>
          <p v-else class="text-[11.5px] leading-relaxed text-ink-muted">
            悬停或聚焦一个点查看该种子的读数；方向键、点按或回车把该种子回放到主图。主图当前是默认种子
            {{ defaultSeed }}。
          </p>
        </div>

        <div class="mt-4 border-t border-line pt-3">
          <h3 class="text-sm font-medium text-ink">A=0 时七法在 30 个种子上的获胜次数</h3>
          <p class="mt-1 max-w-[78ch] text-[11px] leading-relaxed text-ink-subtle">
            上面的散点只比较新对照二与 OLS 两法，不能当作七法排名；下表是每条序列各自取最低
            RMSE 后的计数，并列时同一条序列会给多法各记一次。
          </p>
          <table class="mt-2 w-full table-fixed border-collapse text-left text-[12px]">
            <caption class="sr-only">
              A=0 时七种方法在 30 个种子上取得最低 RMSE 的次数
            </caption>
            <thead>
              <tr class="border-b border-line-strong text-ink-subtle">
                <th scope="col" class="w-[66%] py-1.5 pr-2 font-medium">方法（A=0）</th>
                <th scope="col" class="w-[34%] py-1.5 text-right font-medium">获胜次数</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in winRows"
                :key="`win-${row.modelId}`"
                class="border-b border-line last:border-0"
              >
                <th scope="row" class="py-1.5 pr-2 break-words font-normal text-ink">
                  {{ row.name }}
                </th>
                <td class="num py-1.5 text-right text-ink">{{ row.seasonOffWins }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-2 text-[11px] leading-relaxed text-ink-subtle">
            A=9.5 时，新对照二在 {{ paired.seeds.length }} 条序列中有
            {{ seasonalBestWins }} 次最低。{{ paired.method }}
          </p>
        </div>

        <p class="mt-3 border-l-2 border-line-strong pl-2 text-[11px] leading-relaxed text-ink-muted">
          仅检验特定生成机制的重复性，是教学压力测试，不证明现实效果。
        </p>
      </template>
      <p v-else class="text-[11.5px] text-ink-muted">正在计算 30 个种子…</p>
    </div>
  </details>
</template>

<style scoped>
.noise-drawer > summary {
  list-style: none;
}

.noise-drawer > summary::-webkit-details-marker {
  display: none;
}

.noise-dot {
  position: absolute;
  width: 11px;
  height: 11px;
  padding: 0;
  border: 1px solid var(--color-line-strong);
  border-radius: 9999px;
  background: var(--color-paper);
  transform: translate(-50%, -50%);
  transition:
    background-color 150ms ease,
    border-color 150ms ease;
}

.noise-dot::after {
  content: '';
  position: absolute;
  inset: -4px;
  border-radius: 9999px;
}

.noise-dot:hover {
  border-color: var(--color-brand);
}

.noise-dot.is-preview {
  border-color: var(--color-brand);
  background: var(--color-brand-soft);
}

.noise-dot.is-active {
  border-color: var(--color-brand);
  background: var(--color-brand);
}

.noise-dot:focus-visible {
  outline: 2px solid var(--color-brand);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .noise-dot {
    transition: none;
  }
}
</style>
