import { runComparison, type RunConfig, type RunResult } from '@/core/validation/run'
import { runSensitivity, type SensitivityCell } from '@/core/verdict/sensitivity'

type TaskType = 'run' | 'sensitivity'

type RunRequest = {
  type: 'run'
  /** 任务编号：主计算与灵敏度共用同一个编号（运行编号） */
  runId: string
  config: Omit<RunConfig, 'onProgress'>
}

type SensitivityRequest = {
  type: 'sensitivity'
  runId: string
  config: {
    mode: 'regression' | 'forecast'
    x: number[][]
    y: number[]
    familyIds: string[]
    seed: number
    alpha: number
    delta: number
  }
}

type Request = RunRequest | SensitivityRequest

type Response =
  | { type: 'progress'; runId: string; done: number; total: number }
  | { type: 'done'; runId: string; result: RunResult }
  | { type: 'sensitivity'; runId: string; cells: SensitivityCell[] }
  | { type: 'error'; runId: string; task: TaskType; message: string }

const scope = self as unknown as {
  postMessage: (message: Response) => void
  onmessage: ((event: MessageEvent<Request>) => void) | null
}

scope.onmessage = (event) => {
  const request = event.data
  const runId = request.runId

  try {
    if (request.type === 'run') {
      const result = runComparison({
        ...request.config,
        onProgress: (done, total) => scope.postMessage({ type: 'progress', runId, done, total }),
      })
      scope.postMessage({ type: 'done', runId, result })
      return
    }

    if (request.type === 'sensitivity') {
      const cells = runSensitivity(request.config)
      scope.postMessage({ type: 'sensitivity', runId, cells })
    }
  } catch (error) {
    scope.postMessage({
      type: 'error',
      runId,
      task: request.type,
      message: error instanceof Error ? error.message : String(error),
    })
  }
}
