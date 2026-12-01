<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import StageHeader from '@/components/layout/StageHeader.vue'
import { buildBundle, bundleToZip } from '@/core/export/bundle'
import { conclusionSentence, type Tone } from '@/core/export/markdown'
import { useDataStore } from '@/stores/data'
import { useRunStore } from '@/stores/run'

const data = useDataStore()
const run = useRunStore()
const router = useRouter()

const tone = ref<Tone>('strict')
const ready = computed(() => Boolean(run.result && run.verdict))

const dataHash = ref<string | null>(null)
const hashPending = ref(false)
let hashToken = 0

watch(
  () => data.dataset,
  async (dataset) => {
    const token = ++hashToken
    if (!dataset) {
      dataHash.value = null
      hashPending.value = false
      return
    }
    const subtle = globalThis.crypto?.subtle
    if (!subtle) {
      dataHash.value = null
      hashPending.value = false
      return
    }
    hashPending.value = true
    try {
      const payload = new TextEncoder().encode(
        JSON.stringify({ headers: dataset.headers, rows: dataset.rows }),
      )
      const digest = await subtle.digest('SHA-256', payload)
      if (token !== hashToken) return
      dataHash.value = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('')
    } catch {
      if (token === hashToken) dataHash.value = null
    } finally {
      if (token === hashToken) hashPending.value = false
    }
  },
  { immediate: true },
)

const sentence = computed(() => {
  if (!run.verdict) return ''
  return conclusionSentence(run.verdict, tone.value)
})

const meta = computed(() => ({
  datasetName: data.dataset?.name ?? '未命名数据',
  createdAt: new Date().toISOString(),
  software: '白箱 v0.1.0',
  dataSha256: dataHash.value,
}))

const files = computed(() => {
  if (!run.result || !run.verdict) return []
  return buildBundle(run.result, run.verdict, run.reasons, meta.value)
})

function download(name: string, content: string | Blob): void {
  const blob =
    typeof content === 'string'
      ? new Blob([content], { type: 'text/plain;charset=utf-8' })
      : content
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function downloadZip(): void {
  if (files.value.length === 0) return
  download('whitebox-repro.zip', bundleToZip(files.value))
}

function downloadFile(name: string): void {
  const file = files.value.find((item) => item.name === name)
  if (file) download(name, file.content)
}

function startOver(): void {
  data.clear()
  void router.push('/lab/data')
}
</script>

<template>
  <section>
    <StageHeader
      :step="5"
      title="导出"
      description="导出的不是一张截图，而是一份能被别人独立复算的材料。evaluate.py 只重算 RMSE / MAE / R²，不重跑模型。"
    />

    <div v-if="!ready" class="mt-8 rounded border border-dashed border-line-strong bg-paper-2 px-6 py-12 text-center">
      <p class="text-sm text-ink-muted">还没有运行结果，先完成一次判定。</p>
      <RouterLink to="/lab/models" class="mt-3 inline-block text-sm text-brand hover:underline">
        去运行
      </RouterLink>
    </div>

    <template v-else>
      <section class="mt-6 rounded border border-line p-5">
        <h2 class="text-sm font-medium">一句话结论</h2>
        <div class="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="语气">
          <label
            v-for="option in [
              { value: 'strict', label: '严谨' },
              { value: 'concise', label: '简洁' },
              { value: 'plain', label: '口语' },
            ]"
            :key="option.value"
            class="inline-flex min-h-11 cursor-pointer items-center rounded border px-3 py-1.5 text-xs transition-colors duration-150"
            :class="tone === option.value ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink-muted'"
          >
            <input v-model="tone" type="radio" :value="option.value" class="sr-only" />
            {{ option.label }}
          </label>
        </div>
        <p class="mt-4 border-l-2 border-brand pl-3 text-[15px] leading-relaxed text-ink">
          {{ sentence }}
        </p>
      </section>

      <section class="mt-8">
        <h2 class="text-base font-semibold tracking-tight">下载</h2>
        <div class="mt-3 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            class="cursor-pointer rounded bg-brand-solid px-5 py-3 text-left text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-solid-hover"
            @click="downloadZip"
          >
            复现包（zip）
            <span class="mt-1 block text-xs font-normal opacity-80">
              manifest · 预测值 · 全部折指标 · 表格 · 方法段落 · evaluate.py
            </span>
          </button>
          <div class="grid gap-2">
            <button
              type="button"
              class="inline-flex min-h-11 cursor-pointer items-center rounded border border-line-strong px-4 py-2 text-left text-sm transition-colors duration-150 hover:bg-paper-2"
              @click="downloadFile('metrics.md')"
            >
              结果表 Markdown
            </button>
            <button
              type="button"
              class="inline-flex min-h-11 cursor-pointer items-center rounded border border-line-strong px-4 py-2 text-left text-sm transition-colors duration-150 hover:bg-paper-2"
              @click="downloadFile('metrics.tex')"
            >
              LaTeX 表格（booktabs）
            </button>
            <button
              type="button"
              class="inline-flex min-h-11 cursor-pointer items-center rounded border border-line-strong px-4 py-2 text-left text-sm transition-colors duration-150 hover:bg-paper-2"
              @click="downloadFile('methods.md')"
            >
              方法段落
            </button>
          </div>
        </div>
      </section>

      <section class="mt-9 rounded border border-line bg-paper-2 p-5">
        <h2 class="text-sm font-medium">复现边界</h2>
        <p class="mt-2 text-[13px] leading-relaxed text-ink-muted">
          复现包里的 <span class="font-mono text-xs">evaluate.py</span> 只从
          <span class="font-mono text-xs">predictions.csv</span>
          重算 RMSE / MAE / R²，并与导出的折指标比对，容差 1e-9。它不重跑模型、不依赖 numpy 或 pandas——
          证明的是「这三项指标可独立复算」，不是「模型可被 Python 复现」。导出块范围为
          <span class="font-mono text-xs">repeat=0, fold=0</span>。
        </p>
        <p class="mt-2 break-all text-xs text-ink-subtle">
          数据指纹（SHA-256）：{{ dataHash ?? (hashPending ? '计算中…' : '不可用（浏览器不支持 Web Crypto）') }}
        </p>
        <p class="mt-2 text-xs text-ink-subtle">
          文件清单：{{ files.map((file) => file.name).join(' · ') }}
        </p>
      </section>

      <div class="mt-9 flex flex-wrap items-center gap-4 border-t border-line pt-5">
        <RouterLink to="/lab/verdict" class="text-sm text-brand hover:underline">回到结论</RouterLink>
        <button type="button" class="text-sm text-ink-muted hover:underline" @click="startOver">
          换一份数据
        </button>
      </div>
    </template>
  </section>
</template>
