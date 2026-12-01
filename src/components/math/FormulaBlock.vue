<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import katex from 'katex'
import 'katex/dist/katex.min.css'

const props = withDefaults(
  defineProps<{
    latex: string
    display?: boolean
  }>(),
  { display: true },
)

/**
 * 公式全部来自仓库内的静态 LaTeX 字符串，渲染结果由 KaTeX 生成，
 * 不接收用户输入，因此这里的 v-html 是安全的。
 */
const html = computed(() => {
  try {
    return katex.renderToString(props.latex, {
      displayMode: props.display,
      throwOnError: false,
      strict: false,
      trust: false,
      output: 'htmlAndMathml',
    })
  } catch {
    return ''
  }
})

const displayEl = ref<HTMLDivElement | null>(null)
const scrollable = ref(false)
let observer: ResizeObserver | null = null

function measure(): void {
  const element = displayEl.value
  if (!element) return
  scrollable.value = element.scrollWidth > element.clientWidth + 1
}

onMounted(() => {
  const element = displayEl.value
  if (!element) return
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(element)
  if (document.fonts) {
    void document.fonts.ready.then(measure)
  }
})

onBeforeUnmount(() => {
  observer?.disconnect()
})
</script>

<template>
  <span v-if="!display" class="math-inline" v-html="html" />
  <div v-else class="math-display-wrap">
    <div
      ref="displayEl"
      class="math-display"
      :tabindex="scrollable ? 0 : undefined"
      :role="scrollable ? 'region' : undefined"
      :aria-label="scrollable ? '公式，可横向滚动' : undefined"
    >
      <span class="math-display-inner">
        <span v-if="html" v-html="html" />
        <code v-else class="text-xs text-ink-subtle">{{ latex }}</code>
      </span>
    </div>
    <p v-if="scrollable" class="mt-1 text-center text-[10px] text-ink-subtle">
      左右滑动查看完整公式
    </p>
  </div>
</template>

<style scoped>
.math-inline :deep(.katex) {
  font-size: 1.02em;
}

.math-display {
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 2px 0 4px;
  scrollbar-width: thin;
}

.math-display:focus-visible {
  outline: 2px solid var(--color-brand);
  outline-offset: 2px;
}

.math-display-inner {
  display: block;
  width: max-content;
  min-width: 100%;
  text-align: center;
}

.math-display :deep(.katex-display) {
  margin: 0;
}

.math-display :deep(.katex) {
  font-size: 1.12em;
}

@media (max-width: 640px) {
  .math-display :deep(.katex) {
    font-size: 1em;
  }
}
</style>
