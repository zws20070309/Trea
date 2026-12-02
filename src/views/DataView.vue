<script setup lang="ts">
import { computed } from 'vue'
import StageHeader from '@/components/layout/StageHeader.vue'
import CsvDropzone from '@/components/data/CsvDropzone.vue'
import ProfilePanel from '@/components/data/ProfilePanel.vue'
import ColumnPicker from '@/components/data/ColumnPicker.vue'
import DataTable from '@/components/data/DataTable.vue'
import { useDataStore } from '@/stores/data'
import { samples } from '@/data/samples'

const store = useDataStore()
const dataset = computed(() => store.dataset)
</script>

<template>
  <section>
    <StageHeader
      :step="1"
      title="数据"
      description="导入 CSV 或载入内置示例，确认每一列的类型、缺失情况与异常值。工具不会补齐缺失，也不会静默抽样。"
    />

    <div
      v-if="store.error"
      role="alert"
      class="mt-5 rounded border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
    >
      {{ store.error }}
    </div>

    <div v-if="dataset" class="mt-5">
      <div
        class="flex flex-wrap items-center justify-between gap-3 rounded border border-line bg-paper-2 px-4 py-3"
      >
        <p class="text-sm">
          <span class="font-medium">{{ dataset.name }}</span>
          <span class="num ml-2 text-xs text-ink-subtle">
            {{ dataset.rowCount }} 行 × {{ dataset.headers.length }} 列
          </span>
          <span class="ml-2 hidden text-[11px] text-ink-subtle sm:inline">草稿自动保存在本机</span>
        </p>
        <button
          type="button"
          class="inline-flex min-h-11 items-center px-1 text-sm text-brand hover:underline"
          @click="store.clear()"
        >
          换一份数据
        </button>
      </div>

      <div class="mt-8 space-y-9">
        <ProfilePanel :dataset="dataset" />
        <ColumnPicker />
        <DataTable :dataset="dataset" />
      </div>

      <div class="mt-9 flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <RouterLink
          v-if="store.ready"
          to="/lab/goal"
          class="inline-flex min-h-11 items-center justify-center rounded bg-brand-solid px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
        >
          下一步：选目标
        </RouterLink>
        <button
          v-else
          type="button"
          disabled
          class="inline-flex min-h-11 cursor-not-allowed items-center justify-center rounded bg-brand-solid px-5 py-2.5 text-sm font-medium text-white opacity-40"
        >
          下一步：选目标
        </button>
        <p v-if="!store.ready" class="text-xs text-ink-subtle">
          请先选定目标列与至少一个特征列。
        </p>
      </div>
    </div>

    <div v-else class="mt-8">
      <h2 class="text-base font-semibold tracking-tight">先用内置示例试一次</h2>
      <div class="mt-3 grid gap-3 sm:grid-cols-3">
        <button
          v-for="sample in samples"
          :key="sample.id"
          type="button"
          class="cursor-pointer rounded border border-line bg-paper p-4 text-left transition-colors duration-150 hover:border-brand hover:bg-brand-soft"
          @click="store.loadSample(sample.id)"
        >
          <span class="block text-sm font-medium text-ink">{{ sample.name }}</span>
          <span class="mt-1 block text-xs leading-relaxed text-ink-muted">
            {{ sample.description }}
          </span>
        </button>
      </div>

      <div class="mt-6">
        <CsvDropzone @use-builtin="store.loadSample('regression')" />
        <p class="mt-3 text-[11px] leading-relaxed text-ink-subtle">
          数据与运行结果只保存在本机浏览器（IndexedDB），不会上传；点「换一份数据」会清除本地草稿。
        </p>
      </div>
    </div>

    <div class="mt-8 rounded border border-line bg-paper-2 p-5">
      <p class="text-sm font-medium">想直接比较同族算法？</p>
      <p class="mt-1 max-w-[72ch] text-xs leading-relaxed text-ink-muted">
        优化、评价、聚类、预测四类各内置了一份可复现数据集：选两个以上同族算法，就能在同一份输入上
        直接对比指标、排序与曲线，不用自己准备 CSV。
      </p>
      <RouterLink
        to="/lab/compare"
        class="mt-3 inline-flex min-h-9 items-center gap-1 text-sm text-brand hover:underline"
      >
        去算法对比
        <span aria-hidden="true">→</span>
      </RouterLink>
    </div>
  </section>
</template>
