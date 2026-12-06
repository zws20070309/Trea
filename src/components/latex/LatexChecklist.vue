<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ChecklistItem } from '@/data/latex/syllabus'

const props = defineProps<{
  items: ChecklistItem[]
}>()

/** 状态只留在组件内，不写 localStorage——站点的持久化只服务对比实验室 */
const done = ref<Set<string>>(new Set())

const remaining = computed(() => props.items.length - done.value.size)
const finished = computed(() => remaining.value === 0)

function toggle(id: string, checked: boolean): void {
  const next = new Set(done.value)
  if (checked) next.add(id)
  else next.delete(id)
  done.value = next
}

function reset(): void {
  done.value = new Set()
}
</script>

<template>
  <section class="lc" aria-label="交稿前检查清单">
    <header class="lc-head">
      <p class="lc-kicker">
        <span class="lc-kicker-rule" aria-hidden="true" />
        Checklist / 交稿前
      </p>
      <p class="lc-progress num" :class="{ 'is-done': finished }">
        <span class="lc-done">{{ props.items.length - remaining }}</span>
        <span class="lc-sep">/</span>
        <span>{{ props.items.length }}</span>
        <span class="lc-progress-note">{{ finished ? '全部核过，可以交了' : '项已核' }}</span>
      </p>
    </header>

    <ul class="lc-list">
      <li v-for="item in items" :key="item.id" class="lc-row">
        <label class="lc-label">
          <input
            type="checkbox"
            class="sr-only"
            :checked="done.has(item.id)"
            @change="toggle(item.id, ($event.target as HTMLInputElement).checked)"
          />
          <span class="lc-box" aria-hidden="true" />
          <span class="lc-text">
            <span class="lc-label-text">{{ item.label }}</span>
            <span class="lc-hint">{{ item.hint }}</span>
          </span>
        </label>
      </li>
    </ul>

    <footer class="lc-foot">
      <button type="button" class="lc-reset" :disabled="done.size === 0" @click="reset">
        重置清单
      </button>
    </footer>
  </section>
</template>

<style scoped>
.lc {
  border: 1px solid var(--color-line);
  background: var(--color-paper);
}

.lc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-paper-2);
}

.lc-kicker {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-proof);
}

.lc-kicker-rule {
  width: 22px;
  height: 1px;
  background: currentColor;
  opacity: 0.6;
}

.lc-progress {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  margin: 0;
  font-family: var(--font-serif);
  font-size: 24px;
  line-height: 1;
  color: var(--color-ink-subtle);
}

.lc-done {
  color: var(--color-proof);
}

.lc-sep {
  color: var(--color-line-strong);
}

.lc-progress-note {
  margin-left: 10px;
  font-family: var(--font-sans);
  font-size: 11px;
  letter-spacing: 0.04em;
  color: var(--color-ink-subtle);
}

.lc-progress.is-done .lc-progress-note {
  color: var(--color-proof);
}

.lc-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* 宽屏两列，缩短纵向长度；第二项位于第一行，去掉它继承来的分隔线 */
@media (min-width: 1000px) {
  .lc-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 44px;
  }

  .lc-row:nth-child(2) {
    border-top: 0;
  }
}

.lc-row + .lc-row {
  border-top: 1px solid var(--color-line);
}

.lc-label {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 13px 18px;
  cursor: pointer;
}

.lc-label:hover {
  background: var(--color-paper-2);
}

.lc-label:has(> input.sr-only:focus-visible) {
  outline: 2px solid var(--color-brand);
  outline-offset: -2px;
}

/* 视觉上隐藏的原生复选框由外层标签承担焦点提示，不重造开关 */
.lc-box {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  margin-top: 2px;
  border: 1px solid var(--color-line-strong);
  background: var(--color-paper);
  transition:
    border-color 150ms ease,
    background-color 150ms ease;
}

.lc-label:hover .lc-box {
  border-color: var(--color-proof);
}

.lc-label:has(> input.sr-only:checked) .lc-box {
  border-color: var(--color-proof);
  background: var(--color-proof);
}

/* 勾选后用纸色画一个对勾，避免引入图标库 */
.lc-label:has(> input.sr-only:checked) .lc-box::after {
  content: '';
  display: block;
  width: 8px;
  height: 4px;
  margin: 3px auto 0;
  border-left: 1.5px solid var(--color-paper);
  border-bottom: 1.5px solid var(--color-paper);
  transform: rotate(-45deg);
}

.lc-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.lc-label-text {
  font-size: 14px;
  color: var(--color-ink-subtle);
  transition: color 150ms ease;
}

.lc-label:has(> input.sr-only:checked) .lc-label-text {
  color: var(--color-ink);
}

.lc-hint {
  font-size: 12px;
  line-height: 1.6;
  color: var(--color-ink-subtle);
}

.lc-foot {
  display: flex;
  justify-content: flex-end;
  padding: 12px 18px;
  border-top: 1px solid var(--color-line);
  background: var(--color-paper-2);
}

.lc-reset {
  padding: 7px 14px;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  background: var(--color-paper);
  color: var(--color-ink-muted);
  font-size: 12px;
  transition:
    color 150ms ease,
    border-color 150ms ease;
}

.lc-reset:hover:not(:disabled) {
  color: var(--color-proof);
  border-color: var(--color-proof);
}

.lc-reset:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (max-width: 560px) {
  .lc-head {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  .lc-label {
    padding: 12px 14px;
  }
}
</style>
