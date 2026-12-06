import { ref } from 'vue'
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

export interface RunSnapshot {
  mode: 'regression' | 'forecast'
  mainMetric: MainMetric
  delta: number
  alpha: number
  seed: number
  n: number
}

export const useRunStore = defineStore('run', () => {
  const status = ref<'idle' | 'running' | 'done' | 'error'>('idle')
  const progress = ref({ done: 0, total: 0 })
  const result = ref<RunResult | null>(null)
  const verdict = ref<Verdict | null>(null)
  const reasons = ref<Reason[]>([])
  const combination = ref<CombinationReference | null>(null)
  const sensitivity = ref<SensitivityCell[] | null>(null)
  const sensitivityStatus = ref<'idle' | 'running' | 'done'>('idle')
  const sensitivityError = ref<string | null>(null)
  const snapshot = ref<RunSnapshot | null>(null)
  const error = ref<string | null>(null)
  const stale = ref(false)

  let worker: Worker | null = null

  /** Pinia 的 ref 会把数组包成 Proxy，无法结构化克隆；发送前转成纯数据 */
  function plain<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T
  }

  function getWorker(): Worker {
    if (!worker) worker = new AnalysisWorker()
    return worker
  }

  function invalidate(): void {
    if (status.value === 'done') stale.value = true
  }

  function reset(): void {
    status.value = 'idle'
    result.value = null
    verdict.value = null
    reasons.value = []
    combination.value = null
    sensitivity.value = null
    sensitivityStatus.value = 'idle'
    sensitivityError.value = null
    snapshot.value = null
    error.value = null
    stale.value = false
    progress.value = { done: 0, total: 0 }
  }

  /** 从本机草稿恢复已完成的运行结果 */
  function hydrate(payload: {
    result: RunResult
    verdict: Verdict
    reasons: Reason[]
    snapshot: RunSnapshot | null
  } | null): void {
    reset()
    if (!payload) return
    result.value = payload.result
    verdict.value = payload.verdict
    reasons.value = payload.reasons
    snapshot.value = payload.snapshot
    status.value = 'done'
  }

  async function start(input: RunInput, alpha = ALPHA, delta = DELTA): Promise<void> {
    reset()
    status.value = 'running'

    return new Promise<void>((resolve) => {
      const current = getWorker()

      current.onmessage = (event: MessageEvent) => {
        const data = event.data
        if (data.type === 'progress') {
          progress.value = { done: data.done, total: data.total }
          return
        }
        if (data.type === 'done') {
          try {
            const runResult: RunResult = data.result
            result.value = runResult
            const decision = decide(runResult, alpha, delta)
            verdict.value = decision
            reasons.value = buildReasons({
              result: runResult,
              verdict: decision,
              x: input.x,
              y: input.y,
            })
            combination.value = combinationReference(runResult)
            snapshot.value = {
              mode: input.mode,
              mainMetric: input.mainMetric,
              delta,
              alpha,
              seed: input.seed,
              n: runResult.n,
            }
            status.value = 'done'
          } catch (cause) {
            error.value = cause instanceof Error ? cause.message : String(cause)
            status.value = 'error'
          } finally {
            resolve()
          }
          return
        }
        if (data.type === 'error') {
          error.value = data.message
          status.value = 'error'
          resolve()
        }
      }

      current.onerror = (event: ErrorEvent) => {
        error.value = event.message || '计算线程出错'
        status.value = 'error'
        resolve()
      }

      current.postMessage({ type: 'run', config: plain(input) })
    })
  }

  async function analyseSensitivity(input: RunInput, delta = DELTA, alpha = ALPHA): Promise<void> {
    if (sensitivityStatus.value === 'running') return
    sensitivityStatus.value = 'running'
    sensitivityError.value = null

    return new Promise<void>((resolve) => {
      const current = getWorker()

      current.onmessage = (event: MessageEvent) => {
        const data = event.data
        if (data.type === 'sensitivity') {
          sensitivity.value = data.cells
          sensitivityStatus.value = 'done'
          sensitivityError.value = null
          resolve()
          return
        }
        if (data.type === 'error') {
          sensitivityError.value = data.message
          sensitivityStatus.value = 'idle'
          resolve()
        }
      }

      current.onerror = (event: ErrorEvent) => {
        sensitivityError.value = event.message || '灵敏度计算线程出错'
        sensitivityStatus.value = 'idle'
        resolve()
      }

      current.postMessage({
        type: 'sensitivity',
        config: plain({
          mode: input.mode,
          x: input.x,
          y: input.y,
          familyIds: input.familyIds,
          seed: input.seed,
          alpha,
          delta,
        }),
      })
    })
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
    snapshot,
    error,
    stale,
    invalidate,
    reset,
    hydrate,
    start,
    analyseSensitivity,
  }
})
