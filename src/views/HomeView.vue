<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import HeroCollage from '@/components/home/HeroCollage.vue'
import TaskExplorer from '@/components/home/TaskExplorer.vue'
import PathTimeline from '@/components/paths/PathTimeline.vue'
import { algorithmMap, algorithms, categories } from '@/data/algorithms'

interface TitleChar {
  ch: string
  key: string
}

const titleLineOne: TitleChar[] = Array.from('把数学建模算法，').map((ch, index) => ({
  ch,
  key: `a-${index}`,
}))
const titleLineTwoPrefix: TitleChar[] = Array.from('一步一步').map((ch, index) => ({
  ch,
  key: `b-${index}`,
}))
const titleAccent: TitleChar[] = Array.from('看明白').map((ch, index) => ({
  ch,
  key: `c-${index}`,
}))
const animatableKeys = [
  ...titleLineOne.filter((item) => item.ch !== '，').map((item) => item.key),
  ...titleLineTwoPrefix.map((item) => item.key),
  ...titleAccent.map((item) => item.key),
]

const router = useRouter()
const query = ref('')
const shownAlgorithms = ref(0)
const shownCategories = ref(0)
const poppingKey = ref('')
const popKind = ref<'jump' | 'spin'>('jump')
let popTimer = 0
let popInterval = 0
let countFrame = 0
let countTimer = 0

function charClass(key: string): Record<string, boolean> {
  return {
    'is-jumping': poppingKey.value === key && popKind.value === 'jump',
    'is-spinning': poppingKey.value === key && popKind.value === 'spin',
  }
}

function triggerPop(): void {
  let key = poppingKey.value
  while (key === poppingKey.value && animatableKeys.length > 1) {
    key = animatableKeys[Math.floor(Math.random() * animatableKeys.length)] ?? ''
  }
  poppingKey.value = key
  popKind.value = Math.random() < 0.55 ? 'jump' : 'spin'
  window.clearTimeout(popTimer)
  popTimer = window.setTimeout(() => {
    poppingKey.value = ''
  }, 860)
}

function runCountUp(): void {
  const start = performance.now()
  const duration = 1100
  const tick = (now: number): void => {
    const progress = Math.min(1, (now - start) / duration)
    const eased = 1 - Math.pow(1 - progress, 3)
    shownAlgorithms.value = Math.round(eased * algorithms.length)
    shownCategories.value = Math.round(eased * categories.length)
    if (progress < 1) countFrame = requestAnimationFrame(tick)
  }
  countFrame = requestAnimationFrame(tick)
}

onMounted(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce) {
    shownAlgorithms.value = algorithms.length
    shownCategories.value = categories.length
    return
  }
  countTimer = window.setTimeout(runCountUp, 220)
  popInterval = window.setInterval(triggerPop, 3000)
})

onBeforeUnmount(() => {
  window.clearInterval(popInterval)
  window.clearTimeout(popTimer)
  window.clearTimeout(countTimer)
  if (countFrame) cancelAnimationFrame(countFrame)
})

const featuredIds = ['aco', 'sa', 'pso', 'kmeans', 'dijkstra', 'topsis']
const featured = featuredIds
  .map((id) => algorithmMap[id])
  .filter((item): item is NonNullable<typeof item> => Boolean(item))

function categoryOf(algorithm: (typeof featured)[number]) {
  return categories.find((item) => item.id === algorithm.category)
}

function submitSearch(): void {
  const value = query.value.trim()
  router.push({ path: '/algorithms', query: value ? { q: value } : {} })
}
</script>

<template>
  <div>
    <section class="relative overflow-hidden">
      <div class="hero-paper pointer-events-none absolute inset-0" aria-hidden="true" />
      <div
        class="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-paper-2"
        aria-hidden="true"
      />
      <div class="relative mx-auto max-w-[1440px] px-5 pt-10 pb-12 sm:px-8 lg:pt-14 xl:pt-16">
        <div class="grid items-center gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:gap-6 xl:grid-cols-[0.86fr_1.14fr]">
          <div>
            <p class="hero-in flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[11px] tracking-[0.18em] text-ink-subtle uppercase">
              <span class="font-serif text-[13px] tracking-normal text-ink-muted normal-case italic">
                A visual atlas of mathematical modeling
              </span>
              <span class="text-line-strong">/</span>
              <span>数学建模 · 算法可视化</span>
            </p>
            <h1
              class="mt-4 text-[34px] leading-[1.08] font-semibold tracking-[0.04em] sm:text-[50px] sm:tracking-[0.05em] lg:text-[44px] xl:text-[54px]"
              aria-label="把数学建模算法，一步一步看明白。"
            >
              <span class="block overflow-hidden" aria-hidden="true">
                <span class="hero-line">
                  <span
                    v-for="item in titleLineOne"
                    :key="item.key"
                    class="title-char"
                    :class="charClass(item.key)"
                    >{{ item.ch }}</span
                  >
                </span>
              </span>
              <span class="block overflow-hidden pb-3" aria-hidden="true">
                <span class="hero-line hero-line-2">
                  <span
                    v-for="item in titleLineTwoPrefix"
                    :key="item.key"
                    class="title-char"
                    :class="charClass(item.key)"
                    >{{ item.ch }}</span
                  >
                  <span class="relative inline-block text-accent">
                    <span
                      v-for="item in titleAccent"
                      :key="item.key"
                      class="title-char"
                      :class="charClass(item.key)"
                      >{{ item.ch }}</span
                    >
                    <svg
                      class="hero-underline-svg absolute -bottom-1.5 left-0 h-2 w-full"
                      viewBox="0 0 200 8"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M2 5.5C58 1.5 142 1.5 198 4.5"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.5"
                        stroke-linecap="round"
                        pathLength="1"
                        class="hero-underline"
                      />
                    </svg>
                  </span>
                  <span class="title-char">。</span>
                </span>
              </span>
            </h1>
            <p class="hero-in hero-in-3 mt-5 max-w-[56ch] text-[16px] leading-relaxed text-pretty text-ink-muted">
              {{ algorithms.length }} 个常见算法，覆盖优化、评价、预测、聚类、图论、仿真与数据处理。
              每个算法都有可播放、可单步、可调参数的实时画布，配原理、伪代码与常见坑。
            </p>

          <form class="hero-in hero-in-4 mt-7 flex max-w-[520px] flex-col gap-2 sm:flex-row" @submit.prevent="submitSearch">
            <label class="sr-only" for="home-search">搜索算法</label>
            <input
              id="home-search"
              v-model="query"
              type="search"
              placeholder="搜索：蚁群、退火、TOPSIS、最短路…"
              class="min-h-11 flex-1 rounded border border-line-strong bg-paper px-3 text-sm text-ink placeholder:text-ink-subtle"
            />
            <button
              type="submit"
              class="inline-flex min-h-11 items-center justify-center rounded bg-brand-solid px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
            >
              找算法
            </button>
          </form>

          <div class="hero-in hero-in-5 mt-5 flex flex-wrap items-center gap-3">
            <RouterLink
              to="/algorithms"
              class="inline-flex min-h-11 items-center justify-center rounded border border-line-strong px-5 text-sm text-ink transition-colors duration-150 hover:bg-paper-2"
            >
              浏览全部 {{ algorithms.length }} 个算法
            </RouterLink>
            <RouterLink to="/paths" class="text-sm text-brand hover:underline">
              不知道从哪开始？看学习路径 →
            </RouterLink>
          </div>

          <dl class="hero-in hero-in-6 mt-9 grid max-w-[520px] grid-cols-3 gap-4 border-t border-line pt-5">
            <div>
              <dt class="text-xs text-ink-subtle">算法</dt>
              <dd class="num mt-1 text-2xl font-semibold" :aria-label="String(algorithms.length)">
                {{ shownAlgorithms }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-ink-subtle">分类</dt>
              <dd class="num mt-1 text-2xl font-semibold" :aria-label="String(categories.length)">
                {{ shownCategories }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-ink-subtle">可视化</dt>
              <dd class="mt-1 text-2xl font-semibold">全部</dd>
            </div>
          </dl>
        </div>

          <HeroCollage />
        </div>
      </div>
    </section>

    <section class="border-b border-line bg-paper-2">
      <div v-reveal class="mx-auto max-w-[1440px] px-5 py-14 sm:px-8">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="text-[11px] tracking-[0.16em] text-ink-subtle uppercase">Task atlas</p>
            <h2 class="mt-2 text-xl font-semibold tracking-tight">先按任务分类，再选算法</h2>
            <p class="mt-2 max-w-[62ch] text-sm leading-relaxed text-ink-muted">
              数学建模的算法不是按名字记，而是按「你要解决什么问题」记。选一个任务，看看它手上有哪些常用武器。
            </p>
          </div>
          <RouterLink to="/algorithms" class="text-sm text-brand hover:underline">查看全部 →</RouterLink>
        </div>

        <TaskExplorer class="mt-7" />
      </div>
    </section>

    <section v-reveal class="mx-auto max-w-[1440px] px-5 py-14 sm:px-8">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 class="text-xl font-semibold tracking-tight">先看这六个</h2>
          <p class="mt-2 text-sm text-ink-muted">覆盖优化、聚类、图论与评价，每个都有完整动画和控制面板。</p>
        </div>
        <RouterLink to="/algorithms" class="text-sm text-brand hover:underline">更多算法 →</RouterLink>
      </div>

      <div class="featured-atlas mt-7">
        <RouterLink
          v-if="featured[0]"
          v-tilt="{ max: 4 }"
          :to="`/algorithms/${featured[0].id}`"
          class="feature-card group"
          :style="{ '--feature-color': `var(${categoryOf(featured[0])?.colorVar})` }"
        >
          <div class="flex items-center justify-between gap-3">
            <span class="num text-[10px] tracking-[0.16em] text-ink-subtle uppercase">01 / 06 · FIELD PICK</span>
            <span class="flex items-center gap-1.5 text-[11px] text-ink-subtle">
              <span class="inline-block h-1.5 w-1.5 rounded-full" :style="{ background: 'var(--feature-color)' }" />
              {{ categoryOf(featured[0])?.label }}
            </span>
          </div>

          <div class="feature-visual" aria-hidden="true">
            <svg viewBox="0 0 240 118" class="h-full w-full" fill="none">
              <g stroke="var(--feature-color)" stroke-width="0.7" opacity="0.28">
                <path d="M24 80L128 58M24 80L94 66M24 80L184 72M38 52L146 84M76 40L214 60M112 30L166 50M58 88L128 58M38 52L200 36" />
              </g>
              <path
                d="M24 80L58 88L94 66L128 58L146 84L214 60L224 88L184 72L166 50L200 36L112 30L76 40L38 52Z"
                style="stroke: var(--color-ink)"
                stroke-width="1.7"
                stroke-linejoin="round"
              />
              <g style="fill: var(--color-ink)">
                <circle cx="24" cy="80" r="2.6" />
                <circle cx="38" cy="52" r="2.2" />
                <circle cx="58" cy="88" r="2.2" />
                <circle cx="76" cy="40" r="2.2" />
                <circle cx="94" cy="66" r="2.2" />
                <circle cx="112" cy="30" r="2.2" />
                <circle cx="128" cy="58" r="2.2" />
                <circle cx="146" cy="84" r="2.2" />
                <circle cx="166" cy="50" r="2.2" />
                <circle cx="184" cy="72" r="2.2" />
                <circle cx="200" cy="36" r="2.2" />
                <circle cx="214" cy="60" r="2.2" />
                <circle cx="224" cy="88" r="2.2" />
              </g>
              <circle cx="24" cy="80" r="4" style="fill: var(--color-brand)" />
              <g style="fill: var(--color-ink-subtle); font-family: var(--font-mono)" font-size="5.4">
                <text x="8" y="110">13 CITIES · 14 ANTS</text>
                <text x="184" y="110">ITER 14</text>
              </g>
            </svg>
          </div>

          <h3 class="mt-4 text-[22px] font-semibold tracking-tight text-ink">{{ featured[0].name }}</h3>
          <p class="num mt-0.5 text-[11px] text-ink-subtle">{{ featured[0].en }}</p>
          <p class="mt-2 text-[13px] leading-relaxed text-ink-muted">{{ featured[0].tagline }}</p>
          <span class="feature-cta mt-4">
            进入动画
            <span class="transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true">→</span>
          </span>
        </RouterLink>

        <ol class="feature-ledger">
          <li v-for="(algorithm, index) in featured.slice(1)" :key="algorithm.id">
            <RouterLink
              v-tilt="{ max: 2.5 }"
              :to="`/algorithms/${algorithm.id}`"
              class="ledger-row group"
              :style="{ '--feature-color': `var(${categoryOf(algorithm)?.colorVar})` }"
            >
              <span class="num ledger-index">0{{ index + 2 }}</span>
              <span class="min-w-0">
                <span class="flex items-center gap-1.5 text-[10px] text-ink-subtle">
                  <span class="inline-block h-1.5 w-1.5 rounded-full" :style="{ background: 'var(--feature-color)' }" />
                  {{ categoryOf(algorithm)?.label }}
                </span>
                <span class="mt-1 block truncate text-[15px] font-medium text-ink">{{ algorithm.name }}</span>
                <span class="num block truncate text-[10px] text-ink-subtle">{{ algorithm.en }}</span>
              </span>
              <span class="ledger-tagline">{{ algorithm.tagline }}</span>
              <span class="ledger-arrow" aria-hidden="true">→</span>
            </RouterLink>
          </li>
        </ol>
      </div>
    </section>

    <section class="border-y border-line bg-paper-2">
      <div v-reveal class="mx-auto max-w-[1440px] px-5 py-14 sm:px-8">
        <div class="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 class="text-xl font-semibold tracking-tight">不知道怎么开始？按路径走</h2>
            <p class="mt-2 max-w-[52ch] text-sm leading-relaxed text-ink-muted">
              四条路径把算法串成有先后关系的路线：先补数据，再建模，再优化，最后处理网络与随机性。
            </p>
            <RouterLink to="/paths" class="mt-4 inline-flex text-sm text-brand hover:underline">
              查看完整学习路径 →
            </RouterLink>
          </div>
          <PathTimeline compact class="mt-2" />
        </div>
      </div>
    </section>

    <section v-reveal class="mx-auto max-w-[1440px] px-5 py-14 sm:px-8">
      <div class="rounded border border-line bg-paper p-6 sm:p-8">
        <div class="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <p class="text-xs tracking-[0.14em] text-ink-subtle uppercase">拓展 · 对比实验室</p>
            <h2 class="mt-2 text-xl font-semibold tracking-tight">同一个数据集，三个模型，到底该信哪个？</h2>
            <p class="mt-2 max-w-[72ch] text-sm leading-relaxed text-ink-muted">
              实验室保留了原来的多模型对比链路：导入 CSV、声明损失与验证协议，让 OLS、Ridge、kNN
              与回归树在同一套折上比较；结论只有「明确胜出 / 实用等价 / 无法区分」三种。
            </p>
          </div>
          <RouterLink
            to="/lab/data"
            class="inline-flex min-h-11 items-center justify-center rounded bg-brand-solid px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
          >
            进入对比实验室
          </RouterLink>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.title-char {
  display: inline-block;
}

.is-jumping {
  animation: title-jump 780ms cubic-bezier(0.16, 1, 0.3, 1);
}

.is-spinning {
  animation: title-spin 860ms cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes title-jump {
  0%,
  100% {
    transform: none;
  }
  24% {
    transform: translateY(-0.18em) rotate(-4deg);
  }
  52% {
    transform: translateY(0.03em) rotate(2deg);
  }
  74% {
    transform: translateY(-0.06em) rotate(-1deg);
  }
}

@keyframes title-spin {
  0% {
    transform: none;
  }
  42% {
    transform: rotate(180deg) scale(1.1);
    color: var(--color-accent);
  }
  100% {
    transform: rotate(360deg);
  }
}

.featured-atlas {
  display: grid;
  gap: 12px;
}

.feature-card {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--color-line);
  border-top: 2px solid var(--feature-color);
  background: var(--color-paper);
  padding: 20px;
  transition:
    border-color 160ms ease,
    background-color 160ms ease;
}

.feature-card:hover {
  border-color: var(--color-line-strong);
  background: color-mix(in srgb, var(--feature-color) 5%, var(--color-paper));
}

.feature-visual {
  flex: 1;
  min-height: 132px;
  margin-top: 14px;
  border: 1px solid var(--color-line);
  background:
    linear-gradient(
      180deg,
      color-mix(in srgb, var(--feature-color) 6%, var(--color-paper)),
      var(--color-paper)
    );
  padding: 8px;
}

.feature-cta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--color-brand);
}

.feature-ledger {
  border: 1px solid var(--color-line);
  background: var(--color-paper);
}

.feature-ledger li + li {
  border-top: 1px solid var(--color-line);
}

.ledger-row {
  display: grid;
  grid-template-columns: 30px minmax(0, 1.05fr) minmax(0, 1fr) 20px;
  align-items: center;
  gap: 14px;
  padding: 13px 16px;
  transition: background-color 160ms ease;
}

.ledger-row:hover {
  background: var(--color-paper-2);
}

.ledger-index {
  font-size: 10px;
  color: var(--color-ink-subtle);
}

.ledger-tagline {
  font-size: 12px;
  line-height: 1.6;
  color: var(--color-ink-muted);
}

.ledger-arrow {
  justify-self: end;
  color: var(--color-brand);
  transition: transform 150ms ease;
}

.ledger-row:hover .ledger-arrow {
  transform: translateX(2px);
}

@media (min-width: 1024px) {
  .featured-atlas {
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    gap: 18px;
    align-items: stretch;
  }
}

@media (max-width: 639px) {
  .ledger-row {
    grid-template-columns: 26px minmax(0, 1fr) 18px;
    gap: 10px;
    padding: 12px;
  }

  .ledger-tagline {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .is-jumping,
  .is-spinning {
    animation: none;
  }
}
</style>
