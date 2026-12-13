<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import BenchmarkPreview from '@/components/lab/BenchmarkPreview.vue'
import CompareChart from '@/components/lab/CompareChart.vue'
import CompareScatter from '@/components/lab/CompareScatter.vue'
import { runBenchmark, type CompareOutcome } from '@/core/compare'
import {
  benchmarkCategories,
  datasetsFor,
  type BenchmarkCategoryId,
} from '@/data/benchmarks'

const SEED = 20261202

const category = ref<BenchmarkCategoryId>('optimization')
const dataset = computed(() => datasetsFor(category.value)[0] ?? null)
const selected = ref<string[]>([])
const outcome = ref<CompareOutcome | null>(null)
const running = ref(false)
const error = ref('')

/** 运行前复制的配置：数据标识与方法清单；之后改勾选不会改到这次结果 */
const ranIds = ref<string[] | null>(null)
const ranDatasetId = ref<string | null>(null)
const resultsHeading = ref<HTMLElement | null>(null)
let runToken = 0

function sameIds(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const left = [...a].sort()
  const right = [...b].sort()
  return left.every((id, index) => id === right[index])
}

watch(
  dataset,
  (next) => {
    selected.value = next ? next.algorithms.map((algorithm) => algorithm.id) : []
    outcome.value = null
    ranIds.value = null
    ranDatasetId.value = null
    error.value = ''
  },
  { immediate: true },
)

/** 勾选一改，旧榜立即过期：不再展示旧摘要、旧表格与旧图 */
watch(selected, (ids) => {
  if (running.value) {
    // 运行还没返回：作废这一次，晚到的结果不能落到新勾选上
    runToken++
    running.value = false
  }
  if (ranIds.value && !sameIds(ranIds.value, ids)) error.value = ''
})

const canRun = computed(() => selected.value.length >= 2 && !running.value)
const hasRank = computed(() => outcome.value?.rows.some((row) => row.rank !== undefined) ?? false)

/** 结果只对「这次实际跑过的数据 + 方法」有效 */
const outcomeMatches = computed(() => {
  if (!outcome.value || !dataset.value || !ranIds.value) return false
  return ranDatasetId.value === dataset.value.id && sameIds(ranIds.value, selected.value)
})

/** 跑过一次、但勾选已经变了：显示失效提示，而不是旧结论 */
const invalidated = computed(() => ranIds.value !== null && !outcomeMatches.value)

/** 同值并列：这些名次不止一行，界面上与 core 的并列规则保持一致 */
const tieRanks = computed(() => {
  const counts = new Map<number, number>()
  for (const row of outcome.value?.rows ?? []) {
    if (row.rank === undefined) continue
    counts.set(row.rank, (counts.get(row.rank) ?? 0) + 1)
  }
  return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([rank]) => rank))
})

const runConfigMethods = computed(() =>
  (dataset.value?.algorithms ?? [])
    .filter((algorithm) => selected.value.includes(algorithm.id))
    .map((algorithm) => algorithm.name),
)

/** 实验室总表：四类内置数据、可对比算法与评测口径，点一行切换 */
const categoryRows = computed(() =>
  benchmarkCategories.map((item) => {
    const builtIn = datasetsFor(item.id)[0] ?? null
    return {
      id: item.id,
      label: item.label,
      hint: item.hint,
      dataset: builtIn?.name ?? '—',
      algorithms: builtIn?.algorithms.map((algorithm) => algorithm.name).join(' / ') ?? '—',
      goal: builtIn?.goal ?? '—',
    }
  }),
)

const ranMethodNames = computed(() => (outcome.value?.rows ?? []).map((row) => row.name))

function toggle(id: string): void {
  selected.value = selected.value.includes(id)
    ? selected.value.filter((item) => item !== id)
    : [...selected.value, id]
}

async function run(): Promise<void> {
  const currentDataset = dataset.value
  if (!currentDataset || !canRun.value) return
  const token = ++runToken
  // 运行前复制配置：数据集、方法清单都与之后的勾选解耦
  const ids = [...selected.value]
  const datasetId = currentDataset.id
  running.value = true
  error.value = ''
  // 让按钮先进入“计算中”状态，再跑同步计算
  await new Promise((resolve) => window.setTimeout(resolve, 40))
  try {
    const next = runBenchmark(currentDataset, ids, SEED)
    if (token !== runToken) return
    outcome.value = next
    ranIds.value = ids
    ranDatasetId.value = datasetId
    await nextTick()
    // 完成后把焦点送到结果标题，键盘与读屏用户不用再找
    resultsHeading.value?.focus()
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
        这是独立实验，不在五步判定里：优化、评价、聚类、预测四类各内置一份可复现的数据集。
        先选方向，再挑两个以上同族算法，在同一份输入上跑完，直接看指标、排序和曲线的差别。
        这里不读取你的本地草稿，也不会上传任何数据。
      </p>
    </header>

    <div class="mt-7 overflow-x-auto rounded border border-line" tabindex="0" role="region" aria-label="四类内置实验（可横向滚动）">
      <table class="w-full min-w-[720px] border-collapse text-sm">
        <caption class="sr-only">四类内置实验：数据集、可对比算法与评测口径；点一行切换</caption>
        <thead class="bg-paper-3 text-left text-[11px] tracking-[0.08em] text-ink-subtle uppercase">
          <tr>
            <th scope="col" class="px-4 py-2.5 font-medium">大类</th>
            <th scope="col" class="px-4 py-2.5 font-medium">内置数据集</th>
            <th scope="col" class="px-4 py-2.5 font-medium">可对比算法</th>
            <th scope="col" class="px-4 py-2.5 font-medium">评测口径</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in categoryRows"
            :key="row.id"
            tabindex="0"
            class="cursor-pointer border-t border-line transition-colors duration-150 hover:bg-paper-2"
            :class="category === row.id ? 'bg-brand-soft' : ''"
            :aria-selected="category === row.id"
            @click="category = row.id"
            @keydown.enter.prevent="category = row.id"
            @keydown.space.prevent="category = row.id"
          >
            <th scope="row" class="px-4 py-2.5 text-left font-medium whitespace-nowrap">
              <span :class="category === row.id ? 'text-brand' : 'text-ink'">{{ row.label }}</span>
              <span class="mt-0.5 block text-[11px] font-normal text-ink-subtle">{{ row.hint }}</span>
            </th>
            <td class="px-4 py-2.5 text-ink-muted">{{ row.dataset }}</td>
            <td class="px-4 py-2.5 text-xs text-ink-muted">{{ row.algorithms }}</td>
            <td class="px-4 py-2.5 text-xs text-ink-muted">{{ row.goal }}</td>
          </tr>
        </tbody>
      </table>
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

      <div class="mt-5 rounded border border-line bg-paper-2 px-4 py-3">
        <p class="text-xs font-medium text-ink-muted">运行前会复制这份配置</p>
        <dl class="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-[auto_1fr]">
          <dt class="text-ink-subtle">数据</dt>
          <dd class="text-ink">{{ dataset.name }}（内置，固定种子 {{ SEED }}）</dd>
          <dt class="text-ink-subtle">方法</dt>
          <dd class="text-ink">
            <span v-if="runConfigMethods.length > 0">{{ runConfigMethods.join('、') }}</span>
            <span v-else class="text-equiv">还没有勾选方法</span>
          </dd>
        </dl>
        <p class="mt-2 text-[11px] leading-relaxed text-ink-subtle">
          运行后再改勾选，旧榜立即失效：旧摘要、旧表格和旧图都不会继续展示。
        </p>
      </div>

      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center rounded bg-brand-solid px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="!canRun"
          @click="run"
        >
          {{ running ? '计算中…' : '运行对比' }}
        </button>
        <p v-if="selected.length < 2" class="text-xs text-equiv">
          至少选择两个算法才能对比：少于两个就没有参照，排行榜只剩一行。
        </p>
        <p v-else class="text-xs text-ink-subtle">固定种子，结果可复现。</p>
        <p v-if="error" role="alert" class="text-xs text-danger">{{ error }}</p>
      </div>

      <p
        v-if="invalidated"
        role="status"
        class="mt-4 rounded border border-equiv/40 bg-equiv-soft px-4 py-3 text-xs leading-relaxed text-equiv"
      >
        候选已变化：上一次的结果已经过期，旧摘要、旧排行榜与旧图都不再展示。重新运行后才会生成与新勾选一致的结果。
      </p>
    </section>

    <section v-if="outcome && outcomeMatches" class="mt-9">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="compare-results"
          ref="resultsHeading"
          tabindex="-1"
          class="scroll-mt-24 text-base font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
        >
          本次结果
        </h2>
        <p class="text-xs text-ink-subtle">
          实际运行 <span class="num text-ink">{{ outcome.rows.length }}</span> 个方法 · 摘要只描述这些方法
        </p>
      </div>

      <div class="mt-3 rounded border border-line bg-paper-2 p-5">
        <p class="text-[11px] tracking-[0.16em] text-ink-subtle uppercase">Summary</p>
        <p class="mt-2 text-[15px] leading-relaxed text-ink">{{ outcome.summary }}</p>
        <p class="num mt-2 text-xs text-ink-subtle">
          本次运行：{{ ranMethodNames.join('、') }} · 种子 {{ SEED }}
        </p>
      </div>

      <div class="mt-4 overflow-x-auto rounded border border-line">
        <table class="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr class="bg-paper-2 text-left text-[11px] tracking-[0.08em] text-ink-subtle uppercase">
              <th v-if="hasRank" class="w-20 px-4 py-2.5 font-medium">排名</th>
              <th class="px-4 py-2.5 font-medium">算法</th>
              <th v-for="column in outcome.columns" :key="column" class="px-4 py-2.5 font-medium">
                {{ column }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in outcome.rows" :key="row.id" class="border-t border-line bg-paper">
              <td v-if="hasRank" class="px-4 py-3">
                <span class="inline-flex items-center gap-1.5">
                  <span
                    class="num inline-flex h-6 w-6 items-center justify-center rounded-full border text-[11px]"
                    :class="row.rank === 1 ? 'border-brand text-brand' : 'border-line-strong text-ink-subtle'"
                  >
                    {{ row.rank }}
                  </span>
                  <span
                    v-if="row.rank !== undefined && tieRanks.has(row.rank)"
                    class="text-[10px] text-ink-subtle"
                  >
                    并列
                  </span>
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

      <p v-if="tieRanks.size > 0" class="mt-2 text-xs leading-relaxed text-ink-subtle">
        同值并列：指标相同的算法共享同一名次，下一名跳号；摘要与表格使用同一条并列规则。
      </p>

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
      走完整的五步流程；这里只做同族算法的横向对照，不产生可导出的结论。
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
