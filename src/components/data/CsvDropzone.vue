<script setup lang="ts">
import { ref } from 'vue'
import { useDataStore } from '@/stores/data'

const store = useDataStore()
const dragging = ref(false)
const input = ref<HTMLInputElement | null>(null)

async function readFile(file: File): Promise<void> {
  const buffer = await file.arrayBuffer()
  store.loadBytes(new Uint8Array(buffer), file.name)
}

function onPick(event: Event): void {
  const files = (event.target as HTMLInputElement).files
  const file = files?.[0]
  if (file) void readFile(file)
  if (input.value) input.value.value = ''
}

function onDrop(event: DragEvent): void {
  event.preventDefault()
  dragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) void readFile(file)
}
</script>

<template>
  <div
    class="rounded border border-dashed px-6 py-10 text-center transition-colors duration-150"
    :class="dragging ? 'border-brand bg-brand-soft' : 'border-line-strong bg-paper-2'"
    @dragover.prevent="dragging = true"
    @dragleave.prevent="dragging = false"
    @drop="onDrop"
  >
    <p class="text-sm text-ink">把 CSV 拖到这里，或者</p>
    <button
      type="button"
      class="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded bg-brand px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-hover"
      @click="input?.click()"
    >
      选择文件
    </button>
    <input
      ref="input"
      type="file"
      accept=".csv,.txt,text/csv"
      tabindex="-1"
      class="sr-only"
      @change="onPick"
    />
    <p class="mt-3 text-xs text-ink-subtle">支持 UTF-8 / GBK；上限 20,000 行、30 列、10 MB</p>
  </div>
</template>
