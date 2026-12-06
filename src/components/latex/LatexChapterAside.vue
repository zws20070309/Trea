<script setup lang="ts">
import type { AsideError, AsideItem } from '@/data/latex/syllabus'
import FormulaBlock from '@/components/math/FormulaBlock.vue'

defineProps<{
  kind: 'cheat' | 'errors'
  chapterIndex: string
  cheat: AsideItem[]
  errors: AsideError[]
}>()
</script>

<template>
  <aside
    class="ca"
    :class="`is-${kind}`"
    :aria-label="kind === 'cheat' ? '本章速查' : '本章报错对照'"
  >
    <header class="ca-head">
      <p class="ca-kicker">
        <span class="ca-kicker-rule" aria-hidden="true" />
        {{ kind === 'cheat' ? 'Cheat sheet / 本章速查' : 'Errors / 报错对照' }}
      </p>
      <span class="ca-index num">{{ chapterIndex }}</span>
    </header>

    <dl v-if="kind === 'cheat'" class="ca-list">
      <div v-for="(item, i) in cheat" :key="i" class="ca-row">
        <dt class="ca-term">
          <code class="ca-code">{{ item.term }}</code>
          <FormulaBlock v-if="item.sample" class="ca-sample" :latex="item.sample" :display="false" />
        </dt>
        <dd class="ca-note">{{ item.note }}</dd>
      </div>
    </dl>

    <ol v-else class="ca-list">
      <li v-for="(item, i) in errors" :key="i" class="ca-row">
        <p class="ca-message"><code>{{ item.message }}</code></p>
        <p class="ca-cause"><span class="ca-tag">原因</span>{{ item.cause }}</p>
        <p class="ca-fix"><span class="ca-tag is-fix">改法</span>{{ item.fix }}</p>
      </li>
    </ol>
  </aside>
</template>

<style scoped>
.ca {
  position: relative;
  z-index: 1;
  border: 1px solid var(--color-line);
  background: var(--color-paper);
}

.ca-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 16px;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-paper-2);
}

.ca-kicker {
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

.ca-kicker-rule {
  width: 22px;
  height: 1px;
  background: currentColor;
  opacity: 0.6;
}

.ca-index {
  font-family: var(--font-serif);
  font-size: 15px;
  line-height: 1;
  color: var(--color-ink-subtle);
}

.ca-list {
  margin: 0;
  padding: 0 16px;
  list-style: none;
}

.ca-row {
  padding: 11px 0;
  border-bottom: 1px dashed var(--color-line);
}

.ca-row:last-child {
  border-bottom: 0;
}

.ca-term {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 10px;
}

.ca-code {
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.6;
  color: var(--color-proof);
  overflow-wrap: anywhere;
}

/* 小样张压在命令右侧：公式本身是 KaTeX 产出的静态标记 */
.ca-sample {
  max-width: 100%;
  overflow-x: auto;
  color: var(--color-ink);
}

.ca-note {
  margin: 4px 0 0;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--color-ink-muted);
}

.ca-message {
  margin: 0;
  padding: 6px 8px;
  background: var(--color-proof-soft);
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--color-proof);
  overflow-wrap: anywhere;
}

.ca-cause,
.ca-fix {
  margin: 6px 0 0;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--color-ink-muted);
}

.ca-tag {
  display: inline-block;
  margin-right: 8px;
  padding: 0 5px;
  border: 1px solid var(--color-line-strong);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--color-ink-subtle);
  vertical-align: 0.08em;
}

.ca-tag.is-fix {
  border-color: var(--color-proof);
  color: var(--color-proof);
}

@media (max-width: 560px) {
  .ca-list {
    padding: 0 14px;
  }

  .ca-row {
    padding: 10px 0;
  }
}
</style>
