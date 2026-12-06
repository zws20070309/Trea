<script setup lang="ts">
/**
 * 数学符号流场：把一个符号/词栅格化成网格，网格沿噪声流场漂移，
 * 指针划过会推开附近网格（尾迹），目标变化时整体打散再重新凝聚。
 *
 * 移植自 Eduardo Calvo (@educalvolpz) 的 Pixel Flow Field（MIT License，
 * https://21st.dev/@educalvolpz/components/pixel-flow-field），
 * 改为 Vue 3 + 原生 Canvas，并接入本站设计令牌取色（不在组件里写死色值）。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    /** 要栅格化进流场的目标：可以是词（如 LaTeX）或单个数学符号（如 ∑ ∫） */
    text?: string
    /** 单个格子的边长（CSS px）。越小读得越清晰 */
    cellSize?: number
    /** 格子间距（CSS px） */
    gap?: number
    /** 流速倍率，1 为校准默认值 */
    speed?: number
    /** 指针扰动半径（CSS px） */
    pointerRadius?: number
    /** 指针推力强度 0–1 */
    pointerStrength?: number
    /** 栅格化文字的字重 */
    weight?: number
    /** 栅格化用的字体栈：数学符号需要带数学字形的字体 */
    fontFamily?: string
  }>(),
  {
    text: 'LaTeX',
    cellSize: 9,
    gap: 3,
    speed: 1,
    pointerRadius: 150,
    pointerStrength: 1,
    weight: 700,
    /**
     * 栅格化用的字体栈。优先用 KaTeX 随站点打包的自托管数学字体，
     * 这样在任何机器上都能渲染 ∑ ∫ α ∞ ∂ ∏ 等符号，不依赖系统是否装了
     * Cambria Math / Segoe UI Symbol（缺这些系统字体时符号会画成空白或方框）。
     */
    fontFamily: "'KaTeX_Size2', 'KaTeX_Size1', 'KaTeX_AMS', 'KaTeX_Main', 'KaTeX_Math', 'Cambria Math', 'Segoe UI Symbol', serif",
  },
)

const hostRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const supported = ref(true)

const MAX_DPR = 2
const RGB_MAX = 255
const MS_PER_SECOND = 1000
const TAU = Math.PI * 2

const DEFAULT_CELL_SIZE = 9
const DEFAULT_GAP = 3
const DEFAULT_SPEED = 1
const DEFAULT_WEIGHT = 800
const DEFAULT_POINTER_RADIUS = 150
const DEFAULT_POINTER_STRENGTH = 1

/** 颜色坡道：由暗到亮 [场, 强调, 墨]。未覆盖的格子落在第一档，完全覆盖的落在最后一档 */
const DEFAULT_COLORS = ['var(--color-line)', 'var(--color-proof)', 'var(--color-ink)']
const FALLBACK_COLORS: Rgba[] = [
  [229, 227, 222, 1],
  [178, 58, 30, 1],
  [26, 26, 24, 1],
]

const MIN_STEP = 3
const MIN_COLS = 44
const MAX_CELLS = 14_000
const MIN_DRAW = 0.35

/** 亮度分档：每档一帧一次 fillStyle + fill */
const TIER_COUNT = 7
const RAMP_MID = 0.6
const FIELD_ALPHA = 0.24
const ACCENT_ALPHA = 0.92
const INK_ALPHA = 1

/** 覆盖率低于/高于这两个值会压平，字形边缘才干净 */
const MASK_LOW = 0.08
const MASK_HIGH = 0.86

const TEXT_HEIGHT_RATIO = 0.68
const TEXT_WIDTH_RATIO = 0.86
const LUMA_R = 0.2126
const LUMA_G = 0.7152
const LUMA_B = 0.0722

/** 每 4x4 格采一次流场，逐格双线性插值 */
const LATTICE = 4
const NOISE_SCALE = 0.19
const TIME_SCALE = 0.14
const FLOW_TURNS = 1.35
const MAG_FLOOR = 0.35
const MAG_RANGE = 0.65
const NOISE_OFFSET_X = 37.2
const NOISE_OFFSET_Y = 11.5
const NOISE_COUNTER_FLOW = 0.8

const DRIFT_RATIO = 0.95
const WORD_CALM = 0.84
const SIZE_FLOOR = 0.3
const SIZE_MASK = 0.64
const SIZE_FLOW = 0.2
const STILL_MAG = 0.55

const REFORM_MS = 1750
const STAGGER = 0.45
const WORD_LEAD = 0.16
const DELAY_X = 0.55
const DELAY_Y = 0.3
const DELAY_JITTER = 0.15
const SCATTER_SIZE = 0.5
const SCATTER_SPREAD = 1.25

const WAKE_TAU = 0.42
const WAKE_GAIN = 3.4
const WAKE_CEILING = 2.4
const MAX_SUBSTEPS = 4
const MAX_DT = 0.05

const HASH_X = 127.1
const HASH_Y = 311.7
const HASH_SEED = 74.7
const HASH_MULTIPLIER = 43_758.545_312_3

type Rgba = [number, number, number, number]

interface FieldSettings {
  cellSize: number
  colors: Rgba[]
  fontFamily: string
  gap: number
  pointerRadius: number
  pointerStrength: number
  scatterSeed: number
  speed: number
  still: boolean
  text: string
  weight: number
}

interface FieldController {
  destroy: () => void
  render: () => void
  resize: () => void
  setPointer: (x: number, y: number, active: boolean) => void
  setRunning: (running: boolean) => void
  setSettings: (settings: FieldSettings) => void
  /** 字体加载完成后强制重新栅格化目标符号，避免用回退字体画成空白 */
  resample: () => void
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const smoothstep = (value: number) => value * value * (3 - 2 * value)

const hash2 = (x: number, y: number) => {
  const value = Math.sin(x * HASH_X + y * HASH_Y + HASH_SEED) * HASH_MULTIPLIER
  return value - Math.floor(value)
}

const valueNoise = (x: number, y: number) => {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = smoothstep(fx)
  const uy = smoothstep(fy)
  const a = hash2(ix, iy)
  const b = hash2(ix + 1, iy)
  const c = hash2(ix, iy + 1)
  const d = hash2(ix + 1, iy + 1)
  const top = a + (b - a) * ux
  const bottom = c + (d - c) * ux
  return top + (bottom - top) * uy
}

/** 把 var(--token) 解析成 rgba：借一个探针元素读计算值，不在组件里解析色值字面量 */
const resolveCssColors = (inputs: string[], host: HTMLElement): Rgba[] => {
  const probe = document.createElement('span')
  probe.style.display = 'none'
  host.append(probe)

  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const context = canvas.getContext('2d', { willReadFrequently: true })

  const resolved = inputs.map((input, index) => {
    const fallback = FALLBACK_COLORS[index % FALLBACK_COLORS.length]!
    if (!context) return fallback
    probe.style.color = ''
    probe.style.color = input
    const computed = window.getComputedStyle(probe).color
    if (!computed) return fallback
    context.clearRect(0, 0, 1, 1)
    context.fillStyle = computed
    context.fillRect(0, 0, 1, 1)
    const { data } = context.getImageData(0, 0, 1, 1)
    const alpha = (data[3] ?? 0) / RGB_MAX
    if (alpha === 0) return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0, 1] as Rgba
    return [
      Math.round((data[0] ?? 0) / alpha),
      Math.round((data[1] ?? 0) / alpha),
      Math.round((data[2] ?? 0) / alpha),
      alpha,
    ] as Rgba
  })

  probe.remove()
  return resolved
}

const mixChannel = (from: number, to: number, t: number) => Math.round(from + (to - from) * t)

/** 覆盖率 → 颜色。亮度沿坡道的明度走，而不是只靠透明度，采样出的字才读得清 */
const rampCss = (coverage: number, colors: Rgba[]) => {
  const field = colors[0] ?? FALLBACK_COLORS[0]!
  const accent = colors[1] ?? colors[0] ?? FALLBACK_COLORS[1]!
  const ink = colors[2] ?? accent
  const low = coverage <= RAMP_MID
  const from = low ? field : accent
  const to = low ? accent : ink
  const t = low ? coverage / RAMP_MID : (coverage - RAMP_MID) / (1 - RAMP_MID || 1)
  const fromAlpha = low ? FIELD_ALPHA : ACCENT_ALPHA
  const toAlpha = low ? ACCENT_ALPHA : INK_ALPHA
  const r = mixChannel(from[0], to[0], t)
  const g = mixChannel(from[1], to[1], t)
  const b = mixChannel(from[2], to[2], t)
  const a = (fromAlpha + (toAlpha - fromAlpha) * t) * (to[3] ?? 1)
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`
}

const createFieldController = (canvas: HTMLCanvasElement): FieldController | null => {
  const context = canvas.getContext('2d')
  if (!context) return null

  const sampler = document.createElement('canvas')
  const samplerContext = sampler.getContext('2d', { willReadFrequently: true })

  let settings: FieldSettings = {
    cellSize: DEFAULT_CELL_SIZE,
    colors: FALLBACK_COLORS,
    fontFamily: props.fontFamily,
    gap: DEFAULT_GAP,
    pointerRadius: DEFAULT_POINTER_RADIUS,
    pointerStrength: DEFAULT_POINTER_STRENGTH,
    scatterSeed: 0,
    speed: DEFAULT_SPEED,
    still: false,
    text: props.text,
    weight: DEFAULT_WEIGHT,
  }

  let width = 1
  let height = 1
  let cols = 1
  let rows = 1
  let count = 1
  let step = DEFAULT_CELL_SIZE + DEFAULT_GAP
  let cellPx = DEFAULT_CELL_SIZE

  let mask = new Float32Array(1)
  let ampFactor = new Float32Array(1)
  let sizeBase = new Float32Array(1)
  let homeX = new Float32Array(1)
  let homeY = new Float32Array(1)
  let scatterX = new Float32Array(1)
  let scatterY = new Float32Array(1)
  let wakeX = new Float32Array(1)
  let wakeY = new Float32Array(1)
  let delay = new Float32Array(1)
  let latticeIndex = new Int32Array(1)
  let latticeWx = new Float32Array(1)
  let latticeWy = new Float32Array(1)

  let latCols = 2
  let latRows = 2
  let fieldU = new Float32Array(4)
  let fieldV = new Float32Array(4)

  let tiers: Int32Array[] = []
  let tierCss: string[] = []
  let sampleKey = ''

  let pointerX = 0
  let pointerY = 0
  let previousPointerX = 0
  let previousPointerY = 0
  let pointerActive = false

  const startedAt = performance.now()
  let lastFrameAt = startedAt
  let scatterAt = startedAt
  let hasStarted = false
  let frame = 0
  let running = false
  let destroyed = false

  const allocate = () => {
    mask = new Float32Array(count)
    ampFactor = new Float32Array(count)
    sizeBase = new Float32Array(count)
    homeX = new Float32Array(count)
    homeY = new Float32Array(count)
    scatterX = new Float32Array(count)
    scatterY = new Float32Array(count)
    wakeX = new Float32Array(count)
    wakeY = new Float32Array(count)
    delay = new Float32Array(count)
    latticeIndex = new Int32Array(count)
    latticeWx = new Float32Array(count)
    latticeWy = new Float32Array(count)
  }

  /** 把目标栅格化进 cols x rows 位图（每格一像素）并读回。只在网格或目标变化时调用，不在帧循环里跑 */
  const sampleSource = () => {
    if (!samplerContext) {
      mask.fill(0)
      return
    }
    sampler.width = cols
    sampler.height = rows
    samplerContext.clearRect(0, 0, cols, rows)

    const { text } = settings
    if (text.length > 0) {
      let fontSize = Math.max(rows * TEXT_HEIGHT_RATIO, 1)
      samplerContext.font = `${settings.weight} ${fontSize}px ${settings.fontFamily}`
      const measured = samplerContext.measureText(text).width
      const maxWidth = cols * TEXT_WIDTH_RATIO
      if (measured > maxWidth && measured > 0) {
        fontSize = Math.max((fontSize * maxWidth) / measured, 1)
        samplerContext.font = `${settings.weight} ${fontSize}px ${settings.fontFamily}`
      }
      samplerContext.fillStyle = 'white'
      samplerContext.textAlign = 'center'
      samplerContext.textBaseline = 'middle'
      samplerContext.fillText(text, cols / 2, rows / 2)
    }

    let pixels: Uint8ClampedArray | null = null
    try {
      pixels = samplerContext.getImageData(0, 0, cols, rows).data
    } catch {
      pixels = null
    }
    if (!pixels) {
      mask.fill(0)
      return
    }

    const span = MASK_HIGH - MASK_LOW || 1
    for (let i = 0; i < count; i++) {
      const p = i * 4
      const luma = ((pixels[p] ?? 0) * LUMA_R + (pixels[p + 1] ?? 0) * LUMA_G + (pixels[p + 2] ?? 0) * LUMA_B) / RGB_MAX
      const coverage = (luma * (pixels[p + 3] ?? 0)) / RGB_MAX
      mask[i] = smoothstep(clamp((coverage - MASK_LOW) / span, 0, 1))
    }
  }

  const buildDerived = () => {
    for (let row = 0; row < rows; row++) {
      const ny = rows > 1 ? row / (rows - 1) : 0
      const latY = row / LATTICE
      const iy = Math.floor(latY)
      const wy = latY - iy
      for (let col = 0; col < cols; col++) {
        const i = row * cols + col
        const nx = cols > 1 ? col / (cols - 1) : 0
        const m = mask[i] ?? 0
        homeX[i] = (col + 0.5) * step
        homeY[i] = (row + 0.5) * step
        ampFactor[i] = 1 - m * WORD_CALM
        sizeBase[i] = SIZE_FLOOR + SIZE_MASK * m
        delay[i] = clamp(nx * DELAY_X + ny * DELAY_Y + hash2(col, row) * DELAY_JITTER - m * WORD_LEAD, 0, 1)
        const latX = col / LATTICE
        const ix = Math.floor(latX)
        latticeIndex[i] = iy * latCols + ix
        latticeWx[i] = latX - ix
        latticeWy[i] = wy
      }
    }
  }

  const buildScatter = (seed: number) => {
    const offset = (SCATTER_SPREAD - 1) / 2
    for (let i = 0; i < count; i++) {
      const a = hash2(i + 1, seed * 1.7 + 3.1)
      const b = hash2(seed * 2.3 + 7.7, i + 1)
      scatterX[i] = (a * SCATTER_SPREAD - offset) * width
      scatterY[i] = (b * SCATTER_SPREAD - offset) * height
    }
  }

  const buildTiers = () => {
    const buckets: number[][] = Array.from({ length: TIER_COUNT }, () => [])
    for (let i = 0; i < count; i++) {
      const tier = Math.min(TIER_COUNT - 1, Math.floor((mask[i] ?? 0) * TIER_COUNT))
      buckets[tier]!.push(i)
    }
    tiers = buckets.map((bucket) => Int32Array.from(bucket))
    tierCss = buckets.map((_, tier) => rampCss((tier + 0.5) / TIER_COUNT, settings.colors))
  }

  const buildGrid = () => {
    step = Math.max(settings.cellSize + settings.gap, MIN_STEP)
    cellPx = settings.cellSize
    cols = Math.max(1, Math.ceil(width / step))
    rows = Math.max(1, Math.ceil(height / step))

    // 目标按列数的一部分适配：列太少则每个字形的格子太少、读不出来。
    // 窄面上改为加密网格，保持字形可辨。
    const legibleStep = Math.max(width / MIN_COLS, MIN_STEP)
    if (width >= MIN_COLS && legibleStep < step) {
      cellPx *= legibleStep / step
      step = legibleStep
      cols = Math.max(1, Math.ceil(width / step))
      rows = Math.max(1, Math.ceil(height / step))
    }

    // 大面上的密网格会撑爆帧预算，所以 coarsen 而不是截断——覆盖保持完整。
    if (cols * rows > MAX_CELLS) {
      const scale = Math.sqrt((cols * rows) / MAX_CELLS)
      step *= scale
      cellPx *= scale
      cols = Math.max(1, Math.ceil(width / step))
      rows = Math.max(1, Math.ceil(height / step))
    }

    const nextCount = cols * rows
    const resized = nextCount !== count
    count = nextCount
    latCols = Math.ceil(cols / LATTICE) + 2
    latRows = Math.ceil(rows / LATTICE) + 2

    if (resized) {
      allocate()
      fieldU = new Float32Array(latCols * latRows)
      fieldV = new Float32Array(latCols * latRows)
    } else if (fieldU.length !== latCols * latRows) {
      fieldU = new Float32Array(latCols * latRows)
      fieldV = new Float32Array(latCols * latRows)
    }

    const key = [cols, rows, settings.text, settings.weight, settings.fontFamily].join('|')
    if (key !== sampleKey) {
      sampleKey = key
      sampleSource()
    }

    buildDerived()
    buildScatter(settings.scatterSeed)
    buildTiers()
  }

  const resize = () => {
    const rect = canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
    width = Math.max(1, rect.width)
    height = Math.max(1, rect.height)
    const pixelWidth = Math.max(1, Math.round(width * dpr))
    const pixelHeight = Math.max(1, Math.round(height * dpr))
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    context.setTransform(dpr, 0, 0, dpr, 0, 0)
    buildGrid()
  }

  const traceCell = (cx: number, cy: number, size: number) => {
    const half = size / 2
    context.rect(cx - half, cy - half, size, size)
  }

  /** 刷新粗流场格点。O(cols + rows)，不是 O(cells) */
  const updateFlowField = (time: number) => {
    for (let ly = 0; ly < latRows; ly++) {
      const gy = ly * LATTICE * NOISE_SCALE
      const base = ly * latCols
      for (let lx = 0; lx < latCols; lx++) {
        const gx = lx * LATTICE * NOISE_SCALE
        const swirl = valueNoise(gx, gy + time)
        const strength = valueNoise(gx + NOISE_OFFSET_X, gy - time * NOISE_COUNTER_FLOW + NOISE_OFFSET_Y)
        const angle = swirl * TAU * FLOW_TURNS
        const magnitude = MAG_FLOOR + MAG_RANGE * strength
        fieldU[base + lx] = Math.cos(angle) * magnitude
        fieldV[base + lx] = Math.sin(angle) * magnitude
      }
    }
  }

  /** 在指针半径内给每个格子盖一个会衰减的冲量 */
  const stampWake = (px: number, py: number, dt: number) => {
    const radius = Math.max(settings.pointerRadius, 1)
    const limit = radius * radius
    const ceiling = step * WAKE_CEILING
    const firstCol = clamp(Math.floor((px - radius) / step), 0, cols - 1)
    const lastCol = clamp(Math.ceil((px + radius) / step), 0, cols - 1)
    const firstRow = clamp(Math.floor((py - radius) / step), 0, rows - 1)
    const lastRow = clamp(Math.ceil((py + radius) / step), 0, rows - 1)

    for (let row = firstRow; row <= lastRow; row++) {
      const base = row * cols
      for (let col = firstCol; col <= lastCol; col++) {
        const i = base + col
        const dx = (homeX[i] ?? 0) - px
        const dy = (homeY[i] ?? 0) - py
        const squared = dx * dx + dy * dy
        if (squared >= limit || squared === 0) continue
        const distance = Math.sqrt(squared)
        const falloff = 1 - distance / radius
        const push = falloff * falloff * settings.pointerStrength * radius * WAKE_GAIN * dt
        wakeX[i] = clamp((wakeX[i] ?? 0) + (dx / distance) * push, -ceiling, ceiling)
        wakeY[i] = clamp((wakeY[i] ?? 0) + (dy / distance) * push, -ceiling, ceiling)
      }
    }
  }

  /** 沿指针这一帧走过的线段推进，快速划过时留连续尾迹而不是一串点 */
  const advanceWake = (dt: number) => {
    if (!pointerActive) {
      previousPointerX = pointerX
      previousPointerY = pointerY
      return
    }
    const dx = pointerX - previousPointerX
    const dy = pointerY - previousPointerY
    const travel = Math.hypot(dx, dy)
    const steps = clamp(Math.ceil(travel / step), 1, MAX_SUBSTEPS)
    const slice = dt / steps
    for (let s = 1; s <= steps; s++) {
      const t = s / steps
      stampWake(previousPointerX + dx * t, previousPointerY + dy * t, slice)
    }
    previousPointerX = pointerX
    previousPointerY = pointerY
  }

  /** 减少动态时画的那一帧：网格静止，字形可读 */
  const drawResolved = () => {
    for (let tier = 0; tier < tiers.length; tier++) {
      const bucket = tiers[tier]
      if (!bucket || bucket.length === 0) continue
      context.fillStyle = tierCss[tier] ?? ''
      context.beginPath()
      for (const i of bucket) {
        const size = cellPx * ((sizeBase[i] ?? 0) + SIZE_FLOW * STILL_MAG)
        if (size > MIN_DRAW) traceCell(homeX[i] ?? 0, homeY[i] ?? 0, size)
      }
      context.fill()
    }
  }

  const drawFlowing = (reform: number, decay: number) => {
    const settled = reform >= 1
    const rest = 1 / (1 - STAGGER)
    const drift = step * DRIFT_RATIO

    for (let tier = 0; tier < tiers.length; tier++) {
      const bucket = tiers[tier]
      if (!bucket || bucket.length === 0) continue
      context.fillStyle = tierCss[tier] ?? ''
      context.beginPath()

      for (const i of bucket) {
        const wx = (wakeX[i] ?? 0) * decay
        const wy = (wakeY[i] ?? 0) * decay
        wakeX[i] = wx
        wakeY[i] = wy

        const corner = latticeIndex[i] ?? 0
        const tx = latticeWx[i] ?? 0
        const ty = latticeWy[i] ?? 0
        const below = corner + latCols
        const uTop = (fieldU[corner] ?? 0) + ((fieldU[corner + 1] ?? 0) - (fieldU[corner] ?? 0)) * tx
        const uBottom = (fieldU[below] ?? 0) + ((fieldU[below + 1] ?? 0) - (fieldU[below] ?? 0)) * tx
        const vTop = (fieldV[corner] ?? 0) + ((fieldV[corner + 1] ?? 0) - (fieldV[corner] ?? 0)) * tx
        const vBottom = (fieldV[below] ?? 0) + ((fieldV[below + 1] ?? 0) - (fieldV[below] ?? 0)) * tx
        const u = uTop + (uBottom - uTop) * ty
        const v = vTop + (vBottom - vTop) * ty
        const magnitude = Math.abs(u) + Math.abs(v)

        const amplitude = drift * (ampFactor[i] ?? 0)
        const restX = (homeX[i] ?? 0) + u * amplitude + wx
        const restY = (homeY[i] ?? 0) + v * amplitude + wy

        let x = restX
        let y = restY
        let scale = 1
        if (!settled) {
          const local = clamp((reform - (delay[i] ?? 0) * STAGGER) * rest, 0, 1)
          const inverse = 1 - local
          // ease-out cubic：格子减速落位，而不是匀速到达
          const eased = 1 - inverse * inverse * inverse
          x = (scatterX[i] ?? 0) + (restX - (scatterX[i] ?? 0)) * eased
          y = (scatterY[i] ?? 0) + (restY - (scatterY[i] ?? 0)) * eased
          scale = SCATTER_SIZE + (1 - SCATTER_SIZE) * eased
        }

        const size = cellPx * ((sizeBase[i] ?? 0) + SIZE_FLOW * magnitude) * scale
        if (size <= MIN_DRAW) continue
        if (x < -size || x > width + size) continue
        if (y < -size || y > height + size) continue
        traceCell(x, y, size)
      }
      context.fill()
    }
  }

  const draw = () => {
    if (destroyed) return
    context.clearRect(0, 0, width, height)

    if (settings.still) {
      drawResolved()
      return
    }

    const now = performance.now()
    const dt = clamp((now - lastFrameAt) / MS_PER_SECOND, 0, MAX_DT)
    lastFrameAt = now

    const elapsed = (now - startedAt) / MS_PER_SECOND
    updateFlowField(elapsed * settings.speed * TIME_SCALE)
    advanceWake(dt)

    const reform = clamp((now - scatterAt) / REFORM_MS, 0, 1)
    // 指数衰减：尾迹像动量耗散那样停下来，而不是直线淡出
    drawFlowing(reform, Math.exp(-dt / WAKE_TAU))
  }

  const tick = () => {
    if (destroyed || !running) return
    draw()
    frame = requestAnimationFrame(tick)
  }

  resize()

  return {
    destroy: () => {
      destroyed = true
      running = false
      cancelAnimationFrame(frame)
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, canvas.width, canvas.height)
      canvas.width = 0
      canvas.height = 0
      sampler.width = 0
      sampler.height = 0
    },
    render: () => {
      resize()
      draw()
    },
    resize: () => {
      resize()
      if (!running) draw()
    },
    setPointer: (x: number, y: number, active: boolean) => {
      if (!pointerActive) {
        previousPointerX = x
        previousPointerY = y
      }
      pointerX = x
      pointerY = y
      pointerActive = active
    },
    setRunning: (next: boolean) => {
      if (destroyed || running === next) return
      running = next
      if (next) {
        lastFrameAt = performance.now()
        if (!hasStarted) {
          // 入场在流场首次可见时才播，而不是它还停在首屏下方时
          hasStarted = true
          scatterAt = lastFrameAt
        }
        frame = requestAnimationFrame(tick)
      } else {
        cancelAnimationFrame(frame)
      }
    },
    setSettings: (next: FieldSettings) => {
      const rescatter = next.scatterSeed !== settings.scatterSeed
      settings = next
      buildGrid()
      if (rescatter) {
        scatterAt = performance.now()
        wakeX.fill(0)
        wakeY.fill(0)
      }
    },
    /**
     * 强制重新栅格化目标符号。KaTeX 字体是异步加载的：若符号在字体就绪前就被
     * sampleSource 栅格化，canvas 会用回退字体画成空白/方框。字体加载完成后调用
     * 本方法，清掉采样缓存，用正确的字体重画。
     */
    resample: () => {
      // 清掉采样缓存，用已加载的字体重采样，然后立即重画（减少动态偏好下 running 为 false，
      // 只有显式 draw 才会更新画布）
      sampleKey = ''
      buildGrid()
      draw()
    },
  }
}

// ---------- 组件生命周期 ----------

let controller: FieldController | null = null
let resizeObserver: ResizeObserver | null = null
let intersectionObserver: IntersectionObserver | null = null
let onScreen = true
let resolvedColors: Rgba[] = FALLBACK_COLORS
let scatterSeed = 0
let reducedMotion = false

const shouldRun = () => onScreen && document.visibilityState === 'visible' && !reducedMotion

const syncRunning = () => {
  if (!controller) return
  controller.setRunning(shouldRun())
  if (!shouldRun()) controller.render()
}

const pushSettings = () => {
  if (!controller) return
  controller.setSettings({
    cellSize: Math.max(props.cellSize, MIN_STEP),
    colors: resolvedColors,
    fontFamily: props.fontFamily,
    gap: Math.max(props.gap, 0),
    pointerRadius: Math.max(props.pointerRadius, 1),
    pointerStrength: props.pointerStrength,
    scatterSeed,
    speed: Math.max(props.speed, 0),
    still: reducedMotion,
    text: props.text,
    weight: props.weight,
  })
  controller.render()
}

const trackPointer = (event: PointerEvent) => {
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  controller?.setPointer(event.clientX - rect.left, event.clientY - rect.top, true)
}

const releasePointer = () => {
  controller?.setPointer(0, 0, false)
}

const onVisibility = () => syncRunning()

/** 主题切换：令牌变了，重新解析颜色坡道并重画 */
const onTheme = () => {
  const host = hostRef.value
  if (!host) return
  resolvedColors = resolveCssColors(DEFAULT_COLORS, host)
  pushSettings()
}

onMounted(() => {
  const host = hostRef.value
  const canvas = canvasRef.value
  if (!host || !canvas) return

  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  controller = createFieldController(canvas)
  supported.value = controller !== null
  if (!controller) return

  resolvedColors = resolveCssColors(DEFAULT_COLORS, host)

  resizeObserver = new ResizeObserver(() => controller?.resize())
  resizeObserver.observe(canvas)

  intersectionObserver = new IntersectionObserver((entries) => {
    onScreen = entries.some((entry) => entry.isIntersecting)
    syncRunning()
  })
  intersectionObserver.observe(host)

  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('whitebox:theme', onTheme)

  // 监听 window 而不是画布：画布在内容之下，指针划过内容也要留尾迹
  window.addEventListener('pointermove', trackPointer, { passive: true })
  window.addEventListener('pointerdown', trackPointer, { passive: true })
  window.addEventListener('pointerleave', releasePointer)
  window.addEventListener('pointercancel', releasePointer)

  pushSettings()
  syncRunning()

  // KaTeX 数学字体是异步加载的。若符号在字体就绪前就被栅格化，canvas 会用
  // 回退字体画成空白/方框。字体加载完成后强制重新采样，用正确的字体重画。
  if (document.fonts?.ready) {
    void document.fonts.ready
      .then(() => controller?.resample())
      .catch(() => {})
  }
})

// 目标符号变化：整体打散再重新凝聚
watch(
  () => props.text,
  () => {
    scatterSeed += 1
    pushSettings()
  },
)

watch(
  () => [props.cellSize, props.gap, props.speed, props.pointerRadius, props.pointerStrength, props.weight],
  () => pushSettings(),
)

// 主题切换：颜色令牌变了，重新解析坡道
onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  intersectionObserver?.disconnect()
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('whitebox:theme', onTheme)
  window.removeEventListener('pointermove', trackPointer)
  window.removeEventListener('pointerdown', trackPointer)
  window.removeEventListener('pointerleave', releasePointer)
  window.removeEventListener('pointercancel', releasePointer)
  controller?.destroy()
  controller = null
})
</script>

<template>
  <div ref="hostRef" class="mff" aria-hidden="true">
    <canvas v-if="supported" ref="canvasRef" class="mff-canvas" />
  </div>
</template>

<style scoped>
.mff {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.mff-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
