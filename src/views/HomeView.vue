<script setup lang="ts">
import SalesExperiment from '@/components/home/SalesExperiment.vue'
import ExperimentPlates from '@/components/home/ExperimentPlates.vue'
import TaskExplorer from '@/components/home/TaskExplorer.vue'
import PathBoard from '@/components/paths/PathBoard.vue'
import { algorithms } from '@/data/algorithms'
</script>

<template>
  <div>
    <SalesExperiment />

    <section class="border-b border-line bg-paper-2">
      <div v-reveal class="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 sm:py-14">
        <div>
          <p class="text-[11px] tracking-[0.16em] text-ink-subtle uppercase">Experiment plates</p>
          <h2 class="mt-2 text-xl font-semibold tracking-tight">三个可以亲手反驳的实验</h2>
          <p class="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-muted">
            每个实验都先让你做一次判断，再用同一份数据指出判断错在哪。上面的图版只是示意，点进去可以自己调参数、自己重跑。
          </p>
        </div>

        <ExperimentPlates class="mt-7" />
      </div>
    </section>

    <section v-reveal class="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 sm:py-14">
      <div>
        <p class="text-[11px] tracking-[0.16em] text-ink-subtle uppercase">Task atlas</p>
        <h2 class="mt-2 text-xl font-semibold tracking-tight">先说你要做什么</h2>
        <p class="mt-2 max-w-[64ch] text-sm leading-relaxed text-ink-muted">
          数学建模的算法不是按名字记，而是按「你要解决什么问题」记。选一个任务，看看它手上有哪些常用武器。
        </p>
      </div>

      <TaskExplorer class="mt-7" />

      <div class="mt-9 border-t border-line pt-4">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h3 class="text-sm font-medium text-ink">{{ algorithms.length }} 个算法索引</h3>
          <RouterLink to="/algorithms" class="text-sm text-brand hover:underline">
            打开完整图鉴 →
          </RouterLink>
        </div>
        <ol class="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[12px] leading-relaxed text-ink-muted">
          <li v-for="(algorithm, index) in algorithms" :key="algorithm.id">
            <RouterLink :to="`/algorithms/${algorithm.id}`" class="hover:text-brand">
              <span class="num text-ink-subtle">{{ String(index + 1).padStart(2, '0') }}</span>
              {{ algorithm.name }}
            </RouterLink>
          </li>
        </ol>
      </div>
    </section>

    <section class="border-y border-line bg-paper-2">
      <div class="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 sm:py-14">
        <PathBoard />
      </div>
    </section>
  </div>
</template>
