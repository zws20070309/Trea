<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'

const props = defineProps<{
  prompt: string
}>()

const announce = ref('')
const copied = ref(false)
let timer = 0

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(props.prompt)
    copied.value = true
    announce.value = '提示词已复制，粘贴给你的 Agent 即可'
  } catch {
    announce.value = '复制失败，请手动选中这段文字'
  }
  window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    copied.value = false
    announce.value = ''
  }, 2600)
}

onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <section class="ap" aria-label="让 Agent 装 LaTeX 环境的提示词">
    <header class="ap-head">
      <p class="ap-kicker">
        <span class="ap-kicker-rule" aria-hidden="true" />
        Agent 提示词 / 一键装环境
      </p>
      <button type="button" class="ap-copy" :class="{ 'is-done': copied }" @click="copy">
        {{ copied ? '已复制' : '复制提示词' }}
      </button>
    </header>

    <h3 class="ap-title">把「装环境」整件事，交给 Agent 去跑。</h3>
    <p class="ap-note">
      下面这段直接粘给你的 Agent（Cursor / Trae / Claude Code 都行）。它会先确认系统、选安装方式，
      再写一份带中文和公式的测试文档编译验证，最后告诉你环境是否可用——你不用自己查命令。
    </p>

    <pre class="ap-body"><code>{{ prompt }}</code></pre>

    <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>
  </section>
</template>

<style scoped>
.ap {
  position: relative;
  z-index: 1;
  margin-top: 34px;
  border: 1px solid var(--color-line-strong);
  background: var(--color-paper);
}

.ap-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-paper-2);
}

.ap-kicker {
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

.ap-kicker-rule {
  width: 22px;
  height: 1px;
  background: currentColor;
  opacity: 0.6;
}

.ap-copy {
  padding: 6px 14px;
  border: 1px solid var(--color-proof);
  border-radius: 3px;
  background: var(--color-proof);
  color: var(--color-paper);
  font-size: 12px;
  font-weight: 500;
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    color 150ms ease;
}

.ap-copy:hover {
  background: var(--color-proof-soft);
  color: var(--color-proof);
}

.ap-copy.is-done {
  background: var(--color-proof-soft);
  color: var(--color-proof);
}

.ap-title {
  margin: 18px 16px 0;
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--color-ink);
}

.ap-note {
  margin: 10px 16px 0;
  max-width: 64ch;
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.ap-body {
  margin: 16px;
  max-height: 420px;
  overflow: auto;
  padding: 14px 16px;
  border: 1px solid var(--color-line);
  border-left: 2px solid var(--color-proof);
  background: var(--color-paper-3);
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.75;
  color: var(--color-ink);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  scrollbar-width: thin;
}

@media (max-width: 560px) {
  .ap-body {
    max-height: 340px;
    font-size: 11px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ap-copy {
    transition: none;
  }
}
</style>
