<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import FormulaBlock from '@/components/math/FormulaBlock.vue'
import MathText from '@/components/math/MathText.vue'
import VizPending from '@/components/viz/VizPending.vue'
import { vizFor } from '@/components/viz/registry'
import {
  adjacency,
  algorithmMap,
  categoryOf,
  relatedAlgorithms,
} from '@/data/algorithms'

const route = useRoute()
const algorithm = computed(() => algorithmMap[String(route.params.id)] ?? null)

const category = computed(() => (algorithm.value ? categoryOf(algorithm.value.category) : null))
const related = computed(() => (algorithm.value ? relatedAlgorithms(algorithm.value) : []))
const neighbours = computed(() => adjacency(String(route.params.id)))
const viz = computed(() => (algorithm.value ? vizFor(algorithm.value.id) : null))

// 标签页标题写算法名：从列表点进来、后退、收藏都能认出是哪一条
watch(
  algorithm,
  (value) => {
    document.title = value ? `${value.name} · 白箱` : '没有找到这个算法 · 白箱'
  },
  { immediate: true },
)

const sections = [
  { id: 'viz', label: '动画' },
  { id: 'idea', label: '原理' },
  { id: 'when', label: '适用与不适用' },
  { id: 'pitfalls', label: '常见坑' },
  { id: 'complexity', label: '复杂度' },
  { id: 'related', label: '相关算法' },
]

function splitWhen(item: string): { lead: string; rest: string } {
  const index = item.indexOf('：')
  if (index <= 0) return { lead: '', rest: item }
  return { lead: item.slice(0, index), rest: item.slice(index + 1) }
}

const activeSection = ref('viz')
let ticking = false

function updateActiveSection(): void {
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
    activeSection.value = sections[sections.length - 1]!.id
    return
  }
  let current = sections[0]!.id
  for (const section of sections) {
    const element = document.getElementById(section.id)
    if (element && element.getBoundingClientRect().top <= 120) current = section.id
  }
  activeSection.value = current
}

function onScroll(): void {
  if (ticking) return
  ticking = true
  requestAnimationFrame(() => {
    updateActiveSection()
    ticking = false
  })
}

onMounted(() => {
  updateActiveSection()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
})

function scrollTo(id: string): void {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
</script>

<template>
  <div v-if="algorithm && category" class="mx-auto max-w-[1280px] px-5 py-8 sm:px-8 lg:py-12">
    <nav aria-label="面包屑" class="flex flex-wrap items-center gap-1.5 text-xs text-ink-subtle">
      <RouterLink to="/algorithms" class="hover:text-ink">算法图鉴</RouterLink>
      <span aria-hidden="true">/</span>
      <RouterLink
        :to="{ path: '/algorithms', query: { category: category.id } }"
        class="hover:text-ink"
      >
        {{ category.label }}
      </RouterLink>
      <span aria-hidden="true">/</span>
      <span class="text-ink-muted">{{ algorithm.name }}</span>
    </nav>

    <header class="mt-5 max-w-[78ch]">
      <div class="flex flex-wrap items-center gap-3 text-xs">
        <span class="flex items-center gap-1.5 text-ink-muted">
          <span
            class="inline-block h-1.5 w-1.5 rounded-full"
            :style="{ background: `var(${category.colorVar})` }"
          />
          {{ category.label }}
        </span>
        <span class="rounded border border-line px-2 py-0.5 text-ink-subtle">{{ algorithm.difficulty }}</span>
        <span v-for="tag in algorithm.tags" :key="tag" class="rounded bg-paper-3 px-2 py-0.5 text-ink-subtle">
          {{ tag }}
        </span>
      </div>

      <h1 class="mt-3 text-[32px] leading-tight font-semibold tracking-tight sm:text-[42px]">
        {{ algorithm.name }}
      </h1>
      <p class="num mt-1 text-sm text-ink-subtle">{{ algorithm.en }}</p>
      <p class="mt-4 text-[17px] leading-relaxed text-ink">{{ algorithm.tagline }}</p>
      <p class="mt-2 text-[15px] leading-relaxed text-ink-muted">{{ algorithm.summary }}</p>

      <div
        v-if="algorithm.lab"
        class="mt-5 flex flex-wrap items-center gap-3 rounded border border-line bg-paper-2 px-4 py-3 text-xs text-ink-muted"
      >
        <span>想把它和别的模型放在同一套折上比较？</span>
        <RouterLink :to="algorithm.lab.to" class="font-medium text-brand hover:underline">
          {{ algorithm.lab.label }} →
        </RouterLink>
      </div>
    </header>

    <!-- 窄屏没有右侧目录：给一条可点的章节条 -->
    <nav class="mt-6 flex flex-wrap gap-1.5 lg:hidden" aria-label="章节跳转">
      <button
        v-for="section in sections"
        :key="section.id"
        type="button"
        class="rounded-full border px-3 py-1.5 text-xs transition-colors duration-150"
        :class="
          activeSection === section.id
            ? 'border-brand-solid bg-brand-solid text-white'
            : 'border-line-strong bg-paper text-ink-muted hover:bg-paper-3'
        "
        @click="scrollTo(section.id)"
      >
        {{ section.label }}
      </button>
    </nav>

    <section id="viz" v-reveal class="mt-8 scroll-mt-24">
      <Suspense>
        <component :is="viz" v-if="viz" />
        <VizPending v-else :algorithm="algorithm" />
        <template #fallback>
          <div class="rounded border border-line bg-paper-2 px-6 py-12 text-center text-sm text-ink-subtle">
            正在加载动画…
          </div>
        </template>
      </Suspense>
    </section>

    <div class="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_260px]">
      <div class="min-w-0">
        <section id="idea" v-reveal class="scroll-mt-24">
          <h2 class="text-xl font-semibold tracking-tight">它是怎么工作的</h2>
          <ol class="mt-4 space-y-3">
            <li
              v-for="(step, index) in algorithm.steps"
              :key="step.title"
              class="flex gap-4 rounded border border-line bg-paper p-4 transition-colors duration-150 hover:border-line-strong"
            >
              <span
                class="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px]"
                :style="{ borderColor: `var(${category.colorVar})`, color: `var(${category.colorVar})` }"
              >
                {{ index + 1 }}
              </span>
              <div>
                <h3 class="text-sm font-medium text-ink">{{ step.title }}</h3>
                <p class="mt-1 text-[13px] leading-relaxed text-ink-muted">
                  <MathText :text="step.text" />
                </p>
              </div>
            </li>
          </ol>

          <div class="relative mt-6 overflow-hidden rounded border border-line bg-paper-2 px-5 py-6">
            <span
              class="absolute inset-y-0 left-0 w-0.5"
              :style="{ background: `var(${category.colorVar})` }"
              aria-hidden="true"
            />
            <div class="flex items-center justify-between gap-3">
              <p class="text-xs font-medium tracking-wide text-ink-subtle">核心式子</p>
              <span class="rounded border border-line px-1.5 py-0.5 text-[10px] text-ink-subtle">
                LaTeX
              </span>
            </div>
            <FormulaBlock :latex="algorithm.formula" class="mt-4" />
          </div>
        </section>

        <section id="when" v-reveal class="mt-12 scroll-mt-24">
          <h2 class="text-xl font-semibold tracking-tight">什么时候用，什么时候别用</h2>
          <div class="mt-4 grid gap-4 sm:grid-cols-2">
            <div class="rounded border border-line bg-paper p-5">
              <h3 class="flex items-center gap-2 text-sm font-medium text-ink">
                <span class="inline-block h-2 w-2 rounded-full bg-win" /> 适合
              </h3>
              <ul class="mt-3 space-y-2 text-[13px] leading-relaxed text-ink-muted">
                <li v-for="item in algorithm.useCases.map(splitWhen)" :key="item.lead + item.rest" class="flex gap-2">
                  <span class="mt-2 inline-block h-1 w-1 shrink-0 rounded-full bg-ink-subtle" />
                  <span>
                    <strong v-if="item.lead" class="font-medium text-ink">{{ item.lead }}：</strong>{{ item.rest }}
                  </span>
                </li>
              </ul>
            </div>
            <div class="rounded border border-line bg-paper p-5">
              <h3 class="flex items-center gap-2 text-sm font-medium text-ink">
                <span class="inline-block h-2 w-2 rounded-full bg-danger" /> 不适合
              </h3>
              <ul class="mt-3 space-y-2 text-[13px] leading-relaxed text-ink-muted">
                <li v-for="item in algorithm.avoid.map(splitWhen)" :key="item.lead + item.rest" class="flex gap-2">
                  <span class="mt-2 inline-block h-1 w-1 shrink-0 rounded-full bg-ink-subtle" />
                  <span>
                    <strong v-if="item.lead" class="font-medium text-ink">{{ item.lead }}：</strong>{{ item.rest }}
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section id="pitfalls" v-reveal class="mt-12 scroll-mt-24">
          <h2 class="text-xl font-semibold tracking-tight">常见坑</h2>
          <ul class="mt-4 divide-y divide-line rounded border border-line bg-paper">
            <li
              v-for="(item, index) in algorithm.pitfalls"
              :key="item"
              class="flex items-start gap-3 px-4 py-3 text-[13px] leading-relaxed text-ink-muted"
            >
              <span class="num mt-0.5 text-[11px] text-ink-subtle">{{ index + 1 }}</span>
              {{ item }}
            </li>
          </ul>
        </section>

        <section id="complexity" v-reveal class="mt-12 scroll-mt-24">
          <h2 class="text-xl font-semibold tracking-tight">复杂度与代价</h2>
          <dl class="mt-4 grid gap-3 sm:grid-cols-2">
            <div class="rounded border border-line bg-paper p-4">
              <dt class="text-xs text-ink-subtle">时间复杂度</dt>
              <dd class="num mt-1 text-sm text-ink">{{ algorithm.complexity.time }}</dd>
            </div>
            <div class="rounded border border-line bg-paper p-4">
              <dt class="text-xs text-ink-subtle">空间复杂度</dt>
              <dd class="num mt-1 text-sm text-ink">{{ algorithm.complexity.space }}</dd>
            </div>
          </dl>
          <p class="mt-3 text-[13px] leading-relaxed text-ink-muted">{{ algorithm.complexity.note }}</p>
        </section>

        <section id="related" v-reveal class="mt-12 scroll-mt-24">
          <h2 class="text-xl font-semibold tracking-tight">相关算法</h2>
          <div v-if="related.length > 0" class="mt-4 grid gap-3 sm:grid-cols-2">
            <RouterLink
              v-for="(item, index) in related"
              :key="item.id"
              :to="`/algorithms/${item.id}`"
              :class="{ 'sm:col-span-2': related.length % 2 === 1 && index === related.length - 1 }"
              class="rounded border border-line bg-paper p-4 transition duration-150 hover:-translate-y-0.5 hover:border-brand hover:bg-brand-soft/30"
            >
              <div class="flex items-center gap-2 text-[11px] text-ink-subtle">
                <span
                  class="inline-block h-1.5 w-1.5 rounded-full"
                  :style="{ background: `var(${categoryOf(item.category).colorVar})` }"
                />
                {{ categoryOf(item.category).label }}
              </div>
              <h3 class="mt-1.5 text-sm font-medium text-ink">{{ item.name }}</h3>
              <p class="mt-1 text-xs leading-relaxed text-ink-muted">{{ item.tagline }}</p>
            </RouterLink>
          </div>
          <p v-else class="mt-3 text-sm text-ink-muted">这个条目暂时没有关联算法。</p>
        </section>

        <nav class="mt-12 grid gap-3 border-t border-line pt-5 sm:grid-cols-2" aria-label="相邻算法">
          <RouterLink
            v-if="neighbours.prev"
            :to="`/algorithms/${neighbours.prev.id}`"
            class="card-lift rounded border border-line bg-paper p-4"
          >
            <span class="text-[11px] text-ink-subtle">← 上一个</span>
            <span class="mt-1 block text-sm font-medium text-ink">{{ neighbours.prev.name }}</span>
          </RouterLink>
          <RouterLink
            v-if="neighbours.next"
            :to="`/algorithms/${neighbours.next.id}`"
            class="card-lift rounded border border-line bg-paper p-4 sm:text-right"
            :class="{ 'sm:col-start-2': !neighbours.prev }"
          >
            <span class="text-[11px] text-ink-subtle">下一个 →</span>
            <span class="mt-1 block text-sm font-medium text-ink">{{ neighbours.next.name }}</span>
          </RouterLink>
        </nav>
      </div>

      <aside class="hidden lg:block">
        <div class="sticky top-24 space-y-6">
          <nav aria-label="本页目录">
            <p class="text-xs font-medium text-ink">本页目录</p>
            <ul class="mt-2 space-y-1 text-xs">
              <li v-for="section in sections" :key="section.id">
                <a
                  href="#"
                  class="block border-l-2 py-1 pl-3 transition-colors duration-150"
                  :class="
                    activeSection === section.id
                      ? 'border-brand font-medium text-brand'
                      : 'border-line text-ink-muted hover:border-line-strong hover:text-ink'
                  "
                  :aria-current="activeSection === section.id ? 'location' : undefined"
                  @click.prevent="scrollTo(section.id)"
                >
                  {{ section.label }}
                </a>
              </li>
            </ul>
          </nav>

          <div class="rounded border border-line bg-paper-2 p-4">
            <p class="text-xs font-medium text-ink">{{ category.label }}</p>
            <p class="mt-1 text-[11px] leading-relaxed text-ink-subtle">{{ category.blurb }}</p>
            <RouterLink
              :to="{ path: '/algorithms', query: { category: category.id } }"
              class="mt-2 inline-block text-[11px] text-brand hover:underline"
            >
              同分类算法 →
            </RouterLink>
          </div>

          <div v-if="algorithm.lab" class="rounded border border-line p-4">
            <p class="text-xs font-medium text-ink">对比实验室</p>
            <p class="mt-1 text-[11px] leading-relaxed text-ink-subtle">
              把它放进真实数据集，和 Ridge、kNN、回归树在同一套折上比较。
            </p>
            <RouterLink :to="algorithm.lab.to" class="mt-2 inline-block text-[11px] text-brand hover:underline">
              打开实验室 →
            </RouterLink>
          </div>
        </div>
      </aside>
    </div>
  </div>

  <div v-else class="mx-auto max-w-[720px] px-5 py-24 text-center">
    <h1 class="text-xl font-semibold">没有找到这个算法</h1>
    <p class="mt-2 text-sm text-ink-muted">它可能已经改名，或者链接有误。</p>
    <RouterLink to="/algorithms" class="mt-4 inline-flex text-sm text-brand hover:underline">
      返回算法图鉴
    </RouterLink>
  </div>
</template>
