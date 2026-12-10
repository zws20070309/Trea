<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CategoryGlyph from '@/components/viz/CategoryGlyph.vue'
import {
  algorithms,
  categories,
  categoryMap,
  countOf,
  type CategoryId,
} from '@/data/algorithms'

type Filter = CategoryId | 'all'

const route = useRoute()
const router = useRouter()

const initialCategory = typeof route.query.category === 'string' ? route.query.category : 'all'
const active = ref<Filter>(
  categories.some((category) => category.id === initialCategory)
    ? (initialCategory as CategoryId)
    : 'all',
)
const query = ref(typeof route.query.q === 'string' ? route.query.q : '')

const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return algorithms.filter((algorithm) => {
    if (active.value !== 'all' && algorithm.category !== active.value) return false
    if (!keyword) return true
    return [
      algorithm.name,
      algorithm.en,
      algorithm.tagline,
      algorithm.summary,
      ...algorithm.tags,
      categoryMap[algorithm.category].label,
    ]
      .join(' ')
      .toLowerCase()
      .includes(keyword)
  })
})

function sync(): void {
  const next: Record<string, string> = {}
  if (query.value.trim()) next.q = query.value.trim()
  if (active.value !== 'all') next.category = active.value
  void router.replace({ path: '/algorithms', query: next })
}

watch([query, active], sync)

// 浏览器前进/后退或外部链接改 query 时，筛选状态要跟着地址走
watch(
  () => route.query,
  (next) => {
    const category = typeof next.category === 'string' ? next.category : 'all'
    active.value = categories.some((item) => item.id === category)
      ? (category as CategoryId)
      : 'all'
    query.value = typeof next.q === 'string' ? next.q : ''
  },
)

function clear(): void {
  query.value = ''
  active.value = 'all'
}
</script>

<template>
  <div class="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:py-14">
    <header class="max-w-[76ch]">
      <p class="text-xs tracking-[0.16em] text-ink-subtle uppercase">Algorithm Atlas</p>
      <h1 class="mt-2 text-[30px] font-semibold tracking-tight sm:text-[40px]">算法图鉴</h1>
      <p class="mt-3 text-[15px] leading-relaxed text-ink-muted">
        {{ algorithms.length }} 个数学建模常用算法，按任务分成 {{ categories.length }} 类。
        每个条目都有可播放的动画、可调参数、伪代码与常见坑。
      </p>
    </header>

    <div class="atlas-filter mt-8 rounded border border-line bg-paper-2 p-4">
      <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label class="sr-only" for="atlas-search">搜索算法</label>
        <input
          id="atlas-search"
          v-model="query"
          type="search"
          placeholder="搜索算法、英文名或标签…"
          class="min-h-11 flex-1 rounded border border-line-strong bg-paper px-3 text-sm text-ink placeholder:text-ink-subtle"
        />
        <p class="num shrink-0 text-xs text-ink-subtle">
          显示 <span class="text-ink">{{ filtered.length }}</span> / {{ algorithms.length }}
        </p>
      </div>

      <div class="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="按分类筛选">
        <button
          type="button"
          class="inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors duration-150"
          :class="active === 'all' ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted hover:bg-paper-3'"
          :aria-pressed="active === 'all'"
          @click="active = 'all'"
        >
          全部
          <span class="num opacity-70">{{ algorithms.length }}</span>
        </button>
        <button
          v-for="category in categories"
          :key="category.id"
          type="button"
          class="inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors duration-150"
          :class="active === category.id ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted hover:bg-paper-3'"
          :aria-pressed="active === category.id"
          @click="active = category.id"
        >
          <span
            class="inline-block h-1.5 w-1.5 rounded-full"
            :style="{ background: active === category.id ? 'currentColor' : `var(${category.colorVar})` }"
          />
          {{ category.label }}
          <span class="num opacity-70">{{ countOf(category.id) }}</span>
        </button>
      </div>
    </div>

    <div v-if="filtered.length > 0" v-reveal class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div
        v-for="(algorithm, index) in filtered"
        :key="algorithm.id"
        class="algo-card-wrap"
        :style="{ '--enter-delay': `${Math.min(index, 11) * 28}ms` }"
      >
        <RouterLink
          :to="`/algorithms/${algorithm.id}`"
          class="algo-card group flex h-full flex-col rounded border border-line bg-paper p-5 transition duration-150 hover:-translate-y-0.5 hover:border-brand hover:bg-brand-soft/30"
        >
          <div class="flex items-start justify-between gap-3">
            <span class="flex items-center gap-2 text-[11px] text-ink-subtle">
              <span
                class="inline-block h-1.5 w-1.5 rounded-full"
                :style="{ background: `var(${categoryMap[algorithm.category].colorVar})` }"
              />
              {{ categoryMap[algorithm.category].label }}
            </span>
            <span
              class="opacity-50 transition-opacity duration-150 group-hover:opacity-100"
              :style="{ color: `var(${categoryMap[algorithm.category].colorVar})` }"
            >
              <CategoryGlyph :category="algorithm.category" class="h-6 w-6" />
            </span>
          </div>

          <h2 class="mt-3 text-[17px] font-medium text-ink">{{ algorithm.name }}</h2>
          <p class="num mt-0.5 text-[11px] text-ink-subtle">{{ algorithm.en }}</p>
          <p class="mt-2 flex-1 text-[13px] leading-relaxed text-ink-muted">{{ algorithm.tagline }}</p>

          <div class="mt-3 flex flex-wrap gap-1.5">
            <span
              v-for="tag in algorithm.tags.slice(0, 2)"
              :key="tag"
              class="rounded bg-paper-3 px-1.5 py-0.5 text-[10px] text-ink-subtle"
            >
              {{ tag }}
            </span>
            <span class="rounded border border-line px-1.5 py-0.5 text-[10px] text-ink-subtle">
              {{ algorithm.difficulty }}
            </span>
          </div>

          <span class="mt-4 inline-flex items-center gap-1 text-xs text-brand">
            进入动画
            <span class="transition-transform duration-150 group-hover:translate-x-0.5">→</span>
          </span>
        </RouterLink>
      </div>
    </div>

    <div v-else class="mt-10 rounded border border-dashed border-line-strong bg-paper-2 px-6 py-12 text-center">
      <p class="text-sm text-ink-muted">没有匹配的算法。</p>
      <button type="button" class="mt-3 text-sm text-brand hover:underline" @click="clear">
        清除筛选
      </button>
    </div>
  </div>
</template>

<style scoped>
/* 筛选栏吸顶：38 张卡片要滚很久，筛选条件得一直够得着 */
@media (min-width: 1024px) {
  .atlas-filter {
    position: sticky;
    top: 69px;
    z-index: 20;
    box-shadow: 0 14px 28px -24px var(--color-ink);
  }
}

/* 卡片分批淡入：位移放在外层，避免覆盖卡片自身的 hover 位移 */
.algo-card-wrap {
  animation: algo-card-in 560ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
  animation-delay: var(--enter-delay, 0ms);
}

@keyframes algo-card-in {
  from {
    opacity: 0;
    transform: translateY(6px);
    filter: blur(5px);
  }
  to {
    opacity: 1;
    transform: none;
    filter: blur(0);
  }
}

/* 悬停流光描边：conic 渐变 + mask 挖空，颜色全部取自令牌 */
.algo-card {
  position: relative;
}

.algo-card::before {
  content: '';
  position: absolute;
  inset: -1px;
  border-radius: 5px;
  padding: 1px;
  background: conic-gradient(
    from var(--algo-shine-angle, 0deg),
    transparent 0deg,
    transparent 215deg,
    var(--color-brand) 268deg,
    var(--color-accent) 308deg,
    transparent 360deg
  );
  -webkit-mask:
    linear-gradient(white 0 0) content-box,
    linear-gradient(white 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(white 0 0) content-box,
    linear-gradient(white 0 0);
  mask-composite: exclude;
  opacity: 0;
  pointer-events: none;
  transition: opacity 180ms ease;
}

.algo-card:hover::before {
  opacity: 1;
  animation: algo-shine 2.8s linear infinite;
}

@property --algo-shine-angle {
  syntax: '<angle>';
  initial-value: 0deg;
  inherits: false;
}

@keyframes algo-shine {
  to {
    --algo-shine-angle: 360deg;
  }
}

@media (prefers-reduced-motion: reduce) {
  .algo-card-wrap {
    animation: none;
  }

  .algo-card:hover::before {
    animation: none;
    opacity: 0.65;
  }
}
</style>
