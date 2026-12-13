import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { Dataset, ParsedCsv } from '@/core/types'
import { parseCsv } from '@/core/io/csv'
import { decodeCsvBytes } from '@/core/io/encoding'
import { profileDataset } from '@/core/io/profile'
import { clearLabData } from '@/core/persist/lab'
import { setPreferredMergeStrategy, type MergeStrategy } from '@/core/prepare'
import { samples } from '@/data/samples'
import { hashString, useRunStore, type CleaningRules } from './run'

export const MAX_ROWS = 20000
export const MAX_COLS = 30
export const MAX_BYTES = 10 * 1024 * 1024

export const useDataStore = defineStore('data', () => {
  const dataset = ref<Dataset | null>(null)
  const target = ref<string | null>(null)
  const features = ref<string[]>([])
  const timeColumn = ref<string | null>(null)
  /** 合并策略：均值保留旧行为，求和用于同一时间点的并列计数 */
  const mergeStrategy = ref<MergeStrategy>('mean')
  /** 只读别名：界面按 merge 读取当前口径 */
  const merge = computed<MergeStrategy>(() => mergeStrategy.value)
  const error = ref<string | null>(null)

  /** 数据内容标识（同步摘要），与文件名无关，刷新后仍能对齐 */
  const identity = ref<string | null>(null)
  /** 原始数据 SHA-256；不支持 Web Crypto 或尚未算完时为 null */
  const fingerprint = ref<string | null>(null)
  let fingerprintToken = 0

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

  /** 冻结进运行记录的清洗规则 */
  const cleaningRules = computed<CleaningRules>(() => ({
    target: target.value,
    features: [...features.value],
    timeColumn: timeColumn.value,
    merge: mergeStrategy.value,
  }))

  /** 清洗指纹：目标列、特征列顺序、时间列与合并策略的摘要 */
  const cleaningFingerprint = computed(() => hashString(JSON.stringify(cleaningRules.value)))

  /** 把当前数据与清洗规则推给 run store：一旦变化就中止任务并清空结果 */
  function publish(): void {
    useRunStore().setCurrentData({
      id: identity.value ?? '',
      data: fingerprint.value,
      cleaning: cleaningFingerprint.value,
      rules: cleaningRules.value,
      name: dataset.value?.name ?? '未命名数据',
      rowCount: dataset.value?.rowCount ?? 0,
    })
  }

  async function digest(canonical: string, token: number): Promise<void> {
    const subtle = globalThis.crypto?.subtle
    if (!subtle) return
    try {
      const buffer = await subtle.digest('SHA-256', new TextEncoder().encode(canonical))
      // 指纹异步返回：编号已经变化就丢弃，避免旧摘要盖到新数据上
      if (token !== fingerprintToken) return
      fingerprint.value = Array.from(new Uint8Array(buffer), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('')
      publish()
    } catch {
      if (token === fingerprintToken) fingerprint.value = null
    }
  }

  /** 数据内容变化时重算标识与指纹（文件名不参与，内容相同即视为同一份数据） */
  function refreshIdentity(): void {
    const token = ++fingerprintToken
    const current = dataset.value
    if (!current) {
      identity.value = null
      fingerprint.value = null
      return
    }
    const canonical = JSON.stringify({ headers: current.headers, rows: current.rows })
    identity.value = hashString(canonical)
    fingerprint.value = null
    void digest(canonical, token)
  }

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
    let parsed: ParsedCsv
    try {
      parsed = parseCsv(text)
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : 'CSV 解析失败，请检查文件格式。'
      return
    }

    if (parsed.headers.length === 0) {
      error.value =
        '没有读到表头：文件可能是空文件，或第一行不是列名。请确认它是逗号、分号或制表符分隔的文本，第一行放列名；也可以先用内置示例跑通流程。'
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
    mergeStrategy.value = 'mean'
    setPreferredMergeStrategy('mean')
    resetSelection(next)
    refreshIdentity()
    publish()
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

  /** 从本机草稿恢复；列名失效时回退到默认选择，避免把旧结果套到新数据上 */
  function hydrate(snapshot: {
    dataset: Dataset | null
    target: string | null
    features: string[]
    timeColumn: string | null
    merge?: string
  }): void {
    error.value = null
    fingerprintToken++
    const next = snapshot.dataset
    if (!next) {
      dataset.value = null
      target.value = null
      features.value = []
      timeColumn.value = null
      mergeStrategy.value = 'mean'
      setPreferredMergeStrategy('mean')
      identity.value = null
      fingerprint.value = null
      publish()
      return
    }

    dataset.value = next
    // 早期草稿没有 merge 字段或来自只支持均值的版本，恢复为均值
    mergeStrategy.value = snapshot.merge === 'sum' ? 'sum' : 'mean'
    setPreferredMergeStrategy(mergeStrategy.value)
    const names = new Set(next.headers)
    const numeric = new Set(
      next.columns.filter((column) => column.kind === 'number').map((column) => column.name),
    )
    const targetName =
      snapshot.target && numeric.has(snapshot.target) ? snapshot.target : null
    if (!targetName) {
      resetSelection(next)
      refreshIdentity()
      publish()
      return
    }

    target.value = targetName
    features.value = snapshot.features.filter(
      (name) => numeric.has(name) && name !== targetName,
    )
    if (features.value.length === 0 && !snapshot.timeColumn) {
      resetSelection(next)
      refreshIdentity()
      publish()
      return
    }
    timeColumn.value =
      snapshot.timeColumn && names.has(snapshot.timeColumn) ? snapshot.timeColumn : null
    refreshIdentity()
    publish()
  }

  function clear(): void {
    // 立即删除草稿与对应的完成记录，避免用户点「换一份数据」后马上刷新又恢复旧结果
    void clearLabData()
    fingerprintToken++
    dataset.value = null
    target.value = null
    features.value = []
    timeColumn.value = null
    mergeStrategy.value = 'mean'
    setPreferredMergeStrategy('mean')
    error.value = null
    identity.value = null
    fingerprint.value = null
    publish()
  }

  function setTarget(name: string | null): void {
    target.value = name
    features.value = features.value.filter((feature) => feature !== name)
    publish()
  }

  function toggleFeature(name: string): void {
    if (name === target.value) return
    features.value = features.value.includes(name)
      ? features.value.filter((feature) => feature !== name)
      : [...features.value, name]
    publish()
  }

  function setTimeColumn(name: string | null): void {
    timeColumn.value = name
    publish()
  }

  /** 切换合并策略：清洗规则指纹随之变化，run store 会中止在跑任务并清空旧结果 */
  function setMergeStrategy(next: MergeStrategy): void {
    if (mergeStrategy.value === next) return
    mergeStrategy.value = next
    setPreferredMergeStrategy(next)
    publish()
  }

  return {
    dataset,
    target,
    features,
    timeColumn,
    mergeStrategy,
    merge,
    error,
    identity,
    fingerprint,
    cleaningFingerprint,
    numericColumns,
    dateColumns,
    isTimeSeries,
    ready,
    selectedFeatures,
    loadText,
    loadBytes,
    loadSample,
    hydrate,
    clear,
    setTarget,
    toggleFeature,
    setTimeColumn,
    setMergeStrategy,
  }
})
