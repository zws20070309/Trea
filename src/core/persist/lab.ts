import type { Dataset } from '@/core/types'
import type { RunResult } from '@/core/validation/run'
import type { Verdict } from '@/core/verdict/decide'
import type { Reason } from '@/core/verdict/reasons'
import type { MergeStrategy } from '@/core/prepare'
import type { RunRecord } from '@/stores/run'

const DB_NAME = 'whitebox-lab'
const STORE_NAME = 'state'
/** 草稿：只放当前数据与选列，不含任何结论 */
const DRAFT_KEY = 'current'
/** 完成记录：带运行编号、冻结配置与三类指纹，单独存放 */
const RUN_KEY = 'lastRun'
const DRAFT_VERSION = 2
const RUN_VERSION = 2

export interface PersistedDraft {
  version: number
  savedAt: string
  dataset: Dataset | null
  target: string | null
  features: string[]
  timeColumn: string | null
  /** 同一时间点的合并策略：均值或求和 */
  merge?: MergeStrategy
  settings?: PersistedSettings | null
}

export interface PersistedSettings {
  mainMetric: 'rmse' | 'mae'
  delta: number
  seed: number
}

/** 完成记录：结论只能从这份记录恢复，不能从草稿里推断 */
export interface PersistedRun {
  version: number
  savedAt: string
  record: RunRecord
  result: RunResult
  verdict: Verdict
  reasons: Reason[]
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB 不可用'))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('无法打开本地草稿库'))
  })
}

function isValidDatasetShape(dataset: Dataset | null): boolean {
  if (!dataset) return true
  if (!Array.isArray(dataset.headers) || !Array.isArray(dataset.rows)) return false
  if (!Array.isArray(dataset.columns)) return false
  if (dataset.rows.some((row) => !Array.isArray(row))) return false
  return true
}

function isValidDraft(value: unknown): value is PersistedDraft {
  if (!value || typeof value !== 'object') return false
  const draft = value as PersistedDraft
  if (!Array.isArray(draft.features)) return false
  if (!isValidDatasetShape(draft.dataset)) return false
  return true
}

/** 只有带完整冻结配置与指纹的记录才算「可信运行信息」 */
function isTrustedRun(value: unknown): value is PersistedRun {
  if (!value || typeof value !== 'object') return false
  const payload = value as PersistedRun
  if (payload.version !== RUN_VERSION) return false

  const record = payload.record
  if (!record || typeof record !== 'object') return false
  if (typeof record.runId !== 'string' || record.runId === '') return false
  if (typeof record.startedAt !== 'string' || record.startedAt === '') return false
  if (typeof record.finishedAt !== 'string' || record.finishedAt === '') return false

  const config = record.config
  if (!config || typeof config !== 'object') return false
  if (config.mode !== 'regression' && config.mode !== 'forecast') return false
  if (config.mainMetric !== 'rmse' && config.mainMetric !== 'mae') return false
  if (!Number.isFinite(config.alpha) || !Number.isFinite(config.delta)) return false
  if (!Number.isFinite(config.seed)) return false
  if (!Number.isFinite(config.repetitions) || !Number.isFinite(config.folds)) return false
  if (!Array.isArray(config.familyIds) || config.familyIds.length === 0) return false
  if (typeof config.datasetId !== 'string' || config.datasetId === '') return false
  if (typeof config.software !== 'string' || config.software === '') return false
  if (!config.cleaning || typeof config.cleaning !== 'object') return false

  const fingerprints = record.fingerprints
  if (!fingerprints || typeof fingerprints !== 'object') return false
  if (typeof fingerprints.cleaning !== 'string' || fingerprints.cleaning === '') return false
  if (typeof fingerprints.settings !== 'string' || fingerprints.settings === '') return false
  if (fingerprints.data !== null && typeof fingerprints.data !== 'string') return false

  const source = record.source
  if (!source || typeof source !== 'object') return false
  if (typeof source.datasetName !== 'string') return false
  if (!Number.isFinite(source.n)) return false

  if (!payload.result || typeof payload.result !== 'object') return false
  if (!Array.isArray(payload.result.models) || payload.result.models.length === 0) return false
  if (!payload.verdict || typeof payload.verdict !== 'object') return false
  if (!Array.isArray(payload.reasons)) return false
  return true
}

function read<T>(key: string, accept: (value: unknown) => value is T): Promise<T | null> {
  return (async () => {
    let database: IDBDatabase | null = null
    try {
      database = await openDatabase()
      const db = database
      const value = await new Promise<unknown>((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readonly')
        const request = transaction.objectStore(STORE_NAME).get(key)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error ?? new Error('记录读取失败'))
      })
      return accept(value) ? value : null
    } catch {
      return null
    } finally {
      database?.close()
    }
  })()
}

function write(key: string, value: unknown): Promise<void> {
  return (async () => {
    let database: IDBDatabase | null = null
    try {
      database = await openDatabase()
      const db = database
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readwrite')
        transaction.objectStore(STORE_NAME).put(value, key)
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error ?? new Error('记录写入失败'))
        transaction.onabort = () => reject(transaction.error ?? new Error('记录写入被中止'))
      })
    } catch {
      // 隐私模式、配额不足或数据库被禁用时放弃持久化
    } finally {
      database?.close()
    }
  })()
}

function remove(keys: string[]): Promise<void> {
  return (async () => {
    let database: IDBDatabase | null = null
    try {
      database = await openDatabase()
      const db = database
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readwrite')
        for (const key of keys) transaction.objectStore(STORE_NAME).delete(key)
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error ?? new Error('记录清除失败'))
      })
    } catch {
      // 忽略
    } finally {
      database?.close()
    }
  })()
}

/** 保存草稿：只含数据与选列，不含结论 */
export async function saveDraft(draft: PersistedDraft): Promise<void> {
  await write(DRAFT_KEY, draft)
}

/**
 * 读取草稿。v1 草稿仍能恢复数据，但返回 legacy=true：
 * 旧版本把结果写在草稿里，缺少可信运行信息，必须要求重算。
 */
export async function loadDraft(): Promise<(PersistedDraft & { legacy: boolean }) | null> {
  const draft = await read(DRAFT_KEY, isValidDraft)
  if (!draft) return null
  return {
    version: DRAFT_VERSION,
    savedAt: draft.savedAt,
    dataset: draft.dataset,
    target: draft.target,
    features: draft.features,
    timeColumn: draft.timeColumn,
    merge: draft.merge,
    settings: draft.settings ?? null,
    legacy: draft.version !== DRAFT_VERSION,
  }
}

/** 保存完成记录：与草稿分开存放，清除本机数据时一起删除 */
export async function saveRunRecord(payload: PersistedRun): Promise<void> {
  await write(RUN_KEY, payload)
}

/** 读取完成记录；版本或结构不可信时返回 null，由调用方要求重算 */
export async function loadRunRecord(): Promise<PersistedRun | null> {
  return read(RUN_KEY, isTrustedRun)
}

/** 清除本机数据：草稿与对应的完成记录一起删除 */
export async function clearLabData(): Promise<void> {
  await remove([DRAFT_KEY, RUN_KEY])
}
