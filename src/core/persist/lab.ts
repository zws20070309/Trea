import type { Dataset } from '@/core/types'
import type { RunResult } from '@/core/validation/run'
import type { Verdict } from '@/core/verdict/decide'
import type { Reason } from '@/core/verdict/reasons'

const DB_NAME = 'whitebox-lab'
const STORE_NAME = 'state'
const KEY = 'current'
const VERSION = 1

export interface PersistedRun {
  result: RunResult
  verdict: Verdict
  reasons: Reason[]
  snapshot: unknown
}

export interface PersistedSettings {
  mainMetric: 'rmse' | 'mae'
  delta: number
  seed: number
}

export interface LabSnapshot {
  version: number
  savedAt: string
  dataset: Dataset | null
  target: string | null
  features: string[]
  timeColumn: string | null
  settings?: PersistedSettings | null
  run: PersistedRun | null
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

function isValidSnapshot(value: unknown): value is LabSnapshot {
  if (!value || typeof value !== 'object') return false
  const snapshot = value as LabSnapshot
  if (snapshot.version !== VERSION) return false
  if (!Array.isArray(snapshot.features)) return false
  if (snapshot.dataset) {
    const dataset = snapshot.dataset
    if (!Array.isArray(dataset.headers) || !Array.isArray(dataset.rows) || !Array.isArray(dataset.columns)) {
      return false
    }
    if (dataset.rows.some((row) => !Array.isArray(row))) return false
  }
  return true
}

/** 保存草稿；IndexedDB 不可用或配额不足时静默降级，不影响主流程 */
export async function saveLabSnapshot(snapshot: LabSnapshot): Promise<void> {
  let database: IDBDatabase | null = null
  try {
    database = await openDatabase()
    await new Promise<void>((resolve, reject) => {
      const transaction = database!.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).put(snapshot, KEY)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error('草稿写入失败'))
      transaction.onabort = () => reject(transaction.error ?? new Error('草稿写入被中止'))
    })
  } catch {
    // 隐私模式、配额不足或数据库被禁用时放弃持久化
  } finally {
    database?.close()
  }
}

export async function loadLabSnapshot(): Promise<LabSnapshot | null> {
  let database: IDBDatabase | null = null
  try {
    database = await openDatabase()
    return await new Promise<LabSnapshot | null>((resolve, reject) => {
      const transaction = database!.transaction(STORE_NAME, 'readonly')
      const request = transaction.objectStore(STORE_NAME).get(KEY)
      request.onsuccess = () => {
        resolve(isValidSnapshot(request.result) ? request.result : null)
      }
      request.onerror = () => reject(request.error ?? new Error('草稿读取失败'))
    })
  } catch {
    return null
  } finally {
    database?.close()
  }
}

export async function clearLabSnapshot(): Promise<void> {
  let database: IDBDatabase | null = null
  try {
    database = await openDatabase()
    await new Promise<void>((resolve, reject) => {
      const transaction = database!.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).delete(KEY)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error('草稿清除失败'))
    })
  } catch {
    // 忽略
  } finally {
    database?.close()
  }
}
