import { createRouter, createWebHashHistory } from 'vue-router'

const router = createRouter({
  // hash 模式：单文件 HTML 用 file:// 打开时也能正常路由
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: () => import('@/views/HomeView.vue') },
    { path: '/data', name: 'data', component: () => import('@/views/DataView.vue') },
    { path: '/goal', name: 'goal', component: () => import('@/views/GoalView.vue') },
    { path: '/models', name: 'models', component: () => import('@/views/ModelsView.vue') },
    { path: '/verdict', name: 'verdict', component: () => import('@/views/VerdictView.vue') },
    { path: '/export', name: 'export', component: () => import('@/views/ExportView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

export default router

router.afterEach((to, from) => {
  if (!from.name || to.name === from.name) return
  // 路由切换后把焦点移到主内容，读屏用户才能知道页面已经变了
  requestAnimationFrame(() => {
    document.getElementById('main')?.focus({ preventScroll: true })
  })
})
