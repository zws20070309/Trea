<script setup lang="ts">
import { algorithmMap, learningPaths } from '@/data/algorithms'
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

    <div class="mt-8 space-y-6">
      <section
        v-for="(path, pathIndex) in learningPaths"
        :id="path.id"
        :key="path.id"
        v-reveal="{ delay: pathIndex * 60 }"
        class="scroll-mt-24 rounded border border-line bg-paper"
      >
        <header class="border-b border-line bg-paper-2 px-5 py-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p class="num text-xs text-ink-subtle">路线 {{ String(pathIndex + 1).padStart(2, '0') }}</p>
              <h2 class="mt-1 text-lg font-semibold tracking-tight">{{ path.title }}</h2>
              <p class="mt-1 max-w-[70ch] text-[13px] leading-relaxed text-ink-muted">{{ path.description }}</p>
            </div>
            <span class="rounded-full border border-line px-2.5 py-0.5 text-[11px] text-ink-subtle">
              {{ path.audience }}
            </span>
          </div>
        </header>

        <ol class="divide-y divide-line">
          <li v-for="(step, index) in path.steps" :key="step.id">
            <RouterLink
              :to="`/algorithms/${step.id}`"
              class="flex items-start gap-4 px-5 py-4 transition-colors duration-150 hover:bg-paper-2"
            >
              <span class="num flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-strong text-xs text-ink-subtle">
                {{ index + 1 }}
              </span>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-baseline gap-2">
                  <h3 class="text-sm font-medium text-ink">
                    {{ algorithmMap[step.id]?.name ?? step.id }}
                  </h3>
                  <span class="num text-[11px] text-ink-subtle">{{ algorithmMap[step.id]?.en }}</span>
                </div>
                <p class="mt-1 text-[13px] leading-relaxed text-ink-muted">{{ step.note }}</p>
              </div>
              <span class="shrink-0 text-xs text-brand">看动画 →</span>
            </RouterLink>
          </li>
        </ol>
      </section>
    </div>

    <p class="mt-8 rounded border border-line bg-paper-2 px-4 py-3 text-xs leading-relaxed text-ink-subtle">
      说明：路径里的顺序按「前置概念」排列，不按难度。例如 TOPSIS 依赖权重，所以放在 AHP 与熵权法之后；
      蚁群与遗传算法都依赖「如何表示一个解」，所以放在动态规划之后。具体比赛里可以按题目要求跳读。
    </p>
  </div>
</template>
