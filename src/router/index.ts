import { createRouter, createWebHashHistory } from 'vue-router'

const router = createRouter({
  // hash 模式：单文件 HTML 用 file:// 打开时也能正常路由
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: () => import('@/views/HomeView.vue') },
    {
      path: '/algorithms',
      name: 'algorithms',
      component: () => import('@/views/AlgorithmsView.vue'),
    },
    {
      path: '/algorithms/:id',
      name: 'algorithm',
      component: () => import('@/views/AlgorithmDetailView.vue'),
    },
    { path: '/paths', name: 'paths', component: () => import('@/views/PathsView.vue') },
    { path: '/about', name: 'about', component: () => import('@/views/AboutView.vue') },

    // 对比实验室：保留原有的五步判定链路，作为算法图鉴的拓展
    { path: '/lab', redirect: '/lab/data' },
    {
      path: '/latex',
      name: 'latex',
      component: () => import('@/views/LatexView.vue'),
      meta: { title: 'LaTeX 排版课' },
    },
    {
      path: '/lab/compare',
      name: 'lab-compare',
      component: () => import('@/views/CompareView.vue'),
      meta: { lab: true },
    },
    {
      path: '/lab/data',
      name: 'lab-data',
      component: () => import('@/views/DataView.vue'),
      meta: { lab: true },
    },
    {
      path: '/lab/goal',
      name: 'lab-goal',
      component: () => import('@/views/GoalView.vue'),
      meta: { lab: true },
    },
    {
      path: '/lab/models',
      name: 'lab-models',
      component: () => import('@/views/ModelsView.vue'),
      meta: { lab: true },
    },
    {
      path: '/lab/verdict',
      name: 'lab-verdict',
      component: () => import('@/views/VerdictView.vue'),
      meta: { lab: true },
    },
    {
      path: '/lab/export',
      name: 'lab-export',
      component: () => import('@/views/ExportView.vue'),
      meta: { lab: true },
    },

    // 旧链接保持可用
    { path: '/data', redirect: '/lab/data' },
    { path: '/goal', redirect: '/lab/goal' },
    { path: '/models', redirect: '/lab/models' },
    { path: '/verdict', redirect: '/lab/verdict' },
    { path: '/export', redirect: '/lab/export' },

    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: (to, from, savedPosition) => {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 84, behavior: 'smooth' }
    if (to.path === from.path) return false
    return { top: 0 }
  },
})

export default router

router.afterEach((to, from) => {
  if (!from.name || to.name === from.name) return
  // 路由切换后把焦点移到主内容，读屏用户才能知道页面已经变了
  requestAnimationFrame(() => {
    document.getElementById('main')?.focus({ preventScroll: true })
  })
})
