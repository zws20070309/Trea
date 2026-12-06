<script setup lang="ts">
import { computed } from 'vue'
import FormulaBlock from './FormulaBlock.vue'

const props = defineProps<{ text: string }>()

interface Part {
  type: 'text' | 'math'
  value: string
}

/** 用 $...$ 包住需要行内排版的部分，其余文本按原样输出 */
const parts = computed<Part[]>(() => {
  const result: Part[] = []
  const pattern = /\$([^$]+)\$/g
  let last = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(props.text)) !== null) {
    if (match.index > last) {
      result.push({ type: 'text', value: props.text.slice(last, match.index) })
    }
    result.push({ type: 'math', value: match[1]! })
    last = match.index + match[0].length
  }
  if (last < props.text.length) {
    result.push({ type: 'text', value: props.text.slice(last) })
  }
  return result
})
</script>

<template>
  <span>
    <template v-for="(part, index) in parts" :key="index">
      <FormulaBlock v-if="part.type === 'math'" :latex="part.value" :display="false" />
      <template v-else>{{ part.value }}</template>
    </template>
  </span>
</template>
