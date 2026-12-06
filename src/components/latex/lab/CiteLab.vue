<script setup lang="ts">
import { ref } from 'vue'
import type { LabExperiment } from '@/data/latex/syllabus'
import LabCard from './LabCard.vue'

defineProps<{
  index: string
  meta: LabExperiment
}>()

interface Sentence {
  text: string
  key: string
  entry: string
}

const sentences: Record<string, Sentence> = {
  method: {
    text: '方法见',
    key: 'holland1975',
    entry: 'Holland J H. Adaptation in natural and artificial systems[M]. Ann Arbor: University of Michigan Press, 1975.',
  },
  data: {
    text: '数据见',
    key: 'uci_iris',
    entry: 'UCI Machine Learning Repository. Iris data set[EB/OL]. (2024-01-01)[2026-11-20]. https://archive.ics.uci.edu/dataset/53/iris.',
  },
  standard: {
    text: '标准见',
    key: 'gbt7714',
    entry: '国家质量监督检验检疫总局, 中国国家标准化管理委员会. 信息与文献 参考文献著录规则: GB/T 7714—2015[S]. 北京: 中国标准出版社, 2015.',
  },
}

/** 正文里的先后顺序：编号就是它在正文里第几个被引用 */
const order = ref(['method', 'data', 'standard'])

function move(index: number, delta: number): void {
  const target = index + delta
  if (target < 0 || target >= order.value.length) return
  const next = [...order.value]
  const [moved] = next.splice(index, 1)
  next.splice(target, 0, moved!)
  order.value = next
}
</script>

<template>
  <LabCard :index="index" :chapter-index="meta.chapterIndex" :title="meta.title" :hint="meta.hint">
    <div class="lab-rows">
      <div v-for="(id, i) in order" :key="id" class="lab-row">
        <span class="lab-row-num num">[{{ i + 1 }}]</span>
        <span class="lab-row-text">
          {{ sentences[id]!.text }}
          <code>\cite{{ '{' }}{{ sentences[id]!.key }}{{ '}' }}</code>
        </span>
        <span class="lab-row-actions">
          <button
            type="button"
            class="lab-step"
            :disabled="i === 0"
            :aria-label="`把「${sentences[id]!.text}」上移`"
            @click="move(i, -1)"
          >
            ↑
          </button>
          <button
            type="button"
            class="lab-step"
            :disabled="i === order.length - 1"
            :aria-label="`把「${sentences[id]!.text}」下移`"
            @click="move(i, 1)"
          >
            ↓
          </button>
        </span>
      </div>
    </div>

    <div class="lab-out is-list">
      <p class="lab-para">
        <template v-for="(id, i) in order" :key="id">
          {{ sentences[id]!.text }} <span class="lab-cite num">[{{ i + 1 }}]</span
          ><template v-if="i < order.length - 1">，</template>
        </template>
        。
      </p>
      <ol class="lab-refs">
        <li v-for="(id, i) in order" :key="id">
          <span class="lab-cite num">[{{ i + 1 }}]</span>
          {{ sentences[id]!.entry }}
        </li>
      </ol>
    </div>

    <template #takeaway>
      <p class="lab-take">
        <span class="lab-take-tag">看到什么</span>国标按首次出现顺序编号：正文里谁先被引，谁就是 [1]；调换顺序，文献表跟着重排。
      </p>
    </template>
  </LabCard>
</template>

<style scoped>
.lab-rows {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lab-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--color-line);
  background: var(--color-paper-2);
}

.lab-row-num {
  flex: 0 0 auto;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--color-proof);
}

.lab-row-text {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 13px;
  color: var(--color-ink);
}

.lab-row-text code {
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--color-ink-muted);
}

.lab-row-actions {
  display: flex;
  flex: 0 0 auto;
  gap: 4px;
}

.lab-step {
  width: 24px;
  height: 24px;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  background: var(--color-paper);
  color: var(--color-ink-muted);
  font-size: 12px;
  line-height: 1;
  transition:
    color 150ms ease,
    border-color 150ms ease;
}

.lab-step:hover:not(:disabled) {
  border-color: var(--color-proof);
  color: var(--color-proof);
}

.lab-step:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.lab-out.is-list {
  align-items: stretch;
  justify-content: flex-start;
  flex-direction: column;
  gap: 10px;
}

.lab-para {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--color-ink);
}

.lab-cite {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--color-proof);
}

.lab-refs {
  margin: 0;
  padding: 10px 0 0;
  border-top: 1px dashed var(--color-line);
  list-style: none;
  font-size: 12px;
  line-height: 1.7;
  color: var(--color-ink-muted);
}

.lab-refs li + li {
  margin-top: 6px;
}
</style>
