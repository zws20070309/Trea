<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

interface NavChapter {
  id: string
  index: string
  title: string
}

const props = defineProps<{
  chapters: NavChapter[]
  /** 首屏高度，滚动超过这个距离后索引才吸顶出现 */
  threshold?: number
}>()

const current = ref(props.chapters[0]?.id ?? '')
const stuck = ref(false)

let observer: IntersectionObserver | null = null

function onScroll(): void {
  // 顶栏高度约 69px，这里取一个略大的值，确保索引条不会被顶栏压住
  stuck.value = window.scrollY > (props.threshold ?? 420)
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()

  observer = new IntersectionObserver(
    (entries) => {
      // 只有位于视口中段的章节才算「当前章」，避免相邻章节同时命中
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)
      if (visible[0]) current.value = visible[0].target.id
    },
    { rootMargin: '-45% 0px -50% 0px', threshold: [0, 0.25, 0.5, 1] },
  )

  for (const chapter of props.chapters) {
    const el = document.getElementById(chapter.id)
    if (el) observer.observe(el)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  observer?.disconnect()
})

function jump(id: string): void {
  const el = document.getElementById(id)
  if (!el) return
  // 顶栏 69px + 索引条 42px + 8px 呼吸位：标题不要被吸顶条压住
  const top = el.getBoundingClientRect().top + window.scrollY - 119
  window.scrollTo({ top, behavior: 'smooth' })
  current.value = id
}
</script>

<template>
  <nav
    class="lsn"
    :class="{ 'is-stuck': stuck }"
    aria-label="课程章节"
  >
    <ol class="lsn-list">
      <li v-for="chapter in chapters" :key="chapter.id" class="lsn-item">
        <button
          type="button"
          class="lsn-btn"
          :class="{ 'is-current': current === chapter.id }"
          :aria-current="current === chapter.id ? 'location' : undefined"
          :aria-label="`${chapter.index} ${chapter.title}`"
          @click="jump(chapter.id)"
        >
          <span class="lsn-index num">{{ chapter.index }}</span>
          <span class="lsn-title">{{ chapter.title }}</span>
        </button>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.lsn {
  position: sticky;
  top: var(--nav-top, 69px);
  z-index: 20;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-paper);
  /* 首屏不显示，滚动离开首屏后再出现 */
  opacity: 0;
  transform: translateY(-8px);
  pointer-events: none;
  transition:
    opacity 200ms cubic-bezier(0.2, 0.8, 0.2, 1),
    transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.lsn.is-stuck {
  opacity: 1;
  transform: none;
  pointer-events: auto;
}

.lsn-list {
  display: flex;
  gap: 2px;
  margin: 0;
  padding: 0 5px;
  list-style: none;
  overflow-x: auto;
  scrollbar-width: none;
}

.lsn-list::-webkit-scrollbar {
  display: none;
}

.lsn-item {
  flex: 0 0 auto;
}

.lsn-btn {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  padding: 10px 12px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--color-ink-subtle);
  font-size: 12px;
  transition:
    color 150ms ease,
    border-color 150ms ease;
}

.lsn-btn:hover {
  color: var(--color-ink);
}

.lsn-index {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--color-ink-subtle);
}

.lsn-title {
  white-space: nowrap;
}

/* 当前章用朱砂红，与页面语义色一致，不用品牌蓝 */
.lsn-btn.is-current {
  color: var(--color-proof);
  border-bottom-color: var(--color-proof);
}

.lsn-btn.is-current .lsn-index {
  color: var(--color-proof);
}

/* 1080px 以下收起长标题：6 个章节标题并排会撑到 1000px 以上，
   横向滚动条会浮在下方内容上，只留编号更稳，按钮仍带完整 aria-label。 */
@media (max-width: 1080px) {
  .lsn-title {
    display: none;
  }

  .lsn-btn {
    padding: 10px 9px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .lsn {
    transition: none;
    opacity: 1;
    transform: none;
  }
}
</style>
