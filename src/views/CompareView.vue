<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BenchmarkPreview from '@/components/lab/BenchmarkPreview.vue'
import CompareChart from '@/components/lab/CompareChart.vue'
import CompareScatter from '@/components/lab/CompareScatter.vue'
import { runBenchmark, type CompareOutcome } from '@/core/compare'
import {
  benchmarkCategories,
  datasetsFor,
  type BenchmarkCategoryId,
} from '@/data/benchmarks'

const category = ref<BenchmarkCategoryId>('optimization')
const dataset = computed(() => datasetsFor(category.value)[0] ?? null)
const selected = ref<string[]>([])
const outcome = ref<CompareOutcome | null>(null)
const running = ref(false)
const error = ref('')
let runToken = 0

watch(
  dataset,
  (next) => {
    selected.value = next ? next.algorithms.map((algorithm) => algorithm.id) : []
    outcome.value = null
    error.value = ''
  },
  { immediate: true },
)

const canRun = computed(() => selected.value.length >= 2 && !running.value)
const hasRank = computed(() => outcome.value?.rows.some((row) => row.rank !== undefined) ?? false)

function toggle(id: string): void {
  selected.value = selected.value.includes(id)
    ? selected.value.filter((item) => item !== id)
    : [...selected.value, id]
}

async function run(): Promise<void> {
  if (!dataset.value || !canRun.value) return
  const token = ++runToken
  running.value = true
  error.value = ''
  // 让按钮先进入“计算中”状态，再跑同步计算
  await new Promise((resolve) => window.setTimeout(resolve, 40))
  try {
    const next = runBenchmark(dataset.value, selected.value, 20261202)
    if (token === runToken) outcome.value = next
  } catch (caught) {
    if (token === runToken) error.value = caught instanceof Error ? caught.message : '计算失败'
  } finally {
    if (token === runToken) running.value = false
  }
}
</script>

<template>
  <section class="stage-flow">
    <header class="compare-hero">
      <p class="compare-kicker">
        <span class="compare-kicker-rule" aria-hidden="true" />
        Algorithm comparison / 算法对比
      </p>
      <h1 class="compare-title">同一份数据，<em>换算法看差异。</em></h1>
      <p class="compare-lede">
        优化、评价、聚类、预测四类各内置一份可复现的数据集：先选方向，再挑两个以上同族算法，
        在同一份输入上跑完，直接看指标、排序和曲线的差别。全部在浏览器里算，不上传任何数据。
      </p>
    </header>

    <div class="mt-7 flex flex-wrap gap-1.5" role="tablist" aria-label="对比大类">
      <button
        v-for="item in benchmarkCategories"
        :key="item.id"
        type="button"
        role="tab"
        :aria-selected="category === item.id"
        class="inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-xs transition-colors duration-150"
        :class="
          category === item.id
            ? 'border-brand-solid bg-brand-solid text-white'
            : 'border-line-strong bg-paper text-ink-muted hover:bg-paper-3'
        "
        @click="category = item.id"
      >
        {{ item.label }}
        <span
          class="hidden text-[10px] sm:inline"
          :class="category === item.id ? 'text-white/70' : 'text-ink-subtle'"
        >
          {{ item.hint }}
        </span>
      </button>
    </div>

    <div v-if="dataset" class="mt-5 rounded border border-line bg-paper">
      <div class="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div class="min-w-0">
          <p class="text-[11px] tracking-[0.16em] text-ink-subtle uppercase">Built-in dataset</p>
          <h2 class="mt-1.5 text-lg font-semibold tracking-tight">{{ dataset.name }}</h2>
          <p class="mt-1 text-sm text-ink-muted">{{ dataset.subtitle }}</p>
          <dl class="mt-3 grid gap-2 text-xs sm:grid-cols-[auto_1fr] sm:gap-x-4">
            <dt class="text-ink-subtle">规模</dt>
            <dd class="num text-ink-muted">{{ dataset.size }}</dd>
            <dt class="text-ink-subtle">来源</dt>
            <dd class="text-ink-muted">{{ dataset.source }}</dd>
            <dt class="text-ink-subtle">结论口径</dt>
            <dd class="text-ink-muted">{{ dataset.goal }}</dd>
          </dl>
        </div>
        <div class="shrink-0 self-stretch sm:w-[320px]">
          <BenchmarkPreview :dataset="dataset" />
        </div>
      </div>
      <p class="border-t border-line px-5 py-4 text-[13px] leading-relaxed text-ink-muted">
        {{ dataset.description }}
      </p>
    </div>

    <section v-if="dataset" class="mt-7">
      <div class="flex flex-wrap items-baseline justify-between gap-3">
        <h2 class="text-base font-semibold tracking-tight">选择要对比的算法</h2>
        <p class="text-xs text-ink-subtle">
          已选 <span class="num text-ink">{{ selected.length }}</span> / {{ dataset.algorithms.length }} ·
          至少两个
        </p>
      </div>

      <div class="mt-3 grid gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-2">
        <label
          v-for="(algorithm, index) in dataset.algorithms"
          :key="algorithm.id"
          class="flex cursor-pointer gap-3 bg-paper p-4 transition-colors duration-150 hover:bg-paper-2"
          :class="[
            selected.includes(algorithm.id) ? '' : 'opacity-70',
            dataset.algorithms.length % 2 === 1 && index === dataset.algorithms.length - 1
              ? 'sm:col-span-2'
              : '',
          ]"
        >
          <input
            type="checkbox"
            class="mt-1 h-4 w-4 accent-brand"
            :checked="selected.includes(algorithm.id)"
            @change="toggle(algorithm.id)"
          />
          <span class="min-w-0">
            <span class="flex flex-wrap items-baseline justify-between gap-x-3">
              <span class="text-sm font-medium text-ink">{{ algorithm.name }}</span>
              <span class="num shrink-0 text-[11px] text-ink-subtle">{{ algorithm.params }}</span>
            </span>
            <span class="mt-1 block text-[13px] leading-relaxed text-ink-muted">{{ algorithm.note }}</span>
          </span>
        </label>
      </div>

      <div class="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center rounded bg-brand-solid px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="!canRun"
          @click="run"
        >
          {{ running ? '计算中…' : '运行对比' }}
        </button>
        <p v-if="selected.length < 2" class="text-xs text-equiv">至少选择两个算法才能对比。</p>
        <p v-else class="text-xs text-ink-subtle">固定种子，结果可复现。</p>
        <p v-if="error" role="alert" class="text-xs text-danger">{{ error }}</p>
      </div>
    </section>

    <section v-if="outcome" class="mt-9">
      <div class="rounded border border-line bg-paper-2 p-5">
        <p class="text-[11px] tracking-[0.16em] text-ink-subtle uppercase">Result</p>
        <p class="mt-2 text-[15px] leading-relaxed text-ink">{{ outcome.summary }}</p>
      </div>

      <div class="mt-4 overflow-x-auto rounded border border-line">
        <table class="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr class="bg-paper-2 text-left text-[11px] tracking-[0.08em] text-ink-subtle uppercase">
              <th v-if="hasRank" class="w-14 px-4 py-2.5 font-medium">排名</th>
              <th class="px-4 py-2.5 font-medium">算法</th>
              <th v-for="column in outcome.columns" :key="column" class="px-4 py-2.5 font-medium">
                {{ column }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in outcome.rows" :key="row.id" class="border-t border-line bg-paper">
              <td v-if="hasRank" class="px-4 py-3">
                <span
                  class="num inline-flex h-6 w-6 items-center justify-center rounded-full border text-[11px]"
                  :class="row.rank === 1 ? 'border-brand text-brand' : 'border-line-strong text-ink-subtle'"
                >
                  {{ row.rank }}
                </span>
              </td>
              <td class="px-4 py-3 whitespace-nowrap">
                <span class="inline-flex items-center gap-2 font-medium text-ink">
                  <span
                    class="inline-block h-2 w-2 shrink-0 rounded-full"
                    :style="{ background: `var(${row.colorVar})` }"
                    aria-hidden="true"
                  />
                  {{ row.name }}
                </span>
              </td>
              <td v-for="(cell, index) in row.cells" :key="index" class="px-4 py-3 text-ink-muted">
                <span :class="index < 2 ? 'num' : ''">{{ cell }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="outcome.chart" class="mt-4 rounded border border-line bg-paper p-4">
        <CompareChart :data="outcome.chart" />
      </div>

      <div v-if="outcome.scatter" class="mt-4 rounded border border-line bg-paper p-4">
        <CompareScatter :data="outcome.scatter" />
      </div>

      <ul class="mt-4 space-y-1.5 border-t border-line pt-4 text-xs leading-relaxed text-ink-subtle">
        <li v-for="note in outcome.notes" :key="note" class="flex gap-2">
          <span aria-hidden="true">·</span>
          <span>{{ note }}</span>
        </li>
      </ul>
    </section>

    <p class="mt-9 border-t border-line pt-5 text-xs leading-relaxed text-ink-subtle">
      需要自己带数据、看统计检验和复现包？回到
      <RouterLink to="/lab/data" class="text-brand hover:underline">数据</RouterLink>
      走完整的五步流程；这里只做同族算法的横向对照。
    </p>
  </section>
</template>

<style scoped>
.compare-hero {
  padding-bottom: 24px;
  border-bottom: 1px solid var(--color-line);
}

.compare-kicker {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--color-brand);
}

.compare-kicker-rule {
  width: 26px;
  height: 1px;
  background: currentColor;
  opacity: 0.65;
}

.compare-title {
  margin-top: 14px;
  max-width: 24ch;
  font-size: clamp(30px, 3.4vw, 44px);
  font-weight: 600;
  line-height: 1.14;
  letter-spacing: -0.03em;
  color: var(--color-ink);
  text-wrap: balance;
}

.compare-title em {
  font-family: var(--font-serif);
  font-style: normal;
  font-weight: 500;
  color: var(--color-brand);
  letter-spacing: 0;
}

.compare-lede {
  margin-top: 16px;
  max-width: 78ch;
  font-size: 14.5px;
  line-height: 1.8;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

@media (max-width: 560px) {
  .compare-title {
    font-size: 28px;
  }
}
</style>
