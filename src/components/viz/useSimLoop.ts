import { onBeforeUnmount, ref } from 'vue'

export interface SimLoopOptions {
  /** 推进一步离散状态；返回 false 表示算法结束 */
  step: () => boolean
  /** 每帧绘制，alpha 为距离下一步的进度 0…1 */
  draw: (alpha: number) => void
  /** 每一步的基础时长（毫秒），可按阶段动态返回 */
  interval: number | (() => number)
}

export function useSimLoop(options: SimLoopOptions) {
  const playing = ref(false)
  const speed = ref(1)
  const done = ref(false)

  let raf = 0
  let last = 0
  let acc = 0

  const intervalOf = (): number =>
    typeof options.interval === 'function' ? options.interval() : options.interval

  function frame(timestamp: number): void {
    if (!playing.value) return
    const delta = Math.min(80, timestamp - last)
    last = timestamp
    acc += delta * speed.value
    const interval = Math.max(60, intervalOf())
    if (acc >= interval) {
      acc = 0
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
    playing.value = true
    last = performance.now()
    acc = 0
    raf = requestAnimationFrame(frame)
  }

  function pause(): void {
    if (!playing.value) return
    playing.value = false
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  }

  function toggle(): void {
    if (playing.value) pause()
    else play()
  }

  function stepOnce(): void {
    pause()
    if (done.value) return
    const proceed = options.step()
    if (!proceed) done.value = true
    options.draw(0)
  }

  function drawNow(): void {
    options.draw(0)
  }

  onBeforeUnmount(() => {
    if (raf) cancelAnimationFrame(raf)
  })

  return {
    playing,
    speed,
    done,
    play,
    pause,
    toggle,
    stepOnce,
    drawNow,
  }
}
