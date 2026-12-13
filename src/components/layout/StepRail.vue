<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import LabEntry from '@/components/lab/LabEntry.vue'
import { steps } from '@/router/steps'
import { useDataStore } from '@/stores/data'

const route = useRoute()
const data = useDataStore()

/** 算法对比是独立布局：不挂五步导航，也不在五步里点亮任何一步 */
const isCompare = computed(() => route.path === '/lab/compare')

const activePath = computed(() => {
  if (isCompare.value) return ''
  const matched = [...steps]
    .sort((a, b) => b.path.length - a.path.length)
    .find((s) => route.path.startsWith(s.path))
  return matched?.path ?? ''
})

const datasetLine = computed(() => {
  if (!data.dataset) return '尚未载入数据'
  return `${data.dataset.name} · ${data.dataset.rowCount} 行 × ${data.dataset.headers.length} 列`
})

/** 走到第几步：之前的步骤算「已完成」，序号圆点填实 */
const activeIndex = computed(() => steps.find((step) => step.path === activePath.value)?.index ?? 0)
</script>

<template>
  <div v-if="isCompare" class="border-b border-line bg-paper-2 lg:sticky lg:top-[69px] lg:w-full lg:border-b-0">
    <LabEntry active="builtin" />

    <div class="px-4 py-4">
      <p class="text-xs font-medium text-ink-muted">独立实验 · 不在五步判定里</p>
      <p class="mt-1.5 text-xs leading-relaxed text-ink-subtle">
        这里只比较同族算法，不读取你的草稿，也不产生可导出的结论。想带自己的数据走完整流程，回到「分析我的数据」。
      </p>
      <RouterLink
        to="/lab/data"
        class="mt-3 inline-flex min-h-10 items-center rounded border border-line-strong bg-paper px-3 text-xs text-ink-muted transition-colors duration-150 hover:border-brand hover:text-brand"
      >
        去五步判定
        <span aria-hidden="true" class="ml-1.5">→</span>
      </RouterLink>
    </div>
  </div>

  <nav
    v-else
    aria-label="步骤"
    class="border-b border-line bg-paper-2 lg:sticky lg:top-[69px] lg:w-full lg:border-b-0"
  >
    <LabEntry active="mine" />

    <ol
      class="grid grid-cols-5 gap-1 px-3 py-2 lg:flex lg:w-full lg:flex-col lg:flex-nowrap lg:gap-0.5 lg:px-4 lg:py-6"
    >
      <li v-for="step in steps" :key="step.path">
        <RouterLink
          :to="step.path"
          :aria-current="activePath === step.path ? 'page' : undefined"
          class="relative flex min-h-11 items-center justify-center gap-1.5 rounded px-1 py-1.5 text-[13px] whitespace-nowrap transition-colors duration-150 lg:justify-start lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-sm"
          :class="
            activePath === step.path
              ? 'bg-brand-soft font-medium text-brand'
              : 'text-ink-muted hover:bg-paper-3 hover:text-ink'
          "
        >
          <span
            v-if="activePath === step.path"
            class="absolute bottom-1 left-1/2 h-0.5 w-4 -translate-x-1/2 rounded-full bg-brand lg:hidden"
            aria-hidden="true"
          />
          <span
            v-if="activePath === step.path"
            class="absolute left-0 top-1/2 hidden h-5 w-0.5 -translate-y-1/2 rounded-full bg-brand lg:block"
            aria-hidden="true"
          />
          <span
            class="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] transition-colors duration-150"
            :class="
              activePath === step.path
                ? 'border-brand text-brand'
                : activeIndex > 0 && step.index < activeIndex
                  ? 'border-brand/40 bg-brand-soft text-brand'
                  : 'border-line-strong text-ink-subtle'
            "
          >
            {{ step.index }}
          </span>
          <span>{{ step.label }}</span>
          <span v-if="activePath === step.path" class="hidden text-xs font-normal lg:inline">
            {{ step.hint }}
          </span>
        </RouterLink>
      </li>
    </ol>

    <RouterLink
      to="/lab/compare"
      class="mx-3 mt-2 flex min-h-11 items-center justify-center gap-2 rounded border px-3 text-[13px] transition-colors duration-150 lg:mx-4 lg:mt-2 lg:justify-start lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-sm"
      :class="'border-line bg-paper text-ink-muted hover:border-line-strong hover:text-ink'"
    >
      <span class="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line-strong text-[10px] text-ink-subtle">
        ↔
      </span>
      <span>算法对比</span>
      <span class="hidden text-[11px] text-ink-subtle lg:inline">独立实验</span>
    </RouterLink>

    <div class="hidden border-t border-line px-4 py-4 lg:block">
      <p class="text-xs font-medium text-ink-muted">当前数据</p>
      <p class="mt-1 text-xs leading-relaxed break-words text-ink-subtle">{{ datasetLine }}</p>
      <p class="mt-3 border-t border-line pt-3 text-xs leading-relaxed text-ink-subtle">
        本地计算，数据不上传；结论页的每个数字都能复算。
      </p>
    </div>
  </nav>
</template>
