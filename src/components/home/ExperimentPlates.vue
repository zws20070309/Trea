<script setup lang="ts">
interface Plate {
  id: string
  meta: string
  question: string
  note: string
  to: string
  cta: string
}

const plates: Plate[] = [
  {
    id: 'aco',
    meta: '实验 02 · 蚁群 · 约 60 秒',
    question: '第一代领先，第七代呢？',
    note: '同一张地图，两条只差一个路口的路线。信息素会把这点差距放大，还是抹平？',
    to: '/algorithms/aco',
    cta: '打开蚁群实验',
  },
  {
    id: 'topsis',
    meta: '实验 03 · 评价 · 约 45 秒',
    question: '环保权重多两个百分点，谁排第一？',
    note: '六家供应商的两条排序轨迹在中段交叉。权重只挪一点，名次就可能换人。',
    to: '/algorithms/topsis',
    cta: '打开 TOPSIS 实验',
  },
  {
    id: 'kmeans',
    meta: '实验 04 · 聚类 · 约 45 秒',
    question: '分数更高，少算了哪几朵花？',
    note: '同一批样本换成另外两个指标，两张散点图对齐着看，分群边界会挪动。',
    to: '/algorithms/kmeans',
    cta: '打开 K-means 实验',
  },
]
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-3">
    <RouterLink
      v-for="plate in plates"
      :key="plate.id"
      :to="plate.to"
      class="group flex flex-col border border-line bg-paper p-4 transition-colors duration-150 hover:border-brand"
    >
      <div class="flex items-baseline justify-between gap-2">
        <p class="text-[10px] tracking-[0.14em] text-ink-subtle uppercase">{{ plate.meta }}</p>
        <span class="text-[10px] text-ink-subtle">示意插图</span>
      </div>

      <div class="mt-3 border border-line bg-paper-2 p-2">
        <svg
          v-if="plate.id === 'aco'"
          viewBox="0 0 320 180"
          class="block h-auto w-full"
          aria-hidden="true"
        >
          <g>
            <line x1="10" y1="16" x2="34" y2="16" stroke="var(--color-s1)" stroke-width="2" />
            <text x="40" y="20" font-size="11" fill="var(--color-ink-subtle)">第 1 代</text>
            <line
              x1="94"
              y1="16"
              x2="118"
              y2="16"
              stroke="var(--color-s2)"
              stroke-width="2"
              stroke-dasharray="7 4"
            />
            <text x="124" y="20" font-size="11" fill="var(--color-ink-subtle)">第 7 代</text>
          </g>
          <polyline
            points="28,140 72,72 150,40 238,52 272,132 210,150 120,120 28,140"
            fill="none"
            stroke="var(--color-s1)"
            stroke-width="2"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
          <polyline
            points="28,140 72,72 120,120 150,40 238,52 272,132 210,150 28,140"
            fill="none"
            stroke="var(--color-s2)"
            stroke-width="2"
            stroke-dasharray="7 4"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
          <g fill="var(--color-ink)">
            <circle cx="28" cy="140" r="3.4" />
            <circle cx="72" cy="72" r="3.4" />
            <circle cx="120" cy="120" r="3.4" />
            <circle cx="150" cy="40" r="3.4" />
            <circle cx="238" cy="52" r="3.4" />
            <circle cx="272" cy="132" r="3.4" />
            <circle cx="210" cy="150" r="3.4" />
          </g>
          <circle
            cx="120"
            cy="120"
            r="11"
            fill="none"
            stroke="var(--color-brand)"
            stroke-width="1.4"
            stroke-dasharray="3 3"
          />
          <circle
            cx="28"
            cy="140"
            r="5.4"
            fill="var(--color-paper)"
            stroke="var(--color-ink)"
            stroke-width="1.6"
          />
          <text x="12" y="168" font-size="11" fill="var(--color-ink-subtle)">起点相同，只差一个路口</text>
        </svg>

        <svg
          v-else-if="plate.id === 'topsis'"
          viewBox="0 0 320 180"
          class="block h-auto w-full"
          aria-hidden="true"
        >
          <g>
            <line x1="10" y1="16" x2="34" y2="16" stroke="var(--color-s1)" stroke-width="2" />
            <text x="40" y="20" font-size="11" fill="var(--color-ink-subtle)">原权重</text>
            <line
              x1="94"
              y1="16"
              x2="118"
              y2="16"
              stroke="var(--color-s2)"
              stroke-width="2"
              stroke-dasharray="7 4"
            />
            <text x="124" y="20" font-size="11" fill="var(--color-ink-subtle)">环保 +2%</text>
          </g>
          <line x1="34" y1="34" x2="34" y2="140" stroke="var(--color-line-strong)" stroke-width="1" />
          <line x1="34" y1="140" x2="300" y2="140" stroke="var(--color-line-strong)" stroke-width="1" />
          <text x="8" y="42" font-size="10" fill="var(--color-ink-subtle)">第 1</text>
          <text x="8" y="136" font-size="10" fill="var(--color-ink-subtle)">第 6</text>
          <polyline
            points="48,44 96,58 144,80 192,96 240,80 288,58"
            fill="none"
            stroke="var(--color-s1)"
            stroke-width="2"
            stroke-linejoin="round"
          />
          <polyline
            points="48,58 96,70 144,84 192,74 240,96 288,112"
            fill="none"
            stroke="var(--color-s2)"
            stroke-width="2"
            stroke-dasharray="7 4"
            stroke-linejoin="round"
          />
          <g fill="var(--color-ink)">
            <circle cx="48" cy="44" r="2.8" />
            <circle cx="96" cy="58" r="2.8" />
            <circle cx="144" cy="80" r="2.8" />
            <circle cx="192" cy="96" r="2.8" />
            <circle cx="240" cy="80" r="2.8" />
            <circle cx="288" cy="58" r="2.8" />
            <circle cx="48" cy="58" r="2.8" />
            <circle cx="96" cy="70" r="2.8" />
            <circle cx="144" cy="84" r="2.8" />
            <circle cx="192" cy="74" r="2.8" />
            <circle cx="240" cy="96" r="2.8" />
            <circle cx="288" cy="112" r="2.8" />
          </g>
          <circle
            cx="192"
            cy="85"
            r="13"
            fill="none"
            stroke="var(--color-brand)"
            stroke-width="1.4"
            stroke-dasharray="3 3"
          />
          <g font-size="10" fill="var(--color-ink-subtle)" text-anchor="middle">
            <text x="48" y="156">S1</text>
            <text x="96" y="156">S2</text>
            <text x="144" y="156">S3</text>
            <text x="192" y="156">S4</text>
            <text x="240" y="156">S5</text>
            <text x="288" y="156">S6</text>
          </g>
          <text x="34" y="172" font-size="11" fill="var(--color-ink-subtle)">中段交叉：权重挪 2%，名次换人</text>
        </svg>

        <svg
          v-else
          viewBox="0 0 320 180"
          class="block h-auto w-full"
          aria-hidden="true"
        >
          <g>
            <rect x="10" y="14" width="138" height="126" fill="none" stroke="var(--color-line-strong)" />
            <rect x="172" y="14" width="138" height="126" fill="none" stroke="var(--color-line-strong)" />
            <text x="10" y="158" font-size="11" fill="var(--color-ink-subtle)">指标 1 / 2</text>
            <text x="172" y="158" font-size="11" fill="var(--color-ink-subtle)">指标 3 / 4</text>
          </g>
          <g>
            <circle cx="40" cy="42" r="3.4" fill="var(--color-s1)" />
            <circle cx="58" cy="36" r="3.4" fill="var(--color-s1)" />
            <circle cx="48" cy="58" r="3.4" fill="var(--color-s1)" />
            <circle cx="72" cy="50" r="3.4" fill="var(--color-s1)" />
            <circle cx="104" cy="108" r="3.4" fill="var(--color-s2)" />
            <circle cx="120" cy="96" r="3.4" fill="var(--color-s2)" />
            <circle cx="112" cy="120" r="3.4" fill="var(--color-s2)" />
            <circle cx="90" cy="100" r="3.4" fill="var(--color-s2)" />
            <circle cx="64" cy="112" r="3.4" fill="var(--color-s3)" />
            <circle cx="48" cy="100" r="3.4" fill="var(--color-s3)" />
            <circle cx="76" cy="94" r="3.4" fill="var(--color-s3)" />
            <circle cx="58" cy="86" r="3.4" fill="var(--color-s3)" />
          </g>
          <g>
            <circle cx="202" cy="42" r="3.4" fill="var(--color-s1)" />
            <circle cx="220" cy="36" r="3.4" fill="var(--color-s1)" />
            <circle cx="210" cy="58" r="3.4" fill="var(--color-s1)" />
            <circle cx="234" cy="50" r="3.4" fill="var(--color-s1)" />
            <circle cx="266" cy="108" r="3.4" fill="var(--color-s2)" />
            <circle cx="282" cy="96" r="3.4" fill="var(--color-s2)" />
            <circle cx="274" cy="120" r="3.4" fill="var(--color-s2)" />
            <circle cx="252" cy="100" r="3.4" fill="var(--color-s2)" />
            <circle cx="226" cy="112" r="3.4" fill="var(--color-s3)" />
            <circle cx="210" cy="100" r="3.4" fill="var(--color-s3)" />
            <circle cx="238" cy="94" r="3.4" fill="var(--color-s3)" />
            <circle cx="220" cy="86" r="3.4" fill="var(--color-s3)" />
          </g>
          <g fill="var(--color-paper)" stroke="var(--color-brand)" stroke-width="1.6">
            <circle cx="252" cy="100" r="3.4" />
            <circle cx="238" cy="94" r="3.4" />
          </g>
          <path
            d="M242 104 L226 118"
            fill="none"
            stroke="var(--color-brand)"
            stroke-width="1.2"
            stroke-dasharray="3 3"
          />
          <text x="172" y="172" font-size="11" fill="var(--color-ink-subtle)">两个空心点换了组，边界随之移动</text>
        </svg>
      </div>

      <h3 class="mt-3 text-[17px] leading-snug font-semibold tracking-tight text-ink">
        {{ plate.question }}
      </h3>
      <p class="mt-1 flex-1 text-[13px] leading-relaxed text-ink-muted">{{ plate.note }}</p>
      <span class="mt-3 inline-flex items-center gap-1 text-sm text-brand">
        {{ plate.cta }}
        <span aria-hidden="true" class="transition-transform duration-150 group-hover:translate-x-0.5">→</span>
      </span>
    </RouterLink>
  </div>
</template>
