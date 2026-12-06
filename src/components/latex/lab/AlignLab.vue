<script setup lang="ts">
import { computed, ref } from 'vue'
import katex from 'katex'
import type { LabExperiment } from '@/data/latex/syllabus'
import LabCard from './LabCard.vue'

defineProps<{
  index: string
  meta: LabExperiment
}>()

type Mode = 'before' | 'after' | 'start'

const modes: { id: Mode; label: string; takeaway: string }[] = [
  {
    id: 'before',
    label: '& 在等号前',
    takeaway: '等号排成一列：最常用，也是论文里默认的写法。',
  },
  {
    id: 'after',
    label: '& 在等号后',
    takeaway: '右端对齐了，等号却歪了：只适合右端本来就要对齐的式子。',
  },
  {
    id: 'start',
    label: '& 在行首',
    takeaway: '全部左对齐，像普通段落：适合每行结构完全不同的情况。',
  },
]

const mode = ref<Mode>('before')

const rows = [
  { lhs: 'f(x)', rhs: 'x_1^2 + x_2^2' },
  { lhs: 'g(x)', rhs: '2x_1 + 3x_2' },
  { lhs: 'h(x)', rhs: 'x_1 x_2' },
]

const latex = computed(() => {
  const lines = rows.map((row) => {
    if (mode.value === 'before') return `${row.lhs} &= ${row.rhs}`
    if (mode.value === 'after') return `${row.lhs} = & ${row.rhs}`
    return `& ${row.lhs} = ${row.rhs}`
  })
  return `\\begin{aligned}\n${lines.join(' \\\\\n')}\n\\end{aligned}`
})

const current = computed(() => modes.find((item) => item.id === mode.value)!)

/** 公式由固定的几个式子拼出来，交给 KaTeX 渲染；内容变窄变宽都不需要滚动提示 */
const html = computed(() => {
  try {
    return katex.renderToString(latex.value, {
      displayMode: true,
      throwOnError: false,
      strict: false,
      trust: false,
    })
  } catch {
    return ''
  }
})
</script>

<template>
  <LabCard :index="index" :chapter-index="meta.chapterIndex" :title="meta.title" :hint="meta.hint">
    <div class="lab-chips" role="group" aria-label="对齐点位置">
      <button
        v-for="item in modes"
        :key="item.id"
        type="button"
        class="lab-chip"
        :class="{ 'is-active': mode === item.id }"
        :aria-pressed="mode === item.id"
        @click="mode = item.id"
      >
        {{ item.label }}
      </button>
    </div>

    <div class="lab-out">
      <span class="lab-math" v-html="html" />
    </div>

    <pre class="lab-src">{{ latex }}</pre>

    <template #takeaway>
      <p class="lab-take"><span class="lab-take-tag">看到什么</span>{{ current.takeaway }}</p>
    </template>
  </LabCard>
</template>

<style scoped>
.lab-math {
  display: block;
  width: 100%;
  overflow-x: auto;
  text-align: center;
}

.lab-math :deep(.katex-display) {
  margin: 0;
}
</style>
