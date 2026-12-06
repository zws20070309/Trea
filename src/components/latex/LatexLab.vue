<script setup lang="ts">
import { labExperiments, type LabExperiment } from '@/data/latex/syllabus'
import AlignLab from './lab/AlignLab.vue'
import RulesLab from './lab/RulesLab.vue'
import CiteLab from './lab/CiteLab.vue'
import CompileLab from './lab/CompileLab.vue'

const byId = new Map(labExperiments.map((item) => [item.id, item]))

/** 标题、提示与回扣章节都来自数据层，交互本身在各实验组件里 */
function meta(id: LabExperiment['id']): LabExperiment {
  return byId.get(id) ?? labExperiments[0]!
}
</script>

<template>
  <section class="lab" aria-label="动手实验">
    <header class="lab-head">
      <p class="lab-kicker">
        <span class="lab-kicker-rule" aria-hidden="true" />
        Lab / 动手实验
      </p>
      <h2 class="lab-title">四个实验，把四章的要点亲手试一遍。</h2>
      <p class="lab-lede">
        前面六章讲的是规则，这里让规则动起来：点一下，看排版怎么变。每个实验回扣一章。
      </p>
    </header>

    <div class="lab-grid">
      <AlignLab index="01" :meta="meta('align')" />
      <RulesLab index="02" :meta="meta('rules')" />
      <CiteLab index="03" :meta="meta('cite')" />
      <CompileLab index="04" :meta="meta('compile')" />
    </div>
  </section>
</template>

<style scoped>
.lab {
  position: relative;
  z-index: 1;
  padding: clamp(64px, 10vh, 128px) 0 0;
  border-top: 1px solid var(--color-line);
}

.lab-head {
  max-width: 68ch;
}

.lab-kicker {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 14px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-proof);
}

.lab-kicker-rule {
  width: 22px;
  height: 1px;
  background: currentColor;
  opacity: 0.6;
}

.lab-title {
  margin: 0;
  font-size: clamp(22px, 2.8vw, 34px);
  font-weight: 600;
  line-height: 1.24;
  letter-spacing: -0.02em;
  color: var(--color-ink);
  text-wrap: balance;
}

.lab-lede {
  margin: 12px 0 0;
  font-size: clamp(14.5px, 1.15vw, 16px);
  line-height: 1.85;
  color: var(--color-ink-muted);
}

.lab-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 24px;
  margin-top: 36px;
}

@media (min-width: 1000px) {
  .lab-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 28px;
  }
}
</style>
