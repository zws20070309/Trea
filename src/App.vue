<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue'
import AppShell from './components/layout/AppShell.vue'
import { loadDraft, loadRunRecord, saveDraft, saveRunRecord } from './core/persist/lab'
import { useDataStore } from './stores/data'
import { useRunStore } from './stores/run'
import { useSettingsStore } from './stores/settings'

const data = useDataStore()
const run = useRunStore()
const settings = useSettingsStore()

let saveTimer = 0
let hydrated = false

/** IndexedDB 不能结构化克隆 Vue 的响应式代理，先转成纯数据 */
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function scheduleSave(): void {
  if (!hydrated) return
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    // 草稿：只存数据与选列，永远不含结论
    void saveDraft(
      plain({
        version: 2,
        savedAt: new Date().toISOString(),
        dataset: data.dataset,
        target: data.target,
        features: data.features,
        timeColumn: data.timeColumn,
        merge: data.mergeStrategy,
        settings: {
          mainMetric: settings.mainMetric,
          delta: settings.delta,
          seed: settings.seed,
        },
      }),
    )
    // 完成记录：只有与当前数据、清洗规则、设置一致的运行才写入，单独存档
    if (run.canExport && run.record && run.result && run.verdict) {
      void saveRunRecord(
        plain({
          version: 2,
          savedAt: new Date().toISOString(),
          record: run.record,
          result: run.result,
          verdict: run.verdict,
          reasons: run.reasons,
        }),
      )
    }
  }, 500)
}

onMounted(async () => {
  const [draft, persisted] = await Promise.all([loadDraft(), loadRunRecord()])

  if (draft) {
    data.hydrate(draft)
    if (draft.settings) settings.hydrate(draft.settings)
  }

  // 恢复完成记录前先校验版本与三类指纹；不一致就要求重算，不自动变成可下载结论
  const restored = run.restore(draft ? persisted : null)
  if (draft?.legacy && !restored) {
    run.requireRerun('本机草稿来自旧版本，缺少可信运行信息；请重新运行后再导出。')
  }

  hydrated = true
  watch(
    [
      () => data.dataset,
      () => data.target,
      () => data.features,
      () => data.timeColumn,
      () => data.mergeStrategy,
      () => settings.mainMetric,
      () => settings.delta,
      () => settings.seed,
      () => run.record,
      () => run.canExport,
    ],
    scheduleSave,
  )
})

onBeforeUnmount(() => {
  window.clearTimeout(saveTimer)
})
</script>

<template>
  <AppShell />
</template>
