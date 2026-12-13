// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadPathProgress, markPathStop, savePathProgress } from '@/data/algorithms'
import {
  clearLabData,
  loadDraft,
  loadRunRecord,
  saveDraft,
  type PersistedDraft,
} from '@/core/persist/lab'

const PATH_PROGRESS_KEY = 'whitebox:path-progress'

/** 模拟隐私模式/策略禁用：每个方法都抛错，只用来验证调用方是否会崩溃 */
const brokenStorage: Storage = {
  get length(): number {
    throw new Error('本地存储被禁用')
  },
  clear() {
    throw new Error('本地存储被禁用')
  },
  getItem() {
    throw new Error('本地存储被禁用')
  },
  key() {
    throw new Error('本地存储被禁用')
  },
  removeItem() {
    throw new Error('本地存储被禁用')
  },
  setItem() {
    throw new Error('本地存储被禁用')
  },
}

let restoreLocalStorage: (() => void) | null = null

/** 用 Object.defineProperty 顶掉 window.localStorage；返回的恢复函数把原描述符放回去 */
function replaceLocalStorage(getter: () => Storage): void {
  const original = Object.getOwnPropertyDescriptor(window, 'localStorage')
  Object.defineProperty(window, 'localStorage', { configurable: true, get: getter })
  restoreLocalStorage = () => {
    if (original) Object.defineProperty(window, 'localStorage', original)
    else delete (window as unknown as Record<string, unknown>).localStorage
    restoreLocalStorage = null
  }
}

afterEach(() => {
  restoreLocalStorage?.()
  vi.unstubAllGlobals()
})

describe('T10 本地存储被禁用时路线进度仍可用', () => {
  it('getItem/setItem 抛异常：读取返回空进度，保存与打点都不抛错', () => {
    replaceLocalStorage(() => brokenStorage)
    expect(() => window.localStorage.getItem(PATH_PROGRESS_KEY)).toThrow()

    expect(loadPathProgress()).toEqual({})
    expect(() =>
      savePathProgress({ ols: { seen: true, action: true, explained: false } }),
    ).not.toThrow()
    expect(markPathStop('pca', { seen: true })).toEqual({
      pca: { seen: true, action: false, explained: false },
    })
    // 禁用期间既不会留下可读进度，也不会把异常抛给页面
    expect(loadPathProgress()).toEqual({})
  })

  it('访问 window.localStorage 本身抛异常（隐私模式）时同样降级', () => {
    replaceLocalStorage(() => {
      throw new Error('拒绝访问 localStorage')
    })
    expect(() => window.localStorage).toThrow()

    expect(loadPathProgress()).toEqual({})
    expect(() =>
      savePathProgress({ ols: { seen: true, action: false, explained: true } }),
    ).not.toThrow()
    expect(() => markPathStop('kmeans', { action: true })).not.toThrow()
  })

  it('恢复 localStorage 后读写正常，且只写一个固定键', () => {
    replaceLocalStorage(() => brokenStorage)
    expect(loadPathProgress()).toEqual({})
    expect(() =>
      savePathProgress({ ols: { seen: true, action: false, explained: true } }),
    ).not.toThrow()
    expect(loadPathProgress()).toEqual({})

    restoreLocalStorage?.()
    expect(typeof window.localStorage.getItem).toBe('function')
    window.localStorage.clear()
    expect(loadPathProgress()).toEqual({})

    savePathProgress({ ols: { seen: true, action: false, explained: true } })
    expect(window.localStorage.getItem(PATH_PROGRESS_KEY)).toBe(
      JSON.stringify({ ols: { seen: true, action: false, explained: true } }),
    )
    expect(loadPathProgress()).toEqual({ ols: { seen: true, action: false, explained: true } })

    const merged = markPathStop('kmeans', { action: true })
    expect(merged.kmeans).toEqual({ seen: false, action: true, explained: false })
    expect(loadPathProgress()).toEqual({
      ols: { seen: true, action: false, explained: true },
      kmeans: { seen: false, action: true, explained: false },
    })

    window.localStorage.clear()
    expect(loadPathProgress()).toEqual({})
  })
})

describe('T10 IndexedDB 不可用时实验记录降级', () => {
  const draft: PersistedDraft = {
    version: 2,
    savedAt: '2026-12-13T00:00:00.000Z',
    dataset: null,
    target: null,
    features: [],
    timeColumn: null,
  }

  it('indexedDB 缺失：保存与清除正常完成，读取返回 null 而不是伪造记录', async () => {
    vi.stubGlobal('indexedDB', undefined)
    expect(typeof indexedDB).toBe('undefined')

    await expect(saveDraft(draft)).resolves.toBeUndefined()
    await expect(loadDraft()).resolves.toBeNull()
    await expect(loadRunRecord()).resolves.toBeNull()
    await expect(clearLabData()).resolves.toBeUndefined()
  })

  it('indexedDB 打开即抛错：写入与清除不抛错，读取返回 null', async () => {
    vi.stubGlobal('indexedDB', {
      open() {
        throw new Error('数据库被禁用')
      },
    })

    await expect(saveDraft(draft)).resolves.toBeUndefined()
    await expect(loadDraft()).resolves.toBeNull()
    await expect(loadRunRecord()).resolves.toBeNull()
    await expect(clearLabData()).resolves.toBeUndefined()
  })
})
