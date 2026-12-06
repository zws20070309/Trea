<script setup lang="ts">
import type { SpecimenKind } from './specimen'

const props = defineProps<{
  kind: SpecimenKind
  label: string
  meta: string
}>()

const tintClass = `tint-${props.kind}`

const CONTOUR = { columns: 80, rows: 56, levels: 15, x: 14, y: 12, width: 152, height: 92 }

function terrain(x: number, y: number): number {
  const gauss = (cx: number, cy: number, sx: number, sy: number, amp: number) =>
    amp * Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2))
  return (
    gauss(0.56, 0.5, 0.3, 0.32, 0.4) +
    gauss(0.4, 0.4, 0.1, 0.1, 1.05) +
    gauss(0.7, 0.54, 0.075, 0.12, 0.66) +
    gauss(0.52, 0.8, 0.2, 0.055, 0.24) -
    gauss(0.23, 0.73, 0.055, 0.045, 0.3) +
    0.012 * Math.sin(x * 17 + y * 9) * Math.cos(y * 21 - x * 7)
  )
}

/** 用 marching squares 生成一组不规则地形等值线，避免“同心椭圆”的假等高线。 */
function buildContourPaths(): { d: string; index: boolean }[] {
  const { columns, rows, levels, x, y, width, height } = CONTOUR
  const values = new Float32Array(columns * rows)
  let min = Infinity
  let max = -Infinity
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const value = terrain((column + 0.5) / columns, (row + 0.5) / rows)
      values[row * columns + column] = value
      min = Math.min(min, value)
      max = Math.max(max, value)
    }
  }
  const span = Math.max(1e-9, max - min)
  const cellWidth = width / columns
  const cellHeight = height / rows
  const paths: { d: string; index: boolean }[] = []
  const fmt = (value: number) => value.toFixed(1)
  for (let levelIndex = 1; levelIndex <= levels; levelIndex++) {
    const level = min + (levelIndex / (levels + 1)) * span
    let d = ''
    for (let row = 0; row < rows - 1; row++) {
      for (let column = 0; column < columns - 1; column++) {
        const v00 = values[row * columns + column]!
        const v10 = values[row * columns + column + 1]!
        const v11 = values[(row + 1) * columns + column + 1]!
        const v01 = values[(row + 1) * columns + column]!
        const points: { px: number; py: number }[] = []
        if ((v00 - level) * (v10 - level) < 0) {
          const t = (level - v00) / (v10 - v00)
          points.push({ px: x + (column + 0.5 + t) * cellWidth, py: y + (row + 0.5) * cellHeight })
        }
        if ((v10 - level) * (v11 - level) < 0) {
          const t = (level - v10) / (v11 - v10)
          points.push({ px: x + (column + 1.5) * cellWidth, py: y + (row + 0.5 + t) * cellHeight })
        }
        if ((v01 - level) * (v11 - level) < 0) {
          const t = (level - v01) / (v11 - v01)
          points.push({ px: x + (column + 0.5 + t) * cellWidth, py: y + (row + 1.5) * cellHeight })
        }
        if ((v00 - level) * (v01 - level) < 0) {
          const t = (level - v00) / (v01 - v00)
          points.push({ px: x + (column + 0.5) * cellWidth, py: y + (row + 0.5 + t) * cellHeight })
        }
        if (points.length === 2) {
          d += `M${fmt(points[0]!.px)} ${fmt(points[0]!.py)}L${fmt(points[1]!.px)} ${fmt(points[1]!.py)}`
        } else if (points.length === 4) {
          d += `M${fmt(points[0]!.px)} ${fmt(points[0]!.py)}L${fmt(points[1]!.px)} ${fmt(points[1]!.py)}`
          d += `M${fmt(points[2]!.px)} ${fmt(points[2]!.py)}L${fmt(points[3]!.px)} ${fmt(points[3]!.py)}`
        }
      }
    }
    if (d) paths.push({ d, index: levelIndex % 4 === 0 })
  }
  return paths
}

const contourPaths = buildContourPaths()
</script>

<template>
  <figure
    class="specimen flex h-full w-full flex-col overflow-hidden rounded-sm border border-line"
    :class="tintClass"
  >
    <div class="min-h-0 flex-1 p-2">
      <svg
        v-if="kind === 'cluster'"
        viewBox="0 0 180 120"
        class="h-full w-full text-ink-muted"
        fill="none"
        aria-hidden="true"
      >
        <g stroke="currentColor" stroke-width="0.5" opacity="0.28">
          <path d="M16 100h148M16 16v84" />
          <path d="M16 28h-3M16 52h-3M16 76h-3M40 100v3M64 100v3M88 100v3M112 100v3M136 100v3" />
        </g>
        <g stroke-width="0.9" stroke-dasharray="3 2" opacity="0.6">
          <ellipse cx="52" cy="49" rx="24" ry="18" style="stroke: var(--color-cat-opt)" />
          <ellipse cx="117" cy="38" rx="21" ry="14" style="stroke: var(--color-cat-cluster)" />
          <ellipse cx="99" cy="85" rx="20" ry="14" style="stroke: var(--color-cat-pred)" />
        </g>
        <g>
          <g style="fill: var(--color-cat-opt)">
            <circle cx="40" cy="43" r="2.2" />
            <circle cx="51" cy="38" r="2.2" />
            <circle cx="59" cy="47" r="2.2" />
            <circle cx="45" cy="55" r="2.2" />
            <circle cx="55" cy="57" r="2.2" />
          </g>
          <g style="fill: var(--color-cat-cluster)">
            <circle cx="110" cy="32" r="2.2" />
            <circle cx="122" cy="30" r="2.2" />
            <circle cx="128" cy="42" r="2.2" />
            <circle cx="116" cy="46" r="2.2" />
            <circle cx="106" cy="44" r="2.2" />
          </g>
          <g style="fill: var(--color-cat-pred)">
            <circle cx="90" cy="80" r="2.2" />
            <circle cx="102" cy="78" r="2.2" />
            <circle cx="110" cy="86" r="2.2" />
            <circle cx="96" cy="92" r="2.2" />
            <circle cx="106" cy="94" r="2.2" />
          </g>
        </g>
        <g stroke-width="1.1">
          <g style="stroke: var(--color-cat-opt)">
            <circle cx="52" cy="49" r="4" fill="none" />
            <path d="M52 43v12M46 49h12" />
          </g>
          <g style="stroke: var(--color-cat-cluster)">
            <circle cx="117" cy="38" r="4" fill="none" />
            <path d="M117 32v12M111 38h12" />
          </g>
          <g style="stroke: var(--color-cat-pred)">
            <circle cx="99" cy="85" r="4" fill="none" />
            <path d="M99 79v12M93 85h12" />
          </g>
        </g>
        <g style="fill: var(--color-ink-subtle); font-family: var(--font-mono)" font-size="3.6">
          <text x="84" y="113">K = 3</text>
          <text x="126" y="113">3 CLUSTERS</text>
        </g>
        <g stroke="currentColor" stroke-width="0.7" opacity="0.4">
          <path d="M154 20h12M160 14v12" />
          <path d="M14 62h-4M12 60v4" />
        </g>
      </svg>

      <svg
        v-else-if="kind === 'butterfly'"
        viewBox="0 0 180 120"
        class="h-full w-full text-ink-muted"
        fill="none"
        aria-hidden="true"
      >
        <g stroke="currentColor" stroke-width="0.9" opacity="0.9">
          <path d="M90 60C66 18 28 12 20 38c-7 24 30 38 70 22" />
          <path d="M90 60C114 18 152 12 160 38c7 24-30 38-70 22" />
          <path d="M90 60C68 38 42 38 36 54c-5 15 24 24 54 6" />
          <path d="M90 60C112 38 138 38 144 54c5 15-24 24-54 6" />
          <path d="M90 60C74 74 54 84 50 96c-3 10 20 10 40-36" />
          <path d="M90 60C106 74 126 84 130 96c3 10-20 10-40-36" />
        </g>
        <g stroke="currentColor" stroke-width="0.7" opacity="0.45">
          <path d="M90 22v76" />
          <path d="M12 60h156" stroke-dasharray="2 4" />
          <circle cx="90" cy="60" r="2.2" fill="currentColor" />
          <circle cx="36" cy="54" r="1.6" fill="currentColor" />
          <circle cx="144" cy="54" r="1.6" fill="currentColor" />
          <circle cx="50" cy="96" r="1.6" fill="currentColor" />
          <circle cx="130" cy="96" r="1.6" fill="currentColor" />
        </g>
        <g stroke="currentColor" stroke-width="0.7" opacity="0.5">
          <path d="M16 16h16M16 16v16" />
          <path d="M164 104h-16M164 104V88" />
        </g>
      </svg>

      <svg
        v-else-if="kind === 'contour'"
        viewBox="0 0 180 120"
        class="h-full w-full text-ink-muted"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <marker
            id="contour-search-arrow"
            viewBox="0 0 6 6"
            refX="5"
            refY="3"
            markerWidth="5"
            markerHeight="5"
            orient="auto"
          >
            <path d="M0 0L6 3L0 6Z" style="fill: var(--color-accent)" />
          </marker>
        </defs>
        <g stroke="currentColor" stroke-width="0.5" opacity="0.22">
          <path d="M14 104h152M14 12v92" />
          <path d="M14 24h-3M14 48h-3M14 72h-3M14 96h-3M38 104v3M62 104v3M86 104v3M110 104v3M134 104v3M158 104v3" />
        </g>
        <g stroke="currentColor" opacity="0.62">
          <path
            v-for="(path, index) in contourPaths.filter((item) => !item.index)"
            :key="`c-${index}`"
            :d="path.d"
            stroke-width="0.5"
          />
        </g>
        <g stroke="currentColor" opacity="0.9">
          <path
            v-for="(path, index) in contourPaths.filter((item) => item.index)"
            :key="`i-${index}`"
            :d="path.d"
            stroke-width="0.85"
          />
        </g>
        <!-- 鞍部与山脊：给两条主等高线加短齿，读起来像地形图而不是同心圆 -->
        <g stroke="currentColor" stroke-width="0.55" opacity="0.6">
          <path d="M99 50l1.5-3M105 53l1.8-2.6M111 57l2-2.2M94 47l1-3.2" />
          <path d="M63 83l2.2 1.6M68 87l2.6 1.4M73 90l2.8 1.1" />
        </g>
        <!-- 洼地：短齿指向内部 -->
        <g stroke="currentColor" stroke-width="0.55" opacity="0.65">
          <path d="M38 74v3M43 72v3M47 75v3M36 79h3M48 81h3M40 85v-3M46 87v-3M51 82l2-2" />
        </g>
        <g style="fill: var(--color-ink-subtle); font-family: var(--font-mono)" font-size="3.1">
          <text x="58" y="36">128</text>
          <text x="126" y="48">84</text>
          <text x="86" y="92">56</text>
          <text x="26" y="66">40</text>
          <text x="148" y="92">32</text>
        </g>
        <path
          d="M158 18C150 29 147 36 138 41C126 48 121 56 112 61C102 68 90 66 82 60C79 58 77 55 76 52.5"
          style="stroke: var(--color-accent)"
          stroke-width="1.1"
          stroke-dasharray="3 2"
          marker-end="url(#contour-search-arrow)"
        />
        <g style="fill: var(--color-accent)">
          <circle cx="146" cy="29" r="1.1" />
          <circle cx="136" cy="40" r="1.1" />
          <circle cx="121" cy="52" r="1.1" />
          <circle cx="108" cy="61" r="1.1" />
        </g>
        <g style="fill: var(--color-ink); stroke: var(--color-ink)" stroke-width="0.8">
          <path d="M69 50h7M72.5 46.5v7" />
          <circle cx="72.5" cy="50" r="1.5" fill="var(--color-ink)" stroke="none" />
          <circle cx="124" cy="58" r="1.5" fill="none" />
          <circle cx="124" cy="58" r="0.7" fill="var(--color-ink)" stroke="none" />
        </g>
        <g style="fill: var(--color-ink-subtle); font-family: var(--font-mono)" font-size="2.9">
          <text x="18" y="112">Δh 0.10</text>
          <text x="146" y="112">1 : 500</text>
        </g>
        <g stroke="currentColor" stroke-width="0.6" opacity="0.5">
          <path d="M150 62h16M158 54v16" />
        </g>
      </svg>

      <svg
        v-else
        viewBox="0 0 180 120"
        class="h-full w-full text-ink-muted"
        fill="none"
        aria-hidden="true"
      >
        <g stroke="currentColor" stroke-width="0.5" opacity="0.3">
          <path d="M18 12h144v96H18z" />
          <path d="M18 36h144M18 60h144M18 84h144M42 12v96M66 12v96M90 12v96M114 12v96M138 12v96" />
        </g>
        <g stroke="currentColor" stroke-width="1" opacity="0.9">
          <path d="M24 88c10-26 18 6 28-18s16 4 24-8 14-2 22-14 18 2 26-10 16-4 20-14" />
          <path d="M28 100c8-10 16-2 22-8s12 2 18-4 14 0 20-6 12-2 18-8 14 0 20-6" stroke-dasharray="3 3" opacity="0.6" />
        </g>
        <g fill="currentColor" opacity="0.8">
          <circle cx="52" cy="70" r="2" />
          <circle cx="76" cy="62" r="2" />
          <circle cx="100" cy="54" r="2" />
          <circle cx="124" cy="46" r="2" />
          <circle cx="148" cy="38" r="2" />
        </g>
        <g stroke="currentColor" stroke-width="0.6" opacity="0.5">
          <path d="M28 20h34M28 20v14" />
          <path d="M124 96h24M124 96v8" />
          <path d="M138 94l6 6M144 94l-6 6" />
        </g>
      </svg>
    </div>

    <figcaption class="flex items-baseline justify-between gap-2 border-t border-line/80 px-2.5 py-1.5">
      <span class="plate-label font-mono text-[8px] tracking-[0.14em] text-ink-muted uppercase">{{ label }}</span>
      <span class="plate-meta num text-[8px] text-ink-subtle">{{ meta }}</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.specimen {
  backdrop-filter: blur(2px);
}

.tint-cluster {
  background: color-mix(in srgb, var(--color-cat-cluster) 10%, var(--color-paper));
}

.tint-butterfly {
  background: color-mix(in srgb, var(--color-cat-pred) 10%, var(--color-paper));
}

.tint-contour {
  background: color-mix(in srgb, var(--color-equiv) 12%, var(--color-paper));
}

.tint-notes {
  background: color-mix(in srgb, var(--color-paper-2) 80%, var(--color-paper));
}

@media (max-width: 520px) {
  .plate-label {
    overflow: hidden;
    font-size: 7px;
    letter-spacing: 0.08em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .plate-meta {
    display: none;
  }
}
</style>
