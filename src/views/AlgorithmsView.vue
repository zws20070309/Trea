<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CategoryGlyph from '@/components/viz/CategoryGlyph.vue'
import {
  algorithms,
  algorithmMap,
  categories,
  categoryMap,
  countOf,
  type CategoryId,
} from '@/data/algorithms'
import { matchTask, questionOf, taskEntries } from '@/data/algorithms/questions'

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

const taskMatch = computed(() => (query.value.trim() ? matchTask(query.value) : null))

const taskMethodIds = computed(() => {
  const match = taskMatch.value
  if (!match) return new Set<string>()
  return new Set(match.entry.branches.flatMap((branch) => branch.methods))
})

const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  const parts = keyword.split(/\s+/).filter(Boolean)
  const taskIds = taskMethodIds.value

  return algorithms
    .filter((algorithm) => {
      const inTask = taskIds.has(algorithm.id)
      if (active.value !== 'all' && algorithm.category !== active.value && !inTask) return false
      if (!keyword) return true
      if (inTask) return true
      const question = questionOf(algorithm.id)
      const haystack = [
        algorithm.name,
        algorithm.en,
        algorithm.tagline,
        algorithm.summary,
        ...algorithm.tags,
        ...(question ? [question.question, ...question.abilities] : []),
        categoryMap[algorithm.category].label,
      ]
        .join(' ')
        .toLowerCase()
      return parts.some((part) => haystack.includes(part))
    })
    .sort((left, right) => {
      // 任务命中的方法排在前面：用户是带着题目来的，别让他自己在一堆卡片里找
      const leftRank = taskIds.has(left.id) ? 0 : 1
      const rightRank = taskIds.has(right.id) ? 0 : 1
      return leftRank - rightRank
    })
})

const focusedCategory = computed(() =>
  taskMatch.value ? categoryMap[taskMatch.value.entry.category] : null,
)

const activeCategory = computed(() => (active.value === 'all' ? null : categoryMap[active.value]))

function methodQuery(methodId: string): Record<string, string> {
  const next: Record<string, string> = { focus: methodId }
  if (query.value.trim()) next.q = query.value.trim()
  if (active.value !== 'all') next.category = active.value
  return next
}

function sync(): void {
  const next: Record<string, string> = {}
  if (query.value.trim()) next.q = query.value.trim()
  if (active.value !== 'all') next.category = active.value
  void router.replace({ path: '/algorithms', query: next })
}

watch([query, active], () => {
  sync()
  rememberAtlas()
})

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

/** 近似命中时只去掉那个近似词，题面里其余的字仍然留给用户 */
function clearApproximateTerm(): void {
  const match = taskMatch.value
  if (!match) return
  const raw = query.value
  const index = raw.indexOf(match.term)
  query.value = index >= 0 ? `${raw.slice(0, index)}${raw.slice(index + match.term.length)}`.trim() : ''
}

function useSuggestion(keyword: string): void {
  query.value = keyword
}

/* ---------- 返回图鉴时恢复筛选、滚动位置与焦点卡片 ---------- */

const ATLAS_STATE_KEY = 'whitebox:atlas-state'

interface AtlasState {
  q: string
  category: string
  scrollY: number
  focusId: string
}

const restoredId = ref('')

function readAtlasState(): AtlasState | null {
  try {
    const raw = sessionStorage.getItem(ATLAS_STATE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const value = parsed as Record<string, unknown>
    return {
      q: typeof value.q === 'string' ? value.q : '',
      category: typeof value.category === 'string' ? value.category : 'all',
      scrollY: typeof value.scrollY === 'number' && Number.isFinite(value.scrollY) ? value.scrollY : 0,
      focusId: typeof value.focusId === 'string' ? value.focusId : '',
    }
  } catch {
    return null
  }
}

function rememberAtlas(patch: Partial<AtlasState> = {}): void {
  try {
    const state: AtlasState = {
      q: query.value.trim(),
      category: active.value,
      scrollY: typeof window === 'undefined' ? 0 : window.scrollY,
      focusId: '',
      ...patch,
    }
    sessionStorage.setItem(ATLAS_STATE_KEY, JSON.stringify(state))
  } catch {
    // 会话存储不可用时只是少了恢复能力，筛选本身仍然工作
  }
}

function rememberCard(id: string): void {
  rememberAtlas({ focusId: id })
}

function cardQuery(id: string): Record<string, string> {
  const next: Record<string, string> = { focus: id }
  if (query.value.trim()) next.q = query.value.trim()
  if (active.value !== 'all') next.category = active.value
  return next
}

let scrollFrame = 0

function onScrollSave(): void {
  if (scrollFrame) return
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0
    rememberAtlas()
  })
}

function focusCard(id: string): void {
  if (!id) return
  document.getElementById(`algo-${id}`)?.focus({ preventScroll: true })
}

function restoreFromState(): void {
  const state = readAtlasState()
  if (!state) return
  const id = typeof route.query.focus === 'string' ? route.query.focus : state.focusId
  restoredId.value = id
  requestAnimationFrame(() => {
    window.scrollTo(0, state.scrollY)
    window.setTimeout(() => {
      focusCard(id)
      window.setTimeout(() => {
        restoredId.value = ''
      }, 2400)
    }, 80)
  })
}

function onPopState(): void {
  // 浏览器后退不会经过详情页的“返回”链接，靠 hash 判断是不是回到了图鉴
  window.setTimeout(() => {
    const hash = window.location.hash
    if (!hash.startsWith('#/algorithms') || hash.startsWith('#/algorithms/')) return
    const state = readAtlasState()
    if (state?.focusId) focusCard(state.focusId)
  }, 160)
}

onMounted(() => {
  window.addEventListener('scroll', onScrollSave, { passive: true })
  window.addEventListener('popstate', onPopState)
  if (route.query.restore === '1') restoreFromState()
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScrollSave)
  window.removeEventListener('popstate', onPopState)
  if (scrollFrame) cancelAnimationFrame(scrollFrame)
})
</script>

<template>
  <div class="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:py-10">
    <header class="max-w-[76ch]">
      <p class="text-xs tracking-[0.16em] text-ink-subtle uppercase">Algorithm Atlas</p>
      <h1 class="mt-2 text-[30px] font-semibold tracking-tight sm:text-[40px]">算法图鉴</h1>
      <p class="mt-3 text-[15px] leading-relaxed text-ink-muted">
        {{ algorithms.length }} 个数学建模常用算法，按任务分成 {{ categories.length }} 类。
        写下你手上的题目，先看它属于哪类任务、要回答哪些子问题，再决定用哪个方法。
      </p>
    </header>

    <div
      class="atlas-filter mt-6 rounded border border-line bg-paper-2 p-4"
      :class="{ 'is-tall': Boolean(taskMatch) }"
    >
      <div class="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div class="min-w-0 flex-1">
          <label class="text-[11px] font-medium tracking-wide text-ink-subtle" for="atlas-search">
            按题目找方法
          </label>
          <input
            id="atlas-search"
            v-model="query"
            type="search"
            placeholder="例如：给六家供应商打分、预测下个月销量、安排一周排班…"
            class="mt-1.5 min-h-11 w-full rounded border border-line-strong bg-paper px-3 text-sm text-ink placeholder:text-ink-subtle"
          />
        </div>
        <p class="num shrink-0 text-xs text-ink-subtle">
          显示 <span class="text-ink">{{ filtered.length }}</span> / {{ algorithms.length }}
          <span v-if="taskMethodIds.size > 0"> · 任务命中 {{ taskMethodIds.size }} 个方法</span>
        </p>
      </div>

      <!-- 有命中：把题面翻译成任务、子问题与分工，而不是只过滤关键词 -->
      <section
        v-if="taskMatch"
        class="task-brief mt-3 rounded border border-line bg-paper p-3.5"
        aria-live="polite"
      >
        <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <p class="text-[10px] tracking-[0.16em] text-ink-subtle uppercase">Task → method</p>
          <span
            class="inline-block h-1.5 w-1.5 rounded-full"
            :style="{ background: `var(${categoryMap[taskMatch.entry.category].colorVar})` }"
            aria-hidden="true"
          />
          <p class="text-[13px] font-medium text-ink">
            「{{ query.trim() }}」→ {{ taskMatch.entry.title }}
          </p>
          <button
            v-if="focusedCategory && active !== taskMatch.entry.category"
            type="button"
            class="text-[11px] text-brand hover:underline"
            @click="active = taskMatch.entry.category"
          >
            只看「{{ focusedCategory.label }}」
          </button>
          <button
            type="button"
            class="ml-auto text-[11px] text-ink-subtle hover:text-ink hover:underline"
            @click="clear"
          >
            清除题目
          </button>
        </div>

        <p class="mt-1.5 text-[12.5px] leading-relaxed text-ink-muted">{{ taskMatch.entry.framing }}</p>

        <p v-if="taskMatch.approximate" class="mt-1.5 text-[11px] text-ink-subtle">
          词表里没有原词，按近似词「{{ taskMatch.term }}」归到这条任务。
          <button type="button" class="text-brand hover:underline" @click="clearApproximateTerm">
            清除这个近似词
          </button>
        </p>

        <dl class="mt-3 grid gap-2.5 sm:grid-cols-2">
          <div
            v-for="branch in taskMatch.entry.branches"
            :key="branch.question"
            class="rounded border border-line bg-paper-2 px-3 py-2.5"
          >
            <dt class="text-[12px] font-medium text-ink">{{ branch.question }}</dt>
            <dd class="mt-1.5 flex flex-wrap gap-1.5">
              <RouterLink
                v-for="methodId in branch.methods"
                :key="methodId"
                :to="{
                  path: `/algorithms/${methodId}`,
                  query: methodQuery(methodId),
                }"
                class="rounded-full border border-line-strong bg-paper px-2 py-0.5 text-[11px] text-brand transition-colors duration-150 hover:border-brand hover:bg-brand-soft"
                @click="rememberCard(methodId)"
              >
                {{ algorithmMap[methodId]?.name ?? methodId }}
              </RouterLink>
            </dd>
            <dd class="mt-1.5 text-[11px] leading-relaxed text-ink-subtle">{{ branch.division }}</dd>
          </div>
        </dl>
      </section>

      <!-- 没命中：保留原词，给出任务入口与清除动作，不留死路 -->
      <section
        v-else-if="query.trim() && filtered.length === 0"
        class="mt-3 rounded border border-dashed border-line-strong bg-paper p-3.5"
        aria-live="polite"
      >
        <p class="text-[13px] text-ink">
          词表里没有直接对应「{{ query.trim() }}」的题目，也没有算法名或标签命中。
        </p>
        <p class="mt-1 text-[12px] text-ink-muted">换个说法，或直接从这些任务开始：</p>
        <div class="mt-2 flex flex-wrap gap-1.5">
          <button
            v-for="entry in taskEntries"
            :key="entry.id"
            type="button"
            class="rounded-full border border-line-strong bg-paper px-2.5 py-1 text-[11px] text-ink-muted transition-colors duration-150 hover:border-brand hover:text-brand"
            @click="useSuggestion(entry.keywords[0] ?? entry.title)"
          >
            {{ entry.title }}
          </button>
        </div>
        <div class="mt-2.5 flex flex-wrap gap-3 text-[11px]">
          <button type="button" class="text-brand hover:underline" @click="clear">清除搜索与分类</button>
          <button v-if="active !== 'all'" type="button" class="text-ink-subtle hover:text-ink hover:underline" @click="active = 'all'">
            只清除分类
          </button>
        </div>
      </section>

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

      <div v-if="active !== 'all' || query.trim()" class="mt-2 flex flex-wrap gap-2 text-[11px]">
        <button
          v-if="active !== 'all'"
          type="button"
          class="rounded-full border border-line bg-paper px-2 py-0.5 text-ink-muted hover:border-line-strong"
          @click="active = 'all'"
        >
          分类：{{ activeCategory?.label }} ×
        </button>
        <button
          v-if="query.trim()"
          type="button"
          class="max-w-full truncate rounded-full border border-line bg-paper px-2 py-0.5 text-ink-muted hover:border-line-strong"
          @click="query = ''"
        >
          题目：{{ query.trim() }} ×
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
          :id="`algo-${algorithm.id}`"
          :to="{ path: `/algorithms/${algorithm.id}`, query: cardQuery(algorithm.id) }"
          class="algo-card group relative flex h-full items-start gap-3 rounded border border-line bg-paper p-3.5 transition duration-150 hover:border-brand hover:bg-brand-soft/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:block sm:p-5"
          :class="{ 'is-restored': restoredId === algorithm.id }"
          @click="rememberCard(algorithm.id)"
        >
          <div class="min-w-0 flex-1">
            <span class="flex items-center gap-1.5 text-[11px] text-ink-subtle">
              <span
                class="inline-block h-1.5 w-1.5 rounded-full"
                :style="{ background: `var(${categoryMap[algorithm.category].colorVar})` }"
              />
              {{ categoryMap[algorithm.category].label }}
            </span>

            <h2 class="mt-1 text-[15px] font-medium text-ink sm:mt-3 sm:text-[17px]">
              {{ algorithm.name }}
            </h2>
            <p class="num mt-0.5 hidden text-[11px] text-ink-subtle sm:block">{{ algorithm.en }}</p>

            <p class="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-ink-muted sm:mt-2 sm:line-clamp-3 sm:text-[13px]">
              {{ questionOf(algorithm.id)?.question ?? algorithm.tagline }}
            </p>

            <div class="mt-2 flex flex-wrap items-center gap-1.5">
              <span
                v-for="ability in questionOf(algorithm.id)?.abilities ?? algorithm.tags.slice(0, 2)"
                :key="ability"
                class="rounded bg-paper-3 px-1.5 py-0.5 text-[10px] text-ink-muted"
              >
                {{ ability }}
              </span>
              <span class="rounded border border-line px-1.5 py-0.5 text-[10px] text-ink-subtle sm:ml-auto">
                {{ algorithm.difficulty }}
              </span>
            </div>

            <span class="mt-3 hidden items-center gap-1 text-xs text-brand sm:inline-flex">
              进入动画
              <span class="transition-transform duration-150 group-hover:translate-x-0.5">→</span>
            </span>
          </div>

          <span
            class="shrink-0 opacity-50 transition-opacity duration-150 group-hover:opacity-100 sm:absolute sm:top-4 sm:right-4"
            :style="{ color: `var(${categoryMap[algorithm.category].colorVar})` }"
            aria-hidden="true"
          >
            <CategoryGlyph :category="algorithm.category" class="h-6 w-6 sm:h-7 sm:w-7" />
          </span>
        </RouterLink>
      </div>
    </div>

    <div v-else class="mt-8 rounded border border-dashed border-line-strong bg-paper-2 px-5 py-8 text-center">
      <p class="text-sm text-ink-muted">当前筛选下没有算法。</p>
      <p class="mt-1 text-xs text-ink-subtle">分类太窄或题目太具体时会出现这种情况，可以放宽一项再看。</p>
      <button type="button" class="mt-3 text-sm text-brand hover:underline" @click="clear">
        清除筛选
      </button>
    </div>
  </div>
</template>

<style scoped>
/* 筛选栏吸顶：38 张卡片要滚很久，筛选条件得一直够得着 */
@media (min-width: 1024px) {
  .atlas-filter:not(.is-tall) {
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

.algo-card {
  position: relative;
  scroll-margin-top: 140px;
}

/* 从详情返回时，给原来的那张卡一个可见的落点 */
.algo-card.is-restored {
  outline: 2px solid var(--color-brand);
  outline-offset: 2px;
  background: var(--color-brand-soft);
}

/* 悬停流光描边：conic 渐变 + mask 挖空，颜色全部取自令牌 */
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
