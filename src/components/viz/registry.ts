import { defineAsyncComponent, type Component } from 'vue'

/**
 * 算法 id → 可视化组件。目录完整性测试会检查每个算法都有对应组件。
 */
export const vizRegistry: Record<string, Component> = {
  aco: defineAsyncComponent(() => import('./AcoViz.vue')),
  sa: defineAsyncComponent(() => import('./SaViz.vue')),
}

export function vizFor(id: string): Component | null {
  return vizRegistry[id] ?? null
}
