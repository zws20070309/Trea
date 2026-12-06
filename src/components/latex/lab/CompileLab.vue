<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LabExperiment } from '@/data/latex/syllabus'
import LabCard from './LabCard.vue'

defineProps<{
  index: string
  meta: LabExperiment
}>()

/** 编译到第几次：目录与交叉引用要读上一轮写进 .aux 的编号 */
const pass = ref(1)

const rows = [
  { label: '目录页码', states: ['（空）', '1 · 2 · 3', '1 · 2 · 3'] },
  { label: '交叉引用', states: ['??', '??', '图 1'] },
]

const takeaways = [
  '第一次编译：目录还没生成，交叉引用是 ??。',
  '第二次编译：目录拿到页码了，交叉引用还在读上一轮的编号。',
  '第三次编译：交叉引用也对了——所以「编译两次」是最低要求。',
]

const current = computed(() => takeaways[pass.value - 1] ?? takeaways[0]!)

function isResolved(value: string): boolean {
  return value !== '??' && value !== '（空）'
}
</script>

<template>
  <LabCard :index="index" :chapter-index="meta.chapterIndex" :title="meta.title" :hint="meta.hint">
    <div class="lab-chips" role="group" aria-label="编译次数">
      <button
        v-for="n in 3"
        :key="n"
        type="button"
        class="lab-chip"
        :class="{ 'is-active': pass === n }"
        :aria-pressed="pass === n"
        @click="pass = n"
      >
        第 {{ n }} 次
      </button>
    </div>

    <div class="lab-out is-list">
      <div v-for="row in rows" :key="row.label" class="lab-state">
        <span class="lab-state-label">{{ row.label }}</span>
        <span class="lab-state-value num" :class="{ 'is-ok': isResolved(row.states[pass - 1]!) }">
          {{ row.states[pass - 1] }}
        </span>
      </div>
    </div>

    <pre class="lab-src">pdflatex main.tex   # 第 {{ pass }} 次编译</pre>

    <template #takeaway>
      <p class="lab-take"><span class="lab-take-tag">看到什么</span>{{ current }}</p>
    </template>
  </LabCard>
</template>

<style scoped>
.lab-out.is-list {
  align-items: stretch;
  justify-content: center;
  flex-direction: column;
  gap: 10px;
}

.lab-state {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 8px 10px;
  border: 1px solid var(--color-line);
  background: var(--color-paper-2);
}

.lab-state-label {
  font-size: 13px;
  color: var(--color-ink-muted);
}

.lab-state-value {
  font-family: var(--font-mono);
  font-size: 12.5px;
  color: var(--color-proof);
}

.lab-state-value.is-ok {
  color: var(--color-ink);
}
</style>
