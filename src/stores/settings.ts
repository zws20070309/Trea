import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { DELTA } from '@/core/verdict/thresholds'
import type { MainMetric } from '@/core/validation/run'

export const useSettingsStore = defineStore('settings', () => {
  const mainMetric = ref<MainMetric>('rmse')
  const delta = ref(DELTA)
  const seed = ref(Math.floor(Math.random() * 2 ** 31))

  const deltaPercent = computed({
    get: () => Math.round(delta.value * 100),
    set: (value: number) => {
      delta.value = Math.min(0.2, Math.max(0.01, value / 100))
    },
  })

  function setSeed(value: number): void {
    if (!Number.isFinite(value)) return
    seed.value = Math.min(2 ** 31 - 1, Math.max(0, Math.floor(value)))
  }

  function resetSeed(): void {
    seed.value = Math.floor(Math.random() * 2 ** 31)
  }

  /** 从本机草稿恢复目标参数；与持久化的运行快照一起使用，避免刷新后被误判为过期 */
  function hydrate(snapshot: { mainMetric: MainMetric; delta: number; seed: number }): void {
    if (snapshot.mainMetric === 'rmse' || snapshot.mainMetric === 'mae') {
      mainMetric.value = snapshot.mainMetric
    }
    if (Number.isFinite(snapshot.delta)) {
      delta.value = Math.min(0.2, Math.max(0.01, snapshot.delta))
    }
    setSeed(snapshot.seed)
  }

  return { mainMetric, delta, deltaPercent, seed, setSeed, resetSeed, hydrate }
})
