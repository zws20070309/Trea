/**
 * InkRidges 是从 21st.dev 移植的纯 JS 组件（绘制逻辑与 shader 逐字保留），
 * 这里补一份模块声明，让它在严格 TS 项目里可以按组件导入。
 */
declare module '@/components/about/InkRidges.vue' {
  import type { DefineComponent } from 'vue'

  const InkRidges: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default InkRidges
}
