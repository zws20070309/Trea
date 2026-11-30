import { runComparison, type RunConfig, type RunResult } from '@/core/validation/run'
import { runSensitivity, type SensitivityCell } from '@/core/verdict/sensitivity'

type RunRequest = {
  type: 'run'
  config: Omit<RunConfig, 'onProgress'>
}

type SensitivityRequest = {
  type: 'sensitivity'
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
  | { type: 'progress'; done: number; total: number }
  | { type: 'done'; result: RunResult }
  | { type: 'sensitivity'; cells: SensitivityCell[] }
  | { type: 'error'; message: string }

const scope = self as unknown as {
  postMessage: (message: Response) => void
  onmessage: ((event: MessageEvent<Request>) => void) | null
}

scope.onmessage = (event) => {
  const request = event.data

  try {
    if (request.type === 'run') {
      const result = runComparison({
        ...request.config,
        onProgress: (done, total) => scope.postMessage({ type: 'progress', done, total }),
      })
      scope.postMessage({ type: 'done', result })
      return
    }

    if (request.type === 'sensitivity') {
      const cells = runSensitivity(request.config)
      scope.postMessage({ type: 'sensitivity', cells })
    }
  } catch (error) {
    scope.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    })
  }
}
