<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import FormulaBlock from '@/components/math/FormulaBlock.vue'
import MathText from '@/components/math/MathText.vue'
import CategoryGlyph from '@/components/viz/CategoryGlyph.vue'
import VizPending from '@/components/viz/VizPending.vue'
import { vizFor } from '@/components/viz/registry'
import {
  adjacency,
  algorithmMap,
  categoryOf,
  markPathStop,
  pathStop,
  relatedAlgorithms,
  stopProgress,
  type PathProgress,
  type PathStopProgress,
} from '@/data/algorithms'
import { questionOf } from '@/data/algorithms/questions'
import { verificationOf } from '@/data/algorithms/verification'

const route = useRoute()
const algorithm = computed(() => algorithmMap[String(route.params.id)] ?? null)

const category = computed(() => (algorithm.value ? categoryOf(algorithm.value.category) : null))
const related = computed(() => (algorithm.value ? relatedAlgorithms(algorithm.value) : []))
const viz = computed(() => (algorithm.value ? vizFor(algorithm.value.id) : null))
const question = computed(() => (algorithm.value ? questionOf(algorithm.value.id) : null))
const questionText = computed(() => question.value?.question ?? algorithm.value?.tagline ?? '')

/* ---------- 验证材料：正常、边界、解释各一条，没有材料就不显示区块 ---------- */

const verification = computed(() => (algorithm.value ? verificationOf(algorithm.value.id) : null))

const verificationItems = computed(() => {
  const material = verification.value
  if (!material) return []
  return [
    { key: 'normal', label: '正常', text: material.normal, chip: 'bg-paper-3 text-win' },
    { key: 'boundary', label: '边界', text: material.boundary, chip: 'bg-danger-soft text-danger' },
    { key: 'explanation', label: '解释', text: material.explanation, chip: 'bg-brand-soft text-brand' },
  ]
})

/* ---------- 讲解步骤播放器：先讲清动作，再交给动画 ---------- */

const stepIndex = ref(0)
const stepPlaying = ref(false)
const stepSpeed = ref(1)
let stepTimer: number | null = null

const steps = computed(() => algorithm.value?.steps ?? [])

const currentStep = computed(
  () => steps.value[stepIndex.value] ?? steps.value[0] ?? { title: '', text: '' },
)

const prevReason = computed(() =>
  stepIndex.value <= 0 ? '已经在第 1 步，前面没有生成的动作' : '',
)
const nextReason = computed(() =>
  stepIndex.value >= steps.value.length - 1 ? '已经是最后一步，后面没有生成的动作' : '',
)

const pseudoLine = computed(() => {
  const lines = algorithm.value?.pseudocode.length ?? 0
  if (lines === 0) return -1
  const last = Math.max(1, steps.value.length - 1)
  return Math.min(lines - 1, Math.round((stepIndex.value / last) * (lines - 1)))
})

function stopPlayback(): void {
  stepPlaying.value = false
  if (stepTimer !== null) {
    window.clearInterval(stepTimer)
    stepTimer = null
  }
}

function schedule(): void {
  if (stepTimer !== null) window.clearInterval(stepTimer)
  stepTimer = window.setInterval(() => {
    if (stepIndex.value >= steps.value.length - 1) {
      stopPlayback()
      return
    }
    stepIndex.value += 1
  }, Math.round(1800 / stepSpeed.value))
}

function startPlayback(): void {
  if (steps.value.length < 2) return
  if (stepIndex.value >= steps.value.length - 1) stepIndex.value = 0
  stepPlaying.value = true
  schedule()
}

function togglePlayback(): void {
  if (stepPlaying.value) stopPlayback()
  else startPlayback()
}

function prevStep(): void {
  stopPlayback()
  stepIndex.value = Math.max(0, stepIndex.value - 1)
}

function nextStep(): void {
  stopPlayback()
  stepIndex.value = Math.min(steps.value.length - 1, stepIndex.value + 1)
}

function goStep(index: number): void {
  stopPlayback()
  stepIndex.value = Math.max(0, Math.min(steps.value.length - 1, index))
}

function resetSteps(): void {
  stopPlayback()
  stepIndex.value = 0
}

watch(stepSpeed, () => {
  if (stepPlaying.value) schedule()
})

/* ---------- 路线来源与下一站 ---------- */

const routeStop = computed(() => {
  const current = algorithm.value
  const pathId = typeof route.query.fromPath === 'string' ? route.query.fromPath : ''
  if (!current || !pathId) return null
  const stop = pathStop(pathId, current.id)
  if (!stop) return null
  const raw = typeof route.query.stop === 'string' ? Number(route.query.stop) : Number.NaN
  // stop 只做校验：和路线数据对得上就用它，对不上以算法 id 找到的站次为准
  const index = Number.isInteger(raw) && raw === stop.index ? raw : stop.index
  return {
    pathId: stop.path.id,
    pathTitle: stop.path.title,
    index,
    total: stop.path.steps.length,
    prev: stop.prev,
    next: stop.next,
  }
})

const navigation = computed(() => {
  const current = algorithm.value
  if (!current) return { prev: null, next: null, label: '' }
  const stop = routeStop.value
  if (stop) {
    return {
      prev: stop.prev ? (algorithmMap[stop.prev] ?? null) : null,
      next: stop.next ? (algorithmMap[stop.next] ?? null) : null,
      label: `路线 · ${stop.pathTitle}`,
    }
  }
  const near = adjacency(current.id)
  return { prev: near.prev, next: near.next, label: '' }
})

function navQuery(id: string): Record<string, string> {
  const stop = routeStop.value
  if (!stop) return {}
  const target = pathStop(stop.pathId, id)
  return target ? { fromPath: stop.pathId, stop: String(target.index) } : {}
}

const backQuery = computed<Record<string, string>>(() => {
  const next: Record<string, string> = {}
  if (typeof route.query.q === 'string' && route.query.q) next.q = route.query.q
  if (typeof route.query.category === 'string' && route.query.category) {
    next.category = route.query.category
  }
  // 只有从图鉴进来时才恢复滚动与焦点；从学习路径进来时应该回到图鉴顶部
  if (algorithm.value && !route.query.fromPath) {
    next.focus = algorithm.value.id
    next.restore = '1'
  }
  return next
})

/* ---------- 本机进度 ---------- */

const progress = ref<PathProgress>({})

const myProgress = computed<PathStopProgress>(() =>
  algorithm.value ? stopProgress(progress.value, algorithm.value.id) : { seen: false, action: false, explained: false },
)

function toggleProgress(key: keyof PathStopProgress): void {
  const current = algorithm.value
  if (!current) return
  const patch: Partial<PathStopProgress> = {}
  patch[key] = !myProgress.value[key]
  progress.value = markPathStop(current.id, patch)
}

watch(
  algorithm,
  (value) => {
    document.title = value ? `${value.name} · 白箱` : '没有找到这个算法 · 白箱'
    stepIndex.value = 0
    stopPlayback()
    if (value) progress.value = markPathStop(value.id, { seen: true })
  },
  { immediate: true },
)

/* ---------- 章节导航、移动端目录与底部资料面板 ---------- */

const sections = [
  { id: 'viz', label: '动画' },
  { id: 'idea', label: '原理' },
  { id: 'when', label: '适用与不适用' },
  { id: 'pitfalls', label: '常见坑' },
  { id: 'complexity', label: '复杂度' },
  { id: 'related', label: '相关算法' },
]

const activeSection = ref('viz')
const tocOpen = ref(false)
const mobilePanel = ref<'step' | 'params'>('step')
const sheet = ref<'code' | 'formula' | 'params' | null>(null)

const sheetLabel = computed(() => {
  if (sheet.value === 'code') return '伪代码'
  if (sheet.value === 'formula') return '核心式子'
  return '参数'
})

const progressKeys = [
  { key: 'seen', label: '看过' },
  { key: 'action', label: '完成操作' },
  { key: 'explained', label: '能解释' },
] as const

const sheetTabs = [
  { key: 'code', label: '伪代码' },
  { key: 'formula', label: '公式' },
  { key: 'params', label: '参数' },
] as const

const reducedMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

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

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  sheet.value = null
  tocOpen.value = false
}

onMounted(() => {
  updateActiveSection()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
  window.removeEventListener('keydown', onKeydown)
  stopPlayback()
})

function scrollTo(id: string): void {
  tocOpen.value = false
  void nextTick(() => {
    document.getElementById(id)?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  })
}

function openSheet(tab: 'code' | 'formula' | 'params'): void {
  sheet.value = sheet.value === tab ? null : tab
}

/** 参数由每个算法自己的 VizFrame 提供，这里只负责把用户送到那个面板 */
function jumpToParams(): void {
  sheet.value = null
  const frame = document.getElementById('viz')
  const target: Element | null = frame?.querySelector('aside') ?? frame
  target?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' })
}

function splitWhen(item: string): { lead: string; rest: string } {
  const index = item.indexOf('：')
  if (index <= 0) return { lead: '', rest: item }
  return { lead: item.slice(0, index), rest: item.slice(index + 1) }
}
</script>

<template>
  <div v-if="algorithm && category" class="detail mx-auto max-w-[1280px] px-5 pt-5 pb-28 sm:px-8 lg:pt-6 lg:pb-12">
    <!-- 面包屑、分类、难度、英文名压成一条辅助行，把画布尽量往上提 -->
    <nav
      aria-label="面包屑"
      class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-subtle"
    >
      <RouterLink :to="{ path: '/algorithms', query: backQuery }" class="hover:text-ink">
        算法图鉴
      </RouterLink>
      <span aria-hidden="true">/</span>
      <RouterLink
        :to="{ path: '/algorithms', query: { category: category.id } }"
        class="hover:text-ink"
      >
        {{ category.label }}
      </RouterLink>
      <span aria-hidden="true">/</span>
      <span class="text-ink-muted">{{ algorithm.name }}</span>
      <span class="ml-auto flex flex-wrap items-center gap-x-2 gap-y-1">
        <span class="rounded border border-line px-1.5 py-0.5">{{ algorithm.difficulty }}</span>
        <span class="num">{{ algorithm.en }}</span>
      </span>
    </nav>

    <header class="mt-1.5 flex items-start justify-between gap-4">
      <div class="min-w-0">
        <h1 class="text-[26px] leading-tight font-semibold tracking-tight sm:text-[32px]">
          {{ algorithm.name }}
        </h1>
        <p class="mt-1 text-[14px] leading-snug text-ink">{{ questionText }}</p>
        <p class="mt-0.5 line-clamp-1 text-[12.5px] text-ink-muted">{{ algorithm.tagline }}</p>
      </div>
      <span
        class="mt-1 hidden shrink-0 sm:block"
        :style="{ color: `var(${category.colorVar})` }"
        aria-hidden="true"
      >
        <CategoryGlyph :category="algorithm.category" class="h-9 w-9" />
      </span>
    </header>

    <section id="viz" v-reveal class="mt-3 scroll-mt-20">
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

    <p
      v-if="routeStop"
      class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded border border-line bg-paper-2 px-2.5 py-1.5 text-[11px] text-ink-muted"
    >
      <span class="text-ink-subtle">正在走</span>
      <strong class="font-medium text-ink">{{ routeStop.pathTitle }}</strong>
      <span class="num">第 {{ routeStop.index + 1 }} / {{ routeStop.total }} 站</span>
      <RouterLink to="/paths" class="ml-auto text-brand hover:underline">返回路径 →</RouterLink>
    </p>

    <!-- 手机：画布之后先给时间轴、三个核心操作和一句解释，长内容再往下放 -->
    <div class="mt-3 space-y-2.5 lg:hidden">
      <div class="rounded border border-line bg-paper-2 px-3 py-2.5">
        <div class="flex items-center justify-between gap-2">
          <p class="text-[11px] font-medium text-ink">时间轴</p>
          <p class="num text-[11px] text-ink-subtle">第 {{ stepIndex + 1 }} / {{ steps.length }} 步</p>
        </div>
        <div class="mt-2 flex gap-1">
          <button
            v-for="(step, index) in steps"
            :key="step.title"
            type="button"
            class="h-1.5 flex-1 rounded-full"
            :class="index <= stepIndex ? 'bg-brand-solid' : 'bg-line-strong'"
            :aria-label="`第 ${index + 1} 步：${step.title}`"
            :aria-current="index === stepIndex ? 'step' : undefined"
            @click="goStep(index)"
          />
        </div>
        <p class="mt-2 text-[13px] font-medium text-ink">{{ currentStep.title }}</p>
      </div>

      <div class="grid grid-cols-3 gap-1.5" role="group" aria-label="本页核心操作">
        <button
          type="button"
          class="min-h-10 rounded-full border px-2 text-[12px] transition-colors duration-150"
          :class="mobilePanel === 'params' ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
          :aria-pressed="mobilePanel === 'params'"
          @click="mobilePanel = 'params'"
        >
          调整参数
        </button>
        <button
          type="button"
          class="min-h-10 rounded-full border px-2 text-[12px] transition-colors duration-150"
          :class="mobilePanel === 'step' ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
          :aria-pressed="mobilePanel === 'step'"
          @click="mobilePanel = 'step'"
        >
          查看这一步
        </button>
        <button
          type="button"
          class="min-h-10 rounded-full border px-2 text-[12px] transition-colors duration-150"
          :class="tocOpen ? 'border-brand-solid bg-brand-solid text-white' : 'border-line-strong bg-paper text-ink-muted'"
          :aria-expanded="tocOpen"
          @click="tocOpen = !tocOpen"
        >
          本页目录
        </button>
      </div>

      <div v-if="mobilePanel === 'step'" class="rounded border border-line bg-paper p-3">
        <p class="text-[11px] text-ink-subtle">这一步</p>
        <p class="mt-1 text-[13px] font-medium text-ink">{{ currentStep.title }}</p>
        <p class="mt-1 text-[12.5px] leading-relaxed text-ink-muted">
          <MathText :text="currentStep.text" />
        </p>
        <div class="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            class="min-h-9 rounded border border-line-strong px-2.5 text-[11px] text-ink-muted disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="stepIndex === 0"
            :title="prevReason || undefined"
            @click="prevStep"
          >
            ← 上一步
          </button>
          <button
            type="button"
            class="min-h-9 rounded bg-brand-solid px-3 text-[11px] font-medium text-white"
            @click="togglePlayback"
          >
            {{ stepPlaying ? '暂停' : stepIndex >= steps.length - 1 ? '重播' : '播放' }}
          </button>
          <button
            type="button"
            class="min-h-9 rounded border border-line-strong px-2.5 text-[11px] text-ink-muted disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="stepIndex >= steps.length - 1"
            :title="nextReason || undefined"
            @click="nextStep"
          >
            下一步 →
          </button>
          <span class="num text-[11px] text-ink-subtle">{{ stepIndex + 1 }}/{{ steps.length }}</span>
        </div>
        <p v-if="prevReason || nextReason" class="mt-1 text-[11px] text-ink-subtle">
          {{ prevReason || nextReason }}
        </p>
      </div>

      <div v-else class="rounded border border-line bg-paper p-3">
        <p class="text-[11px] text-ink-subtle">参数</p>
        <p class="mt-1 text-[12.5px] leading-relaxed text-ink-muted">
          参数在动画面板里：拖动滑块或切换选项后，场景会按新参数重置，旧状态不会带进来。
        </p>
        <button type="button" class="mt-2 min-h-9 text-[12px] text-brand hover:underline" @click="jumpToParams">
          跳到参数区 →
        </button>
      </div>

      <div v-if="tocOpen" class="rounded border border-line bg-paper p-2">
        <nav aria-label="本页目录">
          <button
            v-for="section in sections"
            :key="section.id"
            type="button"
            class="flex min-h-9 w-full items-center justify-between gap-2 border-l-2 px-2.5 text-left text-[12px] transition-colors duration-150"
            :class="activeSection === section.id ? 'border-brand font-medium text-brand' : 'border-line text-ink-muted'"
            :aria-current="activeSection === section.id ? 'location' : undefined"
            @click="scrollTo(section.id)"
          >
            {{ section.label }}
            <span aria-hidden="true">→</span>
          </button>
        </nav>

        <div class="mt-2 border-t border-line pt-2">
          <p class="px-1 text-[11px] text-ink-subtle">我的进度（只存在本机）</p>
          <div class="mt-1 flex flex-wrap gap-1.5">
            <button
              v-for="item in progressKeys"
              :key="item.key"
              type="button"
              class="min-h-9 rounded-full border px-2.5 text-[11px]"
              :class="myProgress[item.key] ? 'border-win text-win' : 'border-line-strong text-ink-subtle'"
              :aria-pressed="myProgress[item.key]"
              @click="toggleProgress(item.key)"
            >
              {{ item.label }}
            </button>
          </div>
          <RouterLink to="/paths" class="mt-1.5 inline-block text-[11px] text-brand hover:underline">
            去路径页看进度 →
          </RouterLink>
          <RouterLink
            v-if="algorithm.lab"
            :to="algorithm.lab.to"
            class="mt-1 block text-[11px] text-brand hover:underline"
          >
            {{ algorithm.lab.label }} →
          </RouterLink>
        </div>
      </div>
    </div>

    <div class="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_260px]">
      <div class="min-w-0">
        <section id="idea" v-reveal class="scroll-mt-24">
          <h2 class="text-xl font-semibold tracking-tight">它是怎么工作的</h2>
          <p class="mt-3 max-w-[74ch] text-[14px] leading-relaxed text-ink-muted">
            {{ algorithm.summary }}
          </p>

          <div class="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <ol class="space-y-2">
              <li v-for="(step, index) in steps" :key="step.title">
                <button
                  type="button"
                  class="flex w-full items-start gap-3 rounded border p-3 text-left transition-colors duration-150"
                  :class="index === stepIndex ? 'border-brand bg-brand-soft/40' : 'border-line bg-paper hover:border-line-strong'"
                  :aria-current="index === stepIndex ? 'step' : undefined"
                  @click="goStep(index)"
                >
                  <span
                    class="num mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px]"
                    :style="{ borderColor: `var(${category.colorVar})`, color: `var(${category.colorVar})` }"
                  >
                    {{ index + 1 }}
                  </span>
                  <span class="min-w-0">
                    <span class="block text-sm font-medium text-ink">{{ step.title }}</span>
                    <span class="mt-1 block text-[13px] leading-relaxed text-ink-muted">
                      <MathText :text="step.text" />
                    </span>
                  </span>
                </button>
              </li>
            </ol>

            <!-- 桌面：这一步先给动作与前后数字，再给伪代码 -->
            <aside class="hidden lg:block">
              <div class="sticky top-24 rounded border border-line bg-paper-2 p-4">
                <p class="text-[10px] tracking-[0.16em] text-ink-subtle uppercase">This step</p>
                <p class="mt-1 text-[11px] text-ink-subtle">
                  第 <span class="num text-ink">{{ stepIndex + 1 }}</span> /
                  <span class="num">{{ steps.length }}</span> 步
                </p>
                <h3 class="mt-1 text-sm font-medium text-ink">{{ currentStep.title }}</h3>
                <p class="mt-1 text-[12.5px] leading-relaxed text-ink-muted">
                  <MathText :text="currentStep.text" />
                </p>

                <dl class="mt-3 grid grid-cols-2 gap-2 border-y border-line py-2 text-[11px]">
                  <div>
                    <dt class="text-ink-subtle">前面已有</dt>
                    <dd class="num mt-0.5 text-sm text-ink">{{ stepIndex }} 步</dd>
                  </div>
                  <div>
                    <dt class="text-ink-subtle">后面还剩</dt>
                    <dd class="num mt-0.5 text-sm text-ink">{{ steps.length - stepIndex - 1 }} 步</dd>
                  </div>
                </dl>

                <div class="mt-3 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    class="min-h-9 rounded border border-line-strong bg-paper px-2 text-[11px] text-ink-muted disabled:cursor-not-allowed disabled:opacity-40"
                    :disabled="stepIndex === 0"
                    :title="prevReason || undefined"
                    @click="prevStep"
                  >
                    ← 上一步
                  </button>
                  <button
                    type="button"
                    class="min-h-9 rounded bg-brand-solid px-2.5 text-[11px] font-medium text-white"
                    @click="togglePlayback"
                  >
                    {{ stepPlaying ? '暂停' : stepIndex >= steps.length - 1 ? '重播' : '播放' }}
                  </button>
                  <button
                    type="button"
                    class="min-h-9 rounded border border-line-strong bg-paper px-2 text-[11px] text-ink-muted disabled:cursor-not-allowed disabled:opacity-40"
                    :disabled="stepIndex >= steps.length - 1"
                    :title="nextReason || undefined"
                    @click="nextStep"
                  >
                    下一步 →
                  </button>
                  <span class="num rounded border border-line px-1.5 py-1 text-[10px] text-ink-subtle">
                    {{ stepIndex + 1 }}/{{ steps.length }}
                  </span>
                  <label class="inline-flex items-center gap-1 text-[10px] text-ink-subtle">
                    <span class="sr-only">讲解速度</span>
                    <select
                      class="min-h-9 rounded border border-line-strong bg-paper px-1 text-[10px] text-ink"
                      :value="stepSpeed"
                      @change="stepSpeed = Number(($event.target as HTMLSelectElement).value)"
                    >
                      <option :value="0.5">0.5×</option>
                      <option :value="1">1×</option>
                      <option :value="2">2×</option>
                      <option :value="4">4×</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    class="min-h-9 rounded border border-line-strong bg-paper px-2 text-[11px] text-ink-muted"
                    @click="resetSteps"
                  >
                    重置
                  </button>
                </div>
                <p v-if="prevReason || nextReason" class="mt-1.5 text-[11px] text-ink-subtle">
                  {{ prevReason || nextReason }}
                </p>

                <div class="mt-4 border-t border-line pt-3">
                  <p class="text-xs font-medium text-ink">伪代码</p>
                  <ol class="num mt-2 max-h-56 space-y-0.5 overflow-y-auto font-mono text-[11px] leading-relaxed">
                    <li
                      v-for="(line, index) in algorithm.pseudocode"
                      :key="index"
                      class="flex gap-2 rounded px-2 py-0.5"
                      :class="index === pseudoLine ? 'bg-brand-soft font-medium text-brand' : 'text-ink-muted'"
                    >
                      <span class="w-3 shrink-0 text-right text-ink-subtle">{{ index + 1 }}</span>
                      <span class="min-w-0 flex-1 whitespace-pre-wrap"><MathText :text="line" /></span>
                    </li>
                  </ol>
                </div>
              </div>
            </aside>
          </div>

          <!-- 公式在手机上收进底部资料面板，避免长公式把小屏撑出横向滚动 -->
          <div class="relative mt-6 hidden overflow-hidden rounded border border-line bg-paper-2 px-5 py-6 lg:block">
            <span
              class="absolute inset-y-0 left-0 w-0.5"
              :style="{ background: `var(${category.colorVar})` }"
              aria-hidden="true"
            />
            <div class="flex items-center justify-between gap-3">
              <p class="text-xs font-medium tracking-wide text-ink-subtle">核心式子</p>
              <span class="rounded border border-line px-1.5 py-0.5 text-[10px] text-ink-subtle">LaTeX</span>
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

        <section v-if="verification" v-reveal class="mt-8 scroll-mt-24">
          <details class="rounded border border-line bg-paper">
            <summary
              class="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden"
            >
              <span class="text-sm font-medium text-ink">验证材料</span>
              <span class="num text-[11px] text-ink-subtle">3 项 · 点开核对</span>
            </summary>
            <ul class="divide-y divide-line border-t border-line px-4">
              <li
                v-for="item in verificationItems"
                :key="item.key"
                class="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-start sm:gap-3"
              >
                <span class="shrink-0 self-start rounded px-1.5 py-0.5 text-[10px]" :class="item.chip">
                  {{ item.label }}
                </span>
                <p class="min-w-0 text-[13px] leading-relaxed break-words text-ink-muted">{{ item.text }}</p>
              </li>
            </ul>
          </details>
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
              <p class="mt-1 text-xs leading-relaxed text-ink-muted">{{ questionOf(item.id)?.question ?? item.tagline }}</p>
            </RouterLink>
          </div>
          <p v-else class="mt-3 text-sm text-ink-muted">这个条目暂时没有关联算法。</p>
        </section>

        <nav class="mt-12 grid gap-3 border-t border-line pt-5 sm:grid-cols-2" aria-label="相邻算法">
          <RouterLink
            v-if="navigation.prev"
            :to="{ path: `/algorithms/${navigation.prev.id}`, query: navQuery(navigation.prev.id) }"
            class="card-lift rounded border border-line bg-paper p-4"
          >
            <span class="text-[11px] text-ink-subtle">← {{ routeStop ? '路线上一站' : '上一个' }}</span>
            <span class="mt-1 block text-sm font-medium text-ink">{{ navigation.prev.name }}</span>
          </RouterLink>
          <RouterLink
            v-if="navigation.next"
            :to="{ path: `/algorithms/${navigation.next.id}`, query: navQuery(navigation.next.id) }"
            class="card-lift rounded border border-line bg-paper p-4 sm:text-right"
            :class="{ 'sm:col-start-2': !navigation.prev }"
          >
            <span class="text-[11px] text-ink-subtle">{{ routeStop ? '路线下一站' : '下一个' }} →</span>
            <span class="mt-1 block text-sm font-medium text-ink">{{ navigation.next.name }}</span>
            <span v-if="navigation.label" class="mt-0.5 block text-[10px] text-ink-subtle">{{ navigation.label }}</span>
          </RouterLink>
          <RouterLink
            v-else-if="routeStop"
            to="/paths"
            class="card-lift rounded border border-line bg-paper-2 p-4 sm:col-start-2 sm:text-right"
          >
            <span class="text-[11px] text-ink-subtle">这条路线已走完</span>
            <span class="mt-1 block text-sm font-medium text-brand">回到学习路径 →</span>
          </RouterLink>
        </nav>
      </div>

      <aside class="hidden lg:block">
        <div class="sticky top-24 space-y-5">
          <div class="rounded border border-line bg-paper-2 p-4">
            <p class="text-xs font-medium text-ink">我的进度</p>
            <p class="mt-1 text-[11px] leading-relaxed text-ink-subtle">只保存在本机，用于路径页的进度线。</p>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <button
                v-for="item in progressKeys"
                :key="item.key"
                type="button"
                class="min-h-8 rounded-full border px-2 text-[11px]"
                :class="myProgress[item.key] ? 'border-win text-win' : 'border-line-strong text-ink-subtle'"
                :aria-pressed="myProgress[item.key]"
                @click="toggleProgress(item.key)"
              >
                {{ item.label }}
              </button>
            </div>
            <RouterLink to="/paths" class="mt-2 inline-block text-[11px] text-brand hover:underline">
              去路径页看进度 →
            </RouterLink>
          </div>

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
            <div v-if="question" class="mt-2 flex flex-wrap gap-1">
              <span
                v-for="ability in question.abilities"
                :key="ability"
                class="rounded bg-paper-3 px-1.5 py-0.5 text-[10px] text-ink-muted"
              >
                {{ ability }}
              </span>
            </div>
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

    <!-- 手机底部资料面板：伪代码 / 公式 / 参数，最多占 45% 视口 -->
    <div class="lg:hidden">
      <div class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper">
        <div
          v-if="sheet"
          class="sheet-panel overflow-y-auto border-b border-line px-4 pt-3 pb-4"
          role="region"
          :aria-label="sheetLabel"
        >
          <div class="flex items-center justify-between gap-3">
            <p class="text-xs font-medium text-ink">{{ sheetLabel }}</p>
            <button type="button" class="min-h-8 text-[11px] text-ink-subtle" @click="sheet = null">
              收起
            </button>
          </div>

          <div v-if="sheet === 'code'" class="mt-2">
            <ol class="num space-y-0.5 font-mono text-[11px] leading-relaxed">
              <li
                v-for="(line, index) in algorithm.pseudocode"
                :key="index"
                class="flex gap-2 rounded px-2 py-0.5"
                :class="index === pseudoLine ? 'bg-brand-soft font-medium text-brand' : 'text-ink-muted'"
              >
                <span class="w-3 shrink-0 text-right text-ink-subtle">{{ index + 1 }}</span>
                <span class="min-w-0 flex-1 whitespace-pre-wrap"><MathText :text="line" /></span>
              </li>
            </ol>
          </div>

          <div v-else-if="sheet === 'formula'" class="mt-2">
            <FormulaBlock :latex="algorithm.formula" />
          </div>

          <div v-else class="mt-2">
            <p class="text-[12.5px] leading-relaxed text-ink-muted">
              参数由每个算法自己的动画面板提供：拖动滑块或切换选项后，动画会按新参数重置。
            </p>
            <button type="button" class="mt-2 min-h-9 text-[12px] text-brand hover:underline" @click="jumpToParams">
              跳到参数区 →
            </button>
          </div>
        </div>

        <div class="grid grid-cols-3 pb-[env(safe-area-inset-bottom)]" role="group" aria-label="本页资料">
          <button
            v-for="item in sheetTabs"
            :key="item.key"
            type="button"
            class="min-h-11 border-r border-line text-[12px] last:border-r-0"
            :class="sheet === item.key ? 'bg-brand-soft font-medium text-brand' : 'text-ink-muted'"
            :aria-expanded="sheet === item.key"
            @click="openSheet(item.key)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>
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

<style scoped>
.sheet-panel {
  /* 手机上的资料面板最多占 45% 视口，正文仍然露在上面 */
  max-height: 45dvh;
}

@media (prefers-reduced-motion: reduce) {
  .sheet-panel {
    scroll-behavior: auto;
  }
}
</style>
