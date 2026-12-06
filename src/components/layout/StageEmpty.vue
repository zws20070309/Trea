<script setup lang="ts">
defineProps<{
  title: string
  hint?: string
  /** 跳转目标；不给就只显示说明 */
  to?: string
  action?: string
}>()
</script>

<template>
  <div class="stage-empty">
    <p class="stage-empty-kicker">
      <span class="stage-empty-rule" aria-hidden="true" />
      还差一步
    </p>
    <p class="stage-empty-title">{{ title }}</p>
    <p v-if="hint" class="stage-empty-hint">{{ hint }}</p>
    <RouterLink v-if="to" :to="to" class="stage-empty-action">
      {{ action ?? '去看看' }}
      <span aria-hidden="true">→</span>
    </RouterLink>
  </div>
</template>

<style scoped>
.stage-empty {
  padding: 40px 24px 44px;
  border: 1px dashed var(--color-line-strong);
  background: var(--color-paper-2);
  text-align: center;
}

.stage-empty-kicker {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-brand);
}

.stage-empty-rule {
  width: 22px;
  height: 1px;
  background: currentColor;
  opacity: 0.6;
}

.stage-empty-title {
  margin: 12px 0 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--color-ink);
}

.stage-empty-hint {
  margin: 8px auto 0;
  max-width: 46ch;
  font-size: 13px;
  line-height: 1.75;
  color: var(--color-ink-muted);
}

.stage-empty-action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 16px;
  padding: 9px 16px;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  background: var(--color-paper);
  font-size: 13px;
  color: var(--color-brand);
  transition:
    border-color 150ms ease,
    background-color 150ms ease;
}

.stage-empty-action:hover {
  border-color: var(--color-brand);
  background: var(--color-brand-soft);
}
</style>
