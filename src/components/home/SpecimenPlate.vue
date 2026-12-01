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
        v-if="kind === 'moon'"
        viewBox="0 0 180 120"
        class="h-full w-full text-ink-muted"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <clipPath id="specimen-moon-clip">
            <circle cx="0" cy="0" r="15" />
          </clipPath>
        </defs>
        <g stroke="currentColor" stroke-width="0.7" opacity="0.55">
          <path d="M10 98h160" />
          <path d="M10 94v8M46 94v8M82 94v8M118 94v8M154 94v8" />
        </g>
        <g transform="translate(30 30)">
          <circle cx="0" cy="0" r="15" stroke="currentColor" stroke-width="0.9" />
        </g>
        <g transform="translate(66 30)">
          <circle cx="0" cy="0" r="15" stroke="currentColor" stroke-width="0.9" />
          <g clip-path="url(#specimen-moon-clip)">
            <circle cx="7" cy="0" r="15" fill="currentColor" opacity="0.8" />
          </g>
        </g>
        <g transform="translate(102 30)">
          <circle cx="0" cy="0" r="15" stroke="currentColor" stroke-width="0.9" />
          <g clip-path="url(#specimen-moon-clip)">
            <circle cx="15" cy="0" r="15" fill="currentColor" opacity="0.8" />
          </g>
        </g>
        <g transform="translate(138 30)">
          <circle cx="0" cy="0" r="15" fill="currentColor" opacity="0.8" />
        </g>
        <g transform="translate(48 64)">
          <circle cx="0" cy="0" r="15" stroke="currentColor" stroke-width="0.9" />
          <g clip-path="url(#specimen-moon-clip)">
            <circle cx="5" cy="0" r="15" fill="currentColor" opacity="0.8" />
          </g>
        </g>
        <g transform="translate(84 64)">
          <circle cx="0" cy="0" r="15" stroke="currentColor" stroke-width="0.9" />
          <g clip-path="url(#specimen-moon-clip)">
            <circle cx="10" cy="0" r="15" fill="currentColor" opacity="0.8" />
          </g>
        </g>
        <g transform="translate(120 64)">
          <circle cx="0" cy="0" r="15" stroke="currentColor" stroke-width="0.9" />
          <g clip-path="url(#specimen-moon-clip)">
            <circle cx="-7" cy="0" r="15" fill="currentColor" opacity="0.8" />
          </g>
        </g>
        <g stroke="currentColor" stroke-width="0.7" opacity="0.4">
          <path d="M156 30h14M163 23v14" />
          <path d="M14 64h-4M12 62v4" />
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
        <g stroke="currentColor" stroke-width="0.8" opacity="0.85">
          <ellipse cx="88" cy="60" rx="70" ry="40" />
          <ellipse cx="88" cy="60" rx="56" ry="31" />
          <ellipse cx="86" cy="59" rx="43" ry="23" />
          <ellipse cx="84" cy="58" rx="31" ry="16" />
          <ellipse cx="82" cy="57" rx="20" ry="10" />
          <ellipse cx="80" cy="56" rx="10" ry="5" />
        </g>
        <g stroke="currentColor" stroke-width="0.7" opacity="0.4">
          <path d="M14 60h152M88 8v104" stroke-dasharray="3 5" />
          <path d="M76 52l8 8M84 52l-8 8" />
          <path d="M20 100h24M20 96v8" />
        </g>
        <circle cx="80" cy="56" r="2" fill="currentColor" />
        <g stroke="currentColor" stroke-width="0.7" opacity="0.5">
          <path d="M120 24h18M129 24v18" />
          <path d="M144 78l10-10" />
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

.tint-moon {
  background: color-mix(in srgb, var(--color-brand) 9%, var(--color-paper));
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
