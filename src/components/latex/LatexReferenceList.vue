<script setup lang="ts">
import type { ReferenceSample } from '@/data/latex/syllabus'

defineProps<{
  items: ReferenceSample[]
}>()
</script>

<template>
  <figure class="rl" aria-label="参考文献样张">
    <figcaption class="rl-head">
      <p class="rl-kicker">
        <span class="rl-kicker-rule" aria-hidden="true" />
        样张 / 参考文献
      </p>
      <p class="rl-hint">按 GB/T 7714—2015 著录，序号由引用顺序生成</p>
    </figcaption>

    <h3 class="rl-title">参考文献</h3>

    <ol class="rl-list">
      <li v-for="(item, i) in items" :key="i" class="rl-item">
        <span class="rl-num num" aria-hidden="true">[{{ i + 1 }}]</span>
        <span class="rl-body">
          <span class="rl-text">
            <span class="rl-type">{{ item.type }}</span>
            {{ item.text }}
          </span>
          <span class="rl-note">{{ item.note }}</span>
        </span>
      </li>
    </ol>

    <p class="rl-foot">
      上面 {{ items.length }} 条都是真实文献，可直接作为格式模板；替换成你自己的来源时，保持「作者—题名—类型—出版项」的顺序即可。
    </p>
  </figure>
</template>

<style scoped>
.rl {
  position: relative;
  z-index: 1;
  margin: 32px 0 0;
  border: 1px solid var(--color-line-strong);
  background: var(--color-paper);
}

.rl-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 16px;
  padding: 11px 16px;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-paper-2);
}

.rl-kicker {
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

.rl-kicker-rule {
  width: 22px;
  height: 1px;
  background: currentColor;
  opacity: 0.6;
}

.rl-hint {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.04em;
  color: var(--color-ink-subtle);
}

.rl-title {
  margin: 18px 16px 0;
  font-family: var(--font-serif);
  font-size: 17px;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-align: center;
  color: var(--color-ink);
}

.rl-list {
  margin: 12px 16px 0;
  padding: 0;
  list-style: none;
}

.rl-item {
  display: flex;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px dashed var(--color-line);
}

.rl-item:last-child {
  border-bottom: 0;
}

.rl-num {
  flex: 0 0 auto;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.75;
  color: var(--color-ink-subtle);
}

.rl-body {
  min-width: 0;
}

.rl-text {
  display: block;
  /* 悬挂缩进：换行后与首行文字对齐，和论文里的文献表一致 */
  text-indent: 0;
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--color-ink);
  overflow-wrap: anywhere;
}

.rl-type {
  display: inline-block;
  margin-right: 4px;
  padding: 0 5px;
  border: 1px solid var(--color-proof);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.5;
  letter-spacing: 0.04em;
  color: var(--color-proof);
  vertical-align: 0.08em;
}

.rl-note {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--color-ink-subtle);
}

.rl-foot {
  margin: 4px 16px 16px;
  padding-top: 10px;
  border-top: 1px solid var(--color-line);
  font-size: 12px;
  line-height: 1.7;
  color: var(--color-ink-subtle);
}

@media (max-width: 560px) {
  .rl-text {
    font-size: 12.5px;
  }

  .rl-note {
    font-size: 11.5px;
  }
}
</style>
