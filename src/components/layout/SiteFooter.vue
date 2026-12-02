<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const isLab = computed(() => route.path.startsWith('/lab'))
</script>

<template>
  <footer class="border-t border-line bg-paper-2">
    <div
      class="flex flex-col gap-3 px-5 py-8 text-xs text-ink-subtle sm:flex-row sm:items-center sm:justify-between sm:px-8"
      :class="isLab ? 'w-full' : 'mx-auto w-full max-w-[1440px]'"
    >
      <p>
        <span class="font-medium text-ink-muted">白箱</span>
        · 数学建模算法图鉴：把每一步算给你看。
      </p>
      <div class="flex flex-wrap gap-x-4 gap-y-2">
        <RouterLink to="/algorithms" class="hover:text-ink">算法图鉴</RouterLink>
        <RouterLink to="/paths" class="hover:text-ink">学习路径</RouterLink>
        <RouterLink to="/lab/data" class="hover:text-ink">对比实验室</RouterLink>
        <RouterLink to="/latex" class="hover:text-ink">LaTeX 排版课</RouterLink>
        <span>全部计算在浏览器本地完成</span>
      </div>
    </div>
  </footer>
</template>
