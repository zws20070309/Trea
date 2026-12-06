<script setup lang="ts">
import { useDataStore } from '@/stores/data'

const store = useDataStore()
</script>

<template>
  <section aria-labelledby="picker-title">
    <h2 id="picker-title" class="text-base font-semibold tracking-tight">选择列</h2>
    <p class="mt-1 text-xs text-ink-subtle">
      目标列必须是数值。指定时间列会锁定预测模式，否则走解释模式。
    </p>

    <div class="mt-4 grid gap-4 sm:grid-cols-2">
      <label class="block">
        <span class="text-sm text-ink">目标列</span>
        <select
          class="mt-1.5 min-h-11 w-full rounded border border-line-strong bg-paper px-3 py-2 text-sm"
          :value="store.target ?? ''"
          @change="store.setTarget(($event.target as HTMLSelectElement).value || null)"
        >
          <option v-for="column in store.numericColumns" :key="column.name" :value="column.name">
            {{ column.name }}
          </option>
        </select>
      </label>

      <label class="block">
        <span class="text-sm text-ink">时间列（可选）</span>
        <select
          class="mt-1.5 min-h-11 w-full rounded border border-line-strong bg-paper px-3 py-2 text-sm"
          :value="store.timeColumn ?? ''"
          @change="store.setTimeColumn(($event.target as HTMLSelectElement).value || null)"
        >
          <option value="">不使用（解释模式）</option>
          <option v-for="column in store.dateColumns" :key="column.name" :value="column.name">
            {{ column.name }}
          </option>
        </select>
      </label>
    </div>

    <fieldset v-if="!store.isTimeSeries" class="mt-4">
      <legend class="text-sm text-ink">特征列</legend>
      <div class="mt-2 flex flex-wrap gap-x-5 gap-y-2">
        <label
          v-for="column in store.numericColumns"
          :key="column.name"
          class="flex items-center gap-2 text-sm"
          :class="column.name === store.target ? 'opacity-40' : 'cursor-pointer'"
        >
          <input
            type="checkbox"
            class="h-4 w-4 accent-brand"
            :disabled="column.name === store.target"
            :checked="store.features.includes(column.name)"
            @change="store.toggleFeature(column.name)"
          />
          <span>{{ column.name }}</span>
        </label>
      </div>
      <p v-if="store.numericColumns.length < 2" class="mt-2 text-xs text-equiv">
        至少需要两个数值列（一个目标、一个特征）。
      </p>
    </fieldset>

    <p v-else class="mt-4 text-xs text-ink-subtle">
      预测模式：只使用「{{ store.target }}」这一条序列，特征列不参与。
    </p>
  </section>
</template>
