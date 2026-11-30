import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { Dataset } from '@/core/types'
import { parseCsv } from '@/core/io/csv'
import { decodeCsvBytes } from '@/core/io/encoding'
import { profileDataset } from '@/core/io/profile'
import { samples } from '@/data/samples'
import { useRunStore } from './run'

export const MAX_ROWS = 20000
export const MAX_COLS = 30
export const MAX_BYTES = 10 * 1024 * 1024

export const useDataStore = defineStore('data', () => {
  const dataset = ref<Dataset | null>(null)
  const target = ref<string | null>(null)
  const features = ref<string[]>([])
  const timeColumn = ref<string | null>(null)
  const error = ref<string | null>(null)

  const numericColumns = computed(
    () => dataset.value?.columns.filter((column) => column.kind === 'number') ?? [],
  )
  const dateColumns = computed(
    () => dataset.value?.columns.filter((column) => column.kind === 'date') ?? [],
  )
  const isTimeSeries = computed(() => timeColumn.value !== null)

  const ready = computed(() => {
    if (!dataset.value || !target.value) return false
    if (timeColumn.value) return true
    return features.value.length > 0
  })

  const selectedFeatures = computed(
    () => features.value.filter((name) => name !== target.value),
  )

  function resetSelection(next: Dataset): void {
    const numeric = next.columns.filter((column) => column.kind === 'number')
    const targetColumn = numeric[numeric.length - 1] ?? null
    target.value = targetColumn?.name ?? null
    features.value = numeric
      .filter((column) => column !== targetColumn)
      .map((column) => column.name)
    timeColumn.value = next.columns.find((column) => column.kind === 'date')?.name ?? null
  }

  function apply(text: string, name: string, encoding: Dataset['encoding']): void {
    error.value = null
    const parsed = parseCsv(text)

    if (parsed.headers.length === 0) {
      error.value = '没有读到表头，请确认文件是逗号、分号或制表符分隔的文本。'
      return
    }
    if (parsed.headers.length > MAX_COLS) {
      error.value = `列数为 ${parsed.headers.length}，超过上限 ${MAX_COLS}。请先删掉无关列。`
      return
    }
    if (parsed.rows.length > MAX_ROWS) {
      error.value = `行数为 ${parsed.rows.length}，超过上限 ${MAX_ROWS}。工具不做静默抽样，请先自行截取。`
      return
    }

    const next = profileDataset(parsed, { name, encoding })
    dataset.value = next
    resetSelection(next)
    useRunStore().invalidate()
  }

  function loadText(text: string, name = '粘贴的数据'): void {
    apply(text, name, 'utf-8')
  }

  function loadBytes(bytes: Uint8Array, name: string): void {
    if (bytes.byteLength > MAX_BYTES) {
      error.value = `文件大小 ${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB，超过上限 10 MB。`
      return
    }
    const decoded = decodeCsvBytes(bytes)
    apply(decoded.text, name, decoded.encoding)
  }

  function loadSample(id: string): void {
    const sample = samples.find((item) => item.id === id)
    if (!sample) return
    apply(sample.csv, sample.name, 'utf-8')
  }

  function clear(): void {
    dataset.value = null
    target.value = null
    features.value = []
    timeColumn.value = null
    error.value = null
    useRunStore().invalidate()
  }

  function setTarget(name: string | null): void {
    target.value = name
    features.value = features.value.filter((feature) => feature !== name)
    useRunStore().invalidate()
  }

  function toggleFeature(name: string): void {
    if (name === target.value) return
    features.value = features.value.includes(name)
      ? features.value.filter((feature) => feature !== name)
      : [...features.value, name]
    useRunStore().invalidate()
  }

  function setTimeColumn(name: string | null): void {
    timeColumn.value = name
    useRunStore().invalidate()
  }

  return {
    dataset,
    target,
    features,
    timeColumn,
    error,
    numericColumns,
    dateColumns,
    isTimeSeries,
    ready,
    selectedFeatures,
    loadText,
    loadBytes,
    loadSample,
    clear,
    setTarget,
    toggleFeature,
    setTimeColumn,
  }
})
