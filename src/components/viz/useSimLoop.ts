import {
  computed,
  getCurrentInstance,
  onBeforeUnmount,
  provide,
  ref,
  type ComputedRef,
  type InjectionKey,
  type Ref,
} from 'vue'
import { stageVisibility } from './useCanvasStage'

export interface SimLoopOptions {
  /** 推进一步离散状态；返回 false 表示算法结束 */
  step: () => boolean
  /** 每帧绘制，alpha 为距离下一步的进度 0…1 */
  draw: (alpha: number) => void
  /** 每一步的基础时长（毫秒），可按阶段动态返回 */
  interval: number | (() => number)
  /**
   * 可选：记录当前场景状态（普通对象即可）。
   * 与 restore 同时提供后，播放条才能回退；状态内容由各 Viz 自己决定。
   */
  snapshot?: () => unknown
  /** 可选：把场景恢复成 snapshot 记录的状态 */
  restore?: (state: unknown) => void
  /** 可选：最多保留多少个历史快照，默认 50 */
  historyLimit?: number
}

/** 播放条（VizFrame）通过注入共享同一个循环，不必让 38 个 Viz 逐个转发额外 props */
export interface SimLoopHandle {
  playing: Ref<boolean>
  canStepBack: ComputedRef<boolean>
  /** 当前演示是否提供了状态快照 */
  snapshotSupported: boolean
  pause: () => void
  stepBack: () => boolean
}

export const SIM_LOOP_KEY: InjectionKey<SimLoopHandle> = Symbol('whitebox:sim-loop')

export function useSimLoop(options: SimLoopOptions) {
  const playing = ref(false)
  const speed = ref(1)
  const done = ref(false)
  const historySize = ref(0)

  const snapshotOf = options.snapshot
  const restoreTo = options.restore
  const snapshotSupported = typeof snapshotOf === 'function' && typeof restoreTo === 'function'
  const historyLimit = Math.max(1, Math.round(options.historyLimit ?? 50))
  const canStepBack = computed(() => historySize.value > 0)

  /** 快照放在普通数组里，避免 Vue 去深度代理这些一次性状态对象 */
  let history: unknown[] = []

  let raf = 0
  let last = 0
  let acc = 0

  /* ---------- 离屏 / 页面隐藏时暂停 ---------- */

  const visibilityKey = stageVisibility.key()
  let visible = stageVisibility.isVisible(visibilityKey)
  /** 因离屏而暂停时记下来：回到视口只恢复“本来正在播放”的状态 */
  let resumeOnVisible = false

  const intervalOf = (): number =>
    typeof options.interval === 'function' ? options.interval() : options.interval

  function cancelFrame(): void {
    playing.value = false
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  }

  /** 推进前先留一份快照，最多保留 historyLimit 个 */
  function remember(): void {
    const snapshot = snapshotOf
    if (!snapshot) return
    history.push(snapshot())
    if (history.length > historyLimit) history.shift()
    historySize.value = history.length
  }

  function frame(timestamp: number): void {
    if (!playing.value || !visible) return
    const delta = Math.min(80, timestamp - last)
    last = timestamp
    acc += delta * speed.value
    const interval = Math.max(60, intervalOf())
    if (acc >= interval) {
      acc = 0
      remember()
      const proceed = options.step()
      if (!proceed) {
        done.value = true
        playing.value = false
        options.draw(1)
        return
      }
      options.draw(0)
    } else {
      options.draw(Math.min(1, acc / interval))
    }
    raf = requestAnimationFrame(frame)
  }

  function play(): void {
    if (playing.value) return
    if (done.value) return
    if (!visible) {
      // 离屏 / 页面隐藏时不启动 rAF：记下“想播”，回到视口再恢复
      resumeOnVisible = true
      return
    }
    resumeOnVisible = false
    playing.value = true
    last = performance.now()
    acc = 0
    raf = requestAnimationFrame(frame)
  }

  function pause(): void {
    resumeOnVisible = false
    if (!playing.value) return
    cancelFrame()
  }

  function toggle(): void {
    if (playing.value) pause()
    else play()
  }

  function stepOnce(): void {
    pause()
    if (done.value) return
    remember()
    const proceed = options.step()
    if (!proceed) done.value = true
    options.draw(0)
  }

  /** 回退到上一帧；没有快照或没有历史时返回 false，不伪造状态 */
  function stepBack(): boolean {
    const restore = restoreTo
    if (!restore || history.length === 0) return false
    pause()
    const state = history.pop()
    historySize.value = history.length
    restore(state)
    done.value = false
    options.draw(0)
    return true
  }

  function clearHistory(): void {
    history = []
    historySize.value = 0
  }

  function drawNow(): void {
    options.draw(0)
  }

  const unsubscribe = stageVisibility.subscribe(visibilityKey, (next) => {
    if (next === visible) return
    visible = next
    if (!next) {
      if (playing.value) {
        resumeOnVisible = true
        cancelFrame()
      }
      return
    }
    if (resumeOnVisible && !done.value) play()
    resumeOnVisible = false
  })

  const handle: SimLoopHandle = { playing, canStepBack, snapshotSupported, pause, stepBack }
  if (getCurrentInstance()) provide(SIM_LOOP_KEY, handle)

  onBeforeUnmount(() => {
    unsubscribe()
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  })

  return {
    playing,
    speed,
    done,
    canStepBack,
    historySize,
    snapshotSupported,
    play,
    pause,
    toggle,
    stepOnce,
    stepBack,
    clearHistory,
    drawNow,
  }
}
