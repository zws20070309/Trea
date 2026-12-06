<script setup lang="ts">
defineProps<{
  /** 实验序号，如 01 */
  index: string
  /** 回扣哪一章 */
  chapterIndex: string
  title: string
  hint: string
}>()
</script>

<template>
  <article class="lab-card">
    <header class="lab-card-head">
      <p class="lab-card-kicker">
        <span class="lab-card-no num">{{ index }}</span>
        <span class="lab-card-rule" aria-hidden="true" />
        第 {{ chapterIndex }} 章
      </p>
      <h3 class="lab-card-title">{{ title }}</h3>
      <p class="lab-card-hint">{{ hint }}</p>
    </header>

    <div class="lab-card-body">
      <slot />
    </div>

    <footer v-if="$slots.takeaway" class="lab-card-foot">
      <slot name="takeaway" />
    </footer>
  </article>
</template>

<style scoped>
.lab-card {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
}

.lab-card-head {
  padding: 16px 18px 14px;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-paper-2);
}

.lab-card-kicker {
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

.lab-card-no {
  font-family: var(--font-serif);
  font-size: 15px;
  letter-spacing: 0;
  color: var(--color-ink);
}

.lab-card-rule {
  width: 22px;
  height: 1px;
  background: currentColor;
  opacity: 0.6;
}

.lab-card-title {
  margin: 10px 0 0;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--color-ink);
}

.lab-card-hint {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--color-ink-muted);
}

.lab-card-body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
}

.lab-card-foot {
  padding: 12px 18px;
  border-top: 1px solid var(--color-line);
  background: var(--color-proof-soft);
  font-size: 13px;
  line-height: 1.7;
  color: var(--color-ink-muted);
}

/* ---- 槽位里的通用控件：卡片负责外观，实验只管内容 ---- */

.lab-card-body :slotted(.lab-chips) {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.lab-card-body :slotted(.lab-chip) {
  padding: 5px 11px;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  background: var(--color-paper);
  color: var(--color-ink-muted);
  font-family: var(--font-mono);
  font-size: 11.5px;
  transition:
    color 150ms ease,
    border-color 150ms ease,
    background-color 150ms ease;
}

.lab-card-body :slotted(.lab-chip:hover) {
  color: var(--color-ink);
  border-color: var(--color-ink-subtle);
}

.lab-card-body :slotted(.lab-chip.is-active) {
  border-color: var(--color-proof);
  background: var(--color-proof);
  color: var(--color-paper);
}

.lab-card-body :slotted(.lab-out) {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 132px;
  padding: 16px 14px;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
  overflow-x: auto;
}

.lab-card-body :slotted(.lab-src) {
  margin: 0;
  padding: 10px 12px;
  border: 1px dashed var(--color-line-strong);
  background: var(--color-paper-2);
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--color-ink-muted);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.lab-card-foot :slotted(.lab-take) {
  margin: 0;
}

.lab-card-foot :slotted(.lab-take-tag) {
  margin-right: 8px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-proof);
}

@media (max-width: 560px) {
  .lab-card-body {
    padding: 14px;
  }
}
</style>
