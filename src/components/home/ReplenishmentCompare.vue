<script setup lang="ts">
import {
  runReplenishmentExperiment,
  type ReplenishmentRow,
} from '@/core/experiments/runner'
import type { ExperimentModelId } from '@/core/experiments/spec'

/** 同一销量 A、同一组第 49–60 月真值；两组的唯一区别是可用信息与决策时点 */
const comparison = runReplenishmentExperiment()
const unit = comparison.annual.unit

function rowOf(id: ExperimentModelId): ReplenishmentRow | null {
  return comparison.rows.find((row) => row.modelId === id) ?? null
}

const annualRows = [rowOf('naive'), rowOf('ols-trend')].filter(
  (row): row is ReplenishmentRow => row !== null,
)
const rollingRows = [rowOf('naive'), rowOf('ols-trend'), rowOf('drift')].filter(
  (row): row is ReplenishmentRow => row !== null,
)

const naive = rowOf('naive')
const ols = rowOf('ols-trend')

function fmt(value: number | null | undefined, digits = 2): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—'
}

function rank(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `第 ${value} 名` : '—'
}
</script>

<template>
  <section
    class="mt-6 border border-line bg-paper p-4 sm:p-6"
    aria-labelledby="replenishment-title"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="replenishment-title" class="text-base font-semibold tracking-tight text-ink">
        年初一次订货 / 每月补货
      </h2>
      <p class="text-xs text-ink-subtle">同一份销量 · 同一组第 49–60 月真值</p>
    </div>

    <p class="mt-2 max-w-[78ch] text-sm leading-relaxed text-ink-muted">
      改变的是可用信息与决策时点，不是数据或模型：年初一次只在第 48 月末拍板 12
      期；每月补货在每个目标月只用到上一个月为止的数据，外推 1 期。
    </p>

    <div class="mt-3 grid gap-3 sm:grid-cols-2">
      <section class="min-w-0 border border-line bg-paper-2 p-3" aria-labelledby="annual-title">
        <h3 id="annual-title" class="text-sm font-medium text-ink">年初一次订货</h3>
        <p class="mt-0.5 text-[11px] leading-relaxed text-ink-subtle">
          第 48 月末冻结 12 期，之后不再看新数据
        </p>
        <dl class="mt-2 divide-y divide-line">
          <div
            v-for="row in annualRows"
            :key="`annual-${row.modelId}`"
            class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1.5"
          >
            <dt class="text-[12.5px] text-ink">{{ row.name }}</dt>
            <dd class="num shrink-0 text-sm text-ink">
              {{ fmt(row.annualRmse) }} {{ unit }}
              <span class="text-[10.5px] text-ink-subtle">{{ rank(row.annualRank) }}</span>
            </dd>
          </div>
        </dl>
      </section>

      <section class="min-w-0 border border-line bg-paper-2 p-3" aria-labelledby="rolling-title">
        <h3 id="rolling-title" class="text-sm font-medium text-ink">每月补货</h3>
        <p class="mt-0.5 text-[11px] leading-relaxed text-ink-subtle">
          每个目标月只用此前数据，外推 1 期后再看下一个月
        </p>
        <dl class="mt-2 divide-y divide-line">
          <div
            v-for="row in rollingRows"
            :key="`rolling-${row.modelId}`"
            class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1.5"
          >
            <dt class="text-[12.5px] text-ink">{{ row.name }}</dt>
            <dd class="num shrink-0 text-sm text-ink">
              {{ fmt(row.rollingRmse) }} {{ unit }}
              <span class="text-[10.5px] text-ink-subtle">{{ rank(row.rollingRank) }}</span>
            </dd>
          </div>
        </dl>
      </section>
    </div>

    <p v-if="naive && ols" class="mt-3 text-sm leading-relaxed text-ink">
      名次反转：Naive 末值从{{ rank(naive.annualRank) }}变为{{ rank(naive.rollingRank) }}，OLS
      趋势从{{ rank(ols.annualRank) }}变为{{ rank(ols.rollingRank) }}。Naive 的 RMSE 从
      {{ fmt(naive.annualRmse) }} 件降到 {{ fmt(naive.rollingRmse) }} 件，OLS 从
      {{ fmt(ols.annualRmse) }} 件变为 {{ fmt(ols.rollingRmse) }} 件。
    </p>

    <p class="mt-2 max-w-[78ch] text-[11px] leading-relaxed text-ink-subtle">
      这里只在上表列出的候选（Naive 末值、OLS 趋势、Drift 漂移）之间比较；不宣称末值或任何单法是七法全场第一。单位：{{ unit }}，RMSE
      越小越好。{{ comparison.method }}
    </p>
  </section>
</template>
