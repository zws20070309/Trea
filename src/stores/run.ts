import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import AnalysisWorker from '@/workers/analysis.worker?worker&inline'
import type { RunResult, MainMetric } from '@/core/validation/run'
import {
  combinationReference,
  decide,
  type CombinationReference,
  type Verdict,
} from '@/core/verdict/decide'
import { buildReasons, type Reason } from '@/core/verdict/reasons'
import type { SensitivityCell } from '@/core/verdict/sensitivity'
import { ALPHA, DELTA } from '@/core/verdict/thresholds'
import type { MergeStrategy } from '@/core/prepare'
import { useSettingsStore } from './settings'

/** 写进运行记录与导出包的软件版本；换版本后旧记录要求重算 */
export const SOFTWARE_VERSION = '白箱 v0.1.0'

export interface RunInput {
  mode: 'regression' | 'forecast'
  x: number[][]
  y: number[]
  familyIds: string[]
  repetitions: number
  folds: number
  innerFolds: number
  seed: number
  mainMetric: MainMetric
}

/** 点「运行」时冻结的清洗规则 */
export interface CleaningRules {
  target: string | null
  features: string[]
  timeColumn: string | null
  /** 同一时间点的合并策略：均值保留旧行为，求和用于并列计数 */
  merge: MergeStrategy
}

/** 冻结的完整运行配置 */
export interface RunConfigSnapshot {
  mode: 'regression' | 'forecast'
  mainMetric: MainMetric
  alpha: number
  delta: number
  seed: number
  repetitions: number
  folds: number
  innerFolds: number
  familyIds: string[]
  /** 数据标识（内容摘要），与文件名无关 */
  datasetId: string
  cleaning: CleaningRules
  software: string
}

/** 三类指纹：原始数据 / 清洗后规则 / 实验设置 */
export interface RunFingerprints {
  data: string | null
  cleaning: string
  settings: string
}

export interface RunSource {
  datasetName: string
  rowCount: number
  n: number
  mode: 'regression' | 'forecast'
}

/** 不可变运行记录：只有运行完成后才会带 finishedAt */
export interface RunRecord {
  runId: string
  config: RunConfigSnapshot
  fingerprints: RunFingerprints
  startedAt: string
  finishedAt: string
  source: RunSource
}

/** data store 公布的当前数据描述；用于把「当前设置」与运行记录逐项对照 */
export interface CurrentData {
  /** 数据内容标识（同步摘要，刷新后稳定） */
  id: string
  /** 原始数据 SHA-256；浏览器不支持或尚未算完时为 null */
  data: string | null
  /** 清洗规则指纹 */
  cleaning: string
  rules: CleaningRules
  name: string
  rowCount: number
}

export interface PersistedRun {
  record: RunRecord
  result: RunResult
  verdict: Verdict
  reasons: Reason[]
}

type WorkerResponse =
  | { type: 'progress'; runId: string; done: number; total: number }
  | { type: 'done'; runId: string; result: RunResult }
  | { type: 'sensitivity'; runId: string; cells: SensitivityCell[] }
  | { type: 'error'; runId: string; task: 'run' | 'sensitivity'; message: string }

interface SettingsSignatureInput {
  mainMetric: MainMetric
  seed: number
  delta: number
  alpha: number
  candidates: string[]
  software: string
}

/** 稳定、跨会话一致的字符串摘要（FNV-1a）；用于数据标识与设置指纹 */
export function hashString(text: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return `${(hash >>> 0).toString(16).padStart(8, '0')}${text.length.toString(16)}`
}

/** 实验设置指纹：主指标、种子、阈值、模型池与软件版本 */
export function settingsSignature(input: SettingsSignatureInput): string {
  return hashString(
    JSON.stringify({
      mainMetric: input.mainMetric,
      seed: input.seed,
      delta: input.delta,
      alpha: input.alpha,
      candidates: input.candidates,
      software: input.software,
    }),
  )
}

function createRunId(): string {
  const random =
    globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10)
  return `run-${random}`
}

export const useRunStore = defineStore('run', () => {
  const settings = useSettingsStore()

  const status = ref<'idle' | 'running' | 'done' | 'error'>('idle')
  const progress = ref({ done: 0, total: 0 })
  const result = ref<RunResult | null>(null)
  const verdict = ref<Verdict | null>(null)
  const reasons = ref<Reason[]>([])
  const combination = ref<CombinationReference | null>(null)
  const sensitivity = ref<SensitivityCell[] | null>(null)
  const sensitivityStatus = ref<'idle' | 'running' | 'done'>('idle')
  const sensitivityError = ref<string | null>(null)
  const error = ref<string | null>(null)
  /** 恢复旧草稿或指纹不符时的说明：要求重算，不自动降级为可下载结论 */
  const notice = ref<string | null>(null)

  /** 已完成的运行记录（只在运行成功结束后才有 finishedAt） */
  const record = ref<RunRecord | null>(null)
  /** data store 公布的当前数据描述 */
  const currentData = ref<CurrentData | null>(null)
  /** 当前选中的候选模型；为空表示本次会话还没选过 */
  const candidates = ref<string[]>([])
  /** 正在执行的任务编号，供界面显示 */
  const activeRunId = ref<string | null>(null)

  let worker: Worker | null = null
  let activeTask: { id: string; kind: 'run' | 'sensitivity' } | null = null
  let settle: (() => void) | null = null
  let pendingRun: { record: RunRecord; input: RunInput } | null = null

  const settingsFingerprint = computed(() =>
    settingsSignature({
      mainMetric: settings.mainMetric,
      seed: settings.seed,
      delta: settings.delta,
      alpha: ALPHA,
      candidates:
        candidates.value.length > 0
          ? candidates.value
          : (record.value?.config.familyIds ?? []),
      software: SOFTWARE_VERSION,
    }),
  )

  /** 运行记录与当前数据、清洗规则、设置是否仍然一致 */
  const matchesCurrent = computed(() => {
    const frozen = record.value
    const current = currentData.value
    if (!frozen || !current) return false
    if (frozen.config.datasetId !== current.id) return false
    // 只有双方都有 SHA-256 时才比对内容，否则退回数据标识比对
    if (frozen.fingerprints.data && current.data && frozen.fingerprints.data !== current.data) {
      return false
    }
    if (frozen.fingerprints.cleaning !== current.cleaning) return false
    return frozen.fingerprints.settings === settingsFingerprint.value
  })

  /** 已完成但与当前设置不一致：只读展示，不允许再推断或导出 */
  const stale = computed(() => record.value !== null && !matchesCurrent.value)

  /** 结论页、灵敏度入口与导出共用的唯一判断 */
  const canInfer = computed(
    () =>
      status.value === 'done' &&
      record.value !== null &&
      matchesCurrent.value &&
      result.value !== null &&
      verdict.value !== null,
  )

  /** 导出额外要求记录已带完成时间，确保整包取自同一次运行 */
  const canExport = computed(
    () => canInfer.value && record.value !== null && record.value.finishedAt !== '',
  )

  /** Pinia 的 ref 会把数组包成 Proxy，无法结构化克隆；发送前转成纯数据 */
  function plain<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T
  }

  function finishTask(): void {
    activeTask = null
    activeRunId.value = null
    const resolve = settle
    settle = null
    resolve?.()
  }

  /** 中止当前任务：终止 Worker，之后晚到的响应不会再被接收 */
  function abortTask(): void {
    if (worker) {
      worker.terminate()
      worker = null
    }
    if (status.value === 'running') status.value = 'idle'
    if (sensitivityStatus.value === 'running') sensitivityStatus.value = 'idle'
    pendingRun = null
    finishTask()
  }

  function resetResults(): void {
    status.value = 'idle'
    result.value = null
    verdict.value = null
    reasons.value = []
    combination.value = null
    sensitivity.value = null
    sensitivityStatus.value = 'idle'
    sensitivityError.value = null
    error.value = null
    progress.value = { done: 0, total: 0 }
    record.value = null
  }

  function reset(): void {
    abortTask()
    resetResults()
    notice.value = null
  }

  /** 参数、候选或协议改变：取消在跑的任务；已完成的结果自动降级为「上次运行 · 只读」 */
  function invalidate(): void {
    if (activeTask) abortTask()
  }

  function requireRerun(message: string): void {
    abortTask()
    resetResults()
    notice.value = message
  }

  function setCandidates(ids: string[]): void {
    const next = [...ids]
    const same =
      next.length === candidates.value.length &&
      next.every((id, index) => id === candidates.value[index])
    if (same) return
    candidates.value = next
    // 计算中换候选：取消旧任务，避免晚到的结果落到新设置上
    if (activeTask) abortTask()
  }

  /** data store 每次改动都调用：数据或清洗规则变了就中止任务并清空结果 */
  function setCurrentData(next: CurrentData): void {
    const previous = currentData.value
    currentData.value = next
    const changed =
      !previous || previous.id !== next.id || previous.cleaning !== next.cleaning
    if (!changed) return
    abortTask()
    resetResults()
  }

  function handleMessage(event: MessageEvent): void {
    const data = event.data as WorkerResponse
    const task = activeTask
    // 只接收当前编号的响应：取消、切换任务或换数据后，旧响应一律丢弃
    if (!task || !data || data.runId !== task.id) return

    if (data.type === 'progress') {
      if (task.kind === 'run') progress.value = { done: data.done, total: data.total }
      return
    }

    if (data.type === 'done') {
      if (task.kind === 'run') finishRun(data.result)
      return
    }

    if (data.type === 'sensitivity') {
      if (task.kind !== 'sensitivity') return
      sensitivity.value = data.cells
      sensitivityStatus.value = 'done'
      sensitivityError.value = null
      finishTask()
      return
    }

    if (data.task === 'run' && task.kind === 'run') {
      error.value = data.message
      status.value = 'error'
      record.value = null
      pendingRun = null
      finishTask()
      return
    }

    if (data.task === 'sensitivity' && task.kind === 'sensitivity') {
      sensitivityError.value = data.message
      sensitivityStatus.value = 'idle'
      finishTask()
    }
  }

  function getWorker(): Worker {
    if (worker) return worker
    const next = new AnalysisWorker()
    next.onmessage = handleMessage
    next.onerror = (event: ErrorEvent) => {
      const task = activeTask
      if (!task) return
      if (task.kind === 'run') {
        error.value = event.message || '计算线程出错'
        status.value = 'error'
        record.value = null
        pendingRun = null
      } else {
        sensitivityError.value = event.message || '灵敏度计算线程出错'
        sensitivityStatus.value = 'idle'
      }
      finishTask()
    }
    worker = next
    return next
  }

  function finishRun(runResult: RunResult): void {
    const pending = pendingRun
    pendingRun = null
    if (!pending) {
      finishTask()
      return
    }
    const frozen = pending.record
    try {
      const decision = decide(runResult, frozen.config.alpha, frozen.config.delta)
      result.value = runResult
      verdict.value = decision
      reasons.value = buildReasons({
        result: runResult,
        verdict: decision,
        x: pending.input.x,
        y: pending.input.y,
      })
      combination.value = combinationReference(runResult)
      record.value = {
        ...frozen,
        finishedAt: new Date().toISOString(),
        source: { ...frozen.source, n: runResult.n },
      }
      status.value = 'done'
      error.value = null
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : String(cause)
      status.value = 'error'
      record.value = null
    } finally {
      finishTask()
    }
  }

  async function start(input: RunInput, alpha = ALPHA, delta = DELTA): Promise<void> {
    abortTask()
    resetResults()
    notice.value = null
    status.value = 'running'
    progress.value = { done: 0, total: 0 }
    candidates.value = [...input.familyIds]

    const current = currentData.value
    const runId = createRunId()
    const frozen: RunRecord = {
      runId,
      config: {
        mode: input.mode,
        mainMetric: input.mainMetric,
        alpha,
        delta,
        seed: input.seed,
        repetitions: input.repetitions,
        folds: input.folds,
        innerFolds: input.innerFolds,
        familyIds: [...input.familyIds],
        datasetId: current?.id ?? '',
        cleaning: current?.rules ?? {
          target: null,
          features: [],
          timeColumn: null,
          merge: 'mean',
        },
        software: SOFTWARE_VERSION,
      },
      fingerprints: {
        data: current?.data ?? null,
        cleaning: current?.cleaning ?? '',
        settings: settingsSignature({
          mainMetric: input.mainMetric,
          seed: input.seed,
          delta,
          alpha,
          candidates: [...input.familyIds],
          software: SOFTWARE_VERSION,
        }),
      },
      startedAt: new Date().toISOString(),
      finishedAt: '',
      source: {
        datasetName: current?.name ?? '未命名数据',
        rowCount: current?.rowCount ?? 0,
        n: input.y.length,
        mode: input.mode,
      },
    }
    pendingRun = { record: frozen, input }
    activeTask = { id: runId, kind: 'run' }
    activeRunId.value = runId

    return new Promise<void>((resolve) => {
      settle = resolve
      try {
        getWorker().postMessage({ type: 'run', runId, config: plain(input) })
      } catch (cause) {
        error.value = cause instanceof Error ? cause.message : String(cause)
        status.value = 'error'
        pendingRun = null
        finishTask()
      }
    })
  }

  async function analyseSensitivity(
    input: RunInput,
    delta = DELTA,
    alpha = ALPHA,
  ): Promise<void> {
    const frozen = record.value
    if (!canInfer.value || !frozen) {
      sensitivityError.value =
        '当前设置尚未运行或已经失效：灵敏度分析只能基于同一次已完成的运行。'
      return
    }
    if (sensitivityStatus.value === 'running') return

    sensitivityStatus.value = 'running'
    sensitivityError.value = null
    activeTask = { id: frozen.runId, kind: 'sensitivity' }
    activeRunId.value = frozen.runId

    return new Promise<void>((resolve) => {
      settle = resolve
      try {
        getWorker().postMessage({
          type: 'sensitivity',
          runId: frozen.runId,
          config: plain({
            mode: input.mode,
            x: input.x,
            y: input.y,
            familyIds: frozen.config.familyIds,
            seed: frozen.config.seed,
            alpha: alpha ?? frozen.config.alpha,
            delta: delta ?? frozen.config.delta,
          }),
        })
      } catch (cause) {
        sensitivityError.value = cause instanceof Error ? cause.message : String(cause)
        sensitivityStatus.value = 'idle'
        finishTask()
      }
    })
  }

  /**
   * 从本机完成记录恢复；版本或指纹不可信时拒绝恢复并要求重算，
   * 绝不把旧结果自动变成可下载结论。
   */
  function restore(payload: PersistedRun | null): boolean {
    abortTask()
    resetResults()
    notice.value = null
    if (!payload) return false

    record.value = payload.record
    candidates.value = [...payload.record.config.familyIds]
    if (!matchesCurrent.value) {
      resetResults()
      notice.value =
        '本机记录与当前数据或设置不一致（或来自旧版本），已按「需要重算」处理；请重新运行后再导出。'
      return false
    }

    result.value = payload.result
    verdict.value = payload.verdict
    reasons.value = payload.reasons
    combination.value = combinationReference(payload.result)
    sensitivity.value = null
    status.value = 'done'
    return true
  }

  return {
    status,
    progress,
    result,
    verdict,
    reasons,
    combination,
    sensitivity,
    sensitivityStatus,
    sensitivityError,
    error,
    notice,
    record,
    currentData,
    candidates,
    activeRunId,
    stale,
    canInfer,
    canExport,
    matchesCurrent,
    invalidate,
    requireRerun,
    setCandidates,
    setCurrentData,
    reset,
    restore,
    start,
    analyseSensitivity,
  }
})
