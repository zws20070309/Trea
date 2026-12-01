<script setup lang="ts">
import PathTimeline from '@/components/paths/PathTimeline.vue'
</script>

<template>
  <div class="mx-auto max-w-[1100px] px-5 py-10 sm:px-8 lg:py-14">
    <header class="max-w-[72ch]">
      <p class="text-xs tracking-[0.16em] text-ink-subtle uppercase">Learning Paths</p>
      <h1 class="mt-2 text-[30px] font-semibold tracking-tight sm:text-[40px]">学习路径</h1>
      <p class="mt-3 text-[15px] leading-relaxed text-ink-muted">
        四条按任务组织的路线。每条路线都从「你手上有什么」出发，而不是从算法名字出发。
        顺序是建议，遇到具体赛题时可以跳读。
      </p>
    </header>

    <div v-reveal class="mt-10">
      <PathTimeline />
    </div>

    <p class="mt-10 rounded border border-line bg-paper-2 px-4 py-3 text-xs leading-relaxed text-ink-subtle">
      说明：路径里的顺序按「前置概念」排列，不按难度。例如 TOPSIS 依赖权重，所以放在 AHP 与熵权法之后；
      蚁群与遗传算法都依赖「如何表示一个解」，所以放在动态规划之后。具体比赛里可以按题目要求跳读。
    </p>
  </div>
</template>
