<script setup lang="ts">
import type { SpecimenKind } from './specimen'

const props = defineProps<{
  kind: SpecimenKind
  label: string
  meta: string
}>()

const tintClass = `tint-${props.kind}`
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
        <g stroke="currentColor" stroke-width="0.55" opacity="0.25">
          <path d="M14 100h152M14 14v86" />
          <path d="M14 28h-3M14 52h-3M14 76h-3M40 100v3M70 100v3M100 100v3M130 100v3M160 100v3" />
        </g>
        <g stroke="currentColor" stroke-width="0.8" opacity="0.85">
          <path d="M20 66c0-26 24-46 58-46 32 0 58 16 64 38 6 20-8 38-32 45-26 8-56 5-74-8-13-9-16-22-16-29Z" />
          <path d="M32 66c0-20 19-36 46-36 26 0 47 12 52 29 5 16-6 30-25 36-21 6-45 4-60-6-10-7-13-17-13-23Z" />
          <path d="M44 66c0-15 14-27 35-27 20 0 36 9 40 21 4 12-5 23-20 27-16 5-34 3-45-5-7-5-10-12-10-16Z" />
          <path d="M56 66c0-10 10-18 24-18 14 0 24 6 27 14 3 8-3 15-13 18-10 3-22 2-29-3-5-3-7-8-9-11Z" />
          <path d="M68 66c0-6 6-10 13-10 8 0 13 3 15 8 1 5-2 9-7 11-6 2-12 1-16-2-3-2-5-4-5-7Z" />
        </g>
        <g stroke="currentColor" stroke-width="0.75" opacity="0.7">
          <ellipse cx="132" cy="38" rx="16" ry="10" />
          <ellipse cx="132" cy="38" rx="10" ry="6" />
          <ellipse cx="132" cy="38" rx="5" ry="3" />
          <path d="M98 52c10-6 16-10 22-10" stroke-dasharray="1.5 3" />
          <path d="M94 74c9 2 17 2 25-2" stroke-dasharray="1.5 3" />
        </g>
        <path
          d="M156 16C142 24 150 38 134 44c-16 6-34 0-42 12-8 12 6 22 18 30"
          style="stroke: var(--color-accent)"
          stroke-width="1.1"
          stroke-dasharray="3 2"
        />
        <circle cx="110" cy="86" r="2.2" style="fill: var(--color-accent)" />
        <g style="stroke: var(--color-accent)" stroke-width="1">
          <path d="M110 86l-4 1M110 86l1-4" />
        </g>
        <g style="fill: var(--color-ink); stroke: var(--color-ink)" stroke-width="0.9">
          <path d="M76 64h8M80 60v8" />
          <circle cx="80" cy="64" r="1.8" fill="var(--color-ink)" stroke="none" />
        </g>
        <g style="fill: var(--color-ink-subtle); font-family: var(--font-mono)" font-size="3.4">
          <text x="22" y="60">8.0</text>
          <text x="34" y="44">4.0</text>
          <text x="46" y="34">1.0</text>
          <text x="94" y="24">0.0</text>
          <text x="140" y="28">−2.0</text>
          <text x="126" y="52">−4.0</text>
        </g>
        <g stroke="currentColor" stroke-width="0.6" opacity="0.5">
          <path d="M150 62h16M158 54v16" />
          <path d="M20 100h24M20 96v8" />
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
      <span class="font-mono text-[8px] tracking-[0.14em] text-ink-muted uppercase">{{ label }}</span>
      <span class="num text-[8px] text-ink-subtle">{{ meta }}</span>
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
</style>
