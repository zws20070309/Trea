<script setup lang="ts">
defineProps<{
  step: number
  title: string
  description: string
}>()

/** 实验室一共五步：数据 → 目标 → 模型 → 结论 → 导出 */
const TOTAL = 5
</script>

<template>
  <header class="stage-head">
    <p class="stage-kicker num">
      <span class="stage-kicker-rule" aria-hidden="true" />
      第 {{ step }} 步 / 共 {{ TOTAL }} 步
    </p>
    <h1 class="stage-title">{{ title }}</h1>
    <p class="stage-desc">{{ description }}</p>

    <!-- 进度条：走过的步用淡品牌色，当前步实心，还没走到的留线色 -->
    <ol class="stage-rail" aria-hidden="true">
      <li
        v-for="n in TOTAL"
        :key="n"
        class="stage-rail-seg"
        :class="{ 'is-done': n < step, 'is-current': n === step }"
      />
    </ol>
  </header>
</template>

<style scoped>
.stage-head {
  padding-bottom: 22px;
  border-bottom: 1px solid var(--color-line);
}

.stage-kicker {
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

.stage-kicker-rule {
  width: 22px;
  height: 1px;
  background: currentColor;
  opacity: 0.6;
}

.stage-title {
  margin: 10px 0 0;
  font-size: clamp(24px, 2.6vw, 30px);
  font-weight: 600;
  line-height: 1.24;
  letter-spacing: -0.02em;
  color: var(--color-ink);
}

.stage-desc {
  margin: 10px 0 0;
  max-width: 62ch;
  font-size: 15px;
  line-height: 1.75;
  color: var(--color-ink-muted);
}

.stage-rail {
  display: flex;
  gap: 4px;
  margin: 18px 0 0;
  padding: 0;
  list-style: none;
}

.stage-rail-seg {
  flex: 1 1 0;
  height: 3px;
  background: var(--color-line);
  transition: background-color 320ms ease;
}

.stage-rail-seg.is-done {
  background: color-mix(in srgb, var(--color-brand) 42%, var(--color-line));
}

.stage-rail-seg.is-current {
  background: var(--color-brand);
}

@media (max-width: 560px) {
  .stage-rail {
    gap: 3px;
  }
}
</style>
