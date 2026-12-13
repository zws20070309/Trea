<script setup lang="ts">
import { computed } from 'vue'
import { useDataStore } from '@/stores/data'

/**
 * 实验室的两个并列入口：
 * - 内置实验：四类内置数据上的算法对比，独立于五步流程，不读取本地草稿；
 * - 我的数据：导入 CSV 后走「数据 → 目标 → 模型 → 结论 → 导出」。
 * 当前数据标签只挂在「我的数据」一侧，内置实验旁不出现任何用户数据。
 */
const props = defineProps<{ active: 'builtin' | 'mine' }>()

const data = useDataStore()

/** 「租金（多元回归）」→「租金」，用于「返回我的租金草稿」 */
const draftName = computed(() => {
  const name = data.dataset?.name ?? ''
  return name.replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '').trim() || '数据'
})

const draftSize = computed(() => {
  if (!data.dataset) return ''
  return `${data.dataset.rowCount} 行 × ${data.dataset.headers.length} 列`
})
</script>

<template>
  <nav aria-label="实验室入口" class="lab-entry">
    <RouterLink
      to="/lab/compare"
      class="lab-entry-card"
      :class="props.active === 'builtin' ? 'is-active' : ''"
      :aria-current="props.active === 'builtin' ? 'page' : undefined"
    >
      <span class="lab-entry-kicker num">01 / Built-in</span>
      <span class="lab-entry-title">用内置案例练习</span>
      <span class="lab-entry-hint">
        四类内置数据、固定种子；选两个以上同族算法即可对照。不读取也不改你的草稿。
      </span>
    </RouterLink>

    <RouterLink
      to="/lab/data"
      class="lab-entry-card"
      :class="props.active === 'mine' ? 'is-active' : ''"
      :aria-current="props.active === 'mine' ? 'page' : undefined"
    >
      <span class="lab-entry-kicker num">02 / My data</span>
      <span class="lab-entry-title">分析我的数据</span>
      <span class="lab-entry-hint">
        导入 CSV 或载入示例，走完整五步：数据 → 目标 → 模型 → 结论 → 导出。
      </span>
      <span v-if="data.dataset" class="lab-entry-draft num">草稿：{{ draftName }} · {{ draftSize }}</span>
    </RouterLink>

    <RouterLink
      v-if="data.dataset && props.active === 'builtin'"
      to="/lab/data"
      class="lab-entry-back"
    >
      <span aria-hidden="true">↩</span>
      返回我的{{ draftName }}草稿
      <span class="num lab-entry-back-meta">{{ draftSize }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.lab-entry {
  display: grid;
  gap: 6px;
  padding: 10px 12px 0;
}

.lab-entry-card {
  display: grid;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid var(--color-line);
  border-radius: 3px;
  background: var(--color-paper);
  transition:
    border-color 150ms ease,
    background-color 150ms ease;
}

.lab-entry-card:hover {
  border-color: var(--color-line-strong);
  background: var(--color-paper-2);
}

.lab-entry-card.is-active {
  border-color: var(--color-brand);
  background: var(--color-brand-soft);
}

.lab-entry-kicker {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--color-ink-subtle);
}

.lab-entry-card.is-active .lab-entry-kicker {
  color: var(--color-brand);
}

.lab-entry-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--color-ink);
}

.lab-entry-card.is-active .lab-entry-title {
  color: var(--color-brand);
}

.lab-entry-hint {
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--color-ink-muted);
}

.lab-entry-draft {
  margin-top: 2px;
  font-size: 10.5px;
  color: var(--color-ink-subtle);
}

.lab-entry-back {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 6px;
  padding: 7px 4px 0;
  font-size: 12px;
  color: var(--color-brand);
}

.lab-entry-back:hover {
  text-decoration: underline;
}

.lab-entry-back-meta {
  margin-left: auto;
  font-size: 10.5px;
  color: var(--color-ink-subtle);
}

@media (max-width: 1023px) {
  .lab-entry {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 10px 12px 4px;
  }

  .lab-entry-back {
    grid-column: 1 / -1;
    padding: 2px 4px 0;
  }
}
</style>
