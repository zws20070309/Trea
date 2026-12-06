<script setup lang="ts">
import { computed } from 'vue'
import type { AlgorithmMeta } from '@/data/algorithms'
import { categoryOf } from '@/data/algorithms'

const props = defineProps<{ algorithm: AlgorithmMeta }>()
const category = computed(() => categoryOf(props.algorithm.category))
</script>

<template>
  <section class="rounded border border-dashed border-line-strong bg-paper-2 px-6 py-10">
    <p class="text-xs tracking-wide text-ink-subtle uppercase">Visualization</p>
    <h2 class="mt-2 text-lg font-medium text-ink">这个算法的动画正在接入</h2>
    <p class="mt-2 max-w-[60ch] text-sm leading-relaxed text-ink-muted">
      {{ algorithm.name }}属于「{{ category.label }}」。页面内容已经就绪，动画组件尚未注册；
      可以先阅读下面的原理、伪代码与常见坑。
    </p>
  </section>
</template>
