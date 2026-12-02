<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue'
import AppShell from './components/layout/AppShell.vue'
import { loadLabSnapshot, saveLabSnapshot } from './core/persist/lab'
import { useDataStore } from './stores/data'
import { useRunStore, type RunSnapshot } from './stores/run'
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
    const result = run.result
    const verdict = run.verdict
    const hasRun = !run.stale && result !== null && verdict !== null
    void saveLabSnapshot(
      plain({
        version: 1,
        savedAt: new Date().toISOString(),
        dataset: data.dataset,
        target: data.target,
        features: data.features,
        timeColumn: data.timeColumn,
        settings: {
          mainMetric: settings.mainMetric,
          delta: settings.delta,
          seed: settings.seed,
        },
        run: hasRun
          ? {
              result,
              verdict,
              reasons: run.reasons,
              snapshot: run.snapshot,
            }
          : null,
      }),
    )
  }, 500)
}

onMounted(async () => {
  const snapshot = await loadLabSnapshot()
  if (snapshot) {
    data.hydrate(snapshot)
    if (snapshot.settings) settings.hydrate(snapshot.settings)
    run.hydrate(
      snapshot.run
        ? {
            result: snapshot.run.result,
            verdict: snapshot.run.verdict,
            reasons: snapshot.run.reasons,
            snapshot: (snapshot.run.snapshot as RunSnapshot | null) ?? null,
          }
        : null,
    )
  }

  hydrated = true
  watch(
    [
      () => data.dataset,
      () => data.target,
      () => data.features,
      () => data.timeColumn,
      () => settings.mainMetric,
      () => settings.delta,
      () => settings.seed,
      () => run.result,
      () => run.stale,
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
