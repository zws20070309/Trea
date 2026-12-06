<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LabExperiment } from '@/data/latex/syllabus'
import LabCard from './LabCard.vue'

defineProps<{
  index: string
  meta: LabExperiment
}>()

type Mode = 'standard' | 'uniform' | 'grid'

const modes: { id: Mode; label: string; takeaway: string }[] = [
  {
    id: 'standard',
    label: '标准三线表',
    takeaway: '顶底粗、栏目细：表头和数据之间才有层次，读者一眼分得开。',
  },
  {
    id: 'uniform',
    label: '三条线同粗',
    takeaway: '线一样粗，层次就没了：表头和数据糊成一片。',
  },
  {
    id: 'grid',
    label: '网格线',
    takeaway: '每个格子都框起来，视线被竖线打断，数字反而更难对齐着读。',
  },
]

const mode = ref<Mode>('standard')

const head = ['模型', 'RMSE', 'MAE']
const body = [
  ['OLS', '2.31', '1.87'],
  ['Ridge', '2.28', '1.84'],
  ['Holt', '2.40', '1.96'],
]

const current = computed(() => modes.find((item) => item.id === mode.value)!)
</script>

<template>
  <LabCard :index="index" :chapter-index="meta.chapterIndex" :title="meta.title" :hint="meta.hint">
    <div class="lab-chips" role="group" aria-label="线型">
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
      <table class="lab-table" :class="`is-${mode}`">
        <thead>
          <tr>
            <th v-for="(cell, i) in head" :key="i">{{ cell }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, r) in body" :key="r">
            <td v-for="(cell, c) in row" :key="c">{{ cell }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <pre class="lab-src">顶线 1.5pt · 栏目线 0.5pt · 底线 1.5pt —— {{ current.label }}</pre>

    <template #takeaway>
      <p class="lab-take"><span class="lab-take-tag">看到什么</span>{{ current.takeaway }}</p>
    </template>
  </LabCard>
</template>

<style scoped>
.lab-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  line-height: 1.6;
  color: var(--color-ink-muted);
}

.lab-table th,
.lab-table td {
  padding: 7px 10px;
  text-align: left;
}

.lab-table th {
  font-weight: 500;
  color: var(--color-ink-subtle);
}

/* 标准三线表：顶底 1.5pt，栏目 0.5pt */
.lab-table.is-standard {
  border-top: 1.5pt solid var(--color-ink);
  border-bottom: 1.5pt solid var(--color-ink);
}

.lab-table.is-standard thead th {
  border-bottom: 0.5pt solid var(--color-ink-subtle);
}

/* 三条线同粗：层次消失 */
.lab-table.is-uniform {
  border-top: 0.5pt solid var(--color-ink);
  border-bottom: 0.5pt solid var(--color-ink);
}

.lab-table.is-uniform thead th {
  border-bottom: 0.5pt solid var(--color-ink);
}

/* 网格线：竖线也参与，视线被打断 */
.lab-table.is-grid th,
.lab-table.is-grid td {
  border: 0.5pt solid var(--color-ink-subtle);
}

.lab-table td + td,
.lab-table th + th {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
