import { createRouter, createWebHashHistory } from 'vue-router'

const router = createRouter({
  // hash 模式：单文件 HTML 用 file:// 打开时也能正常路由
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: () => import('@/views/HomeView.vue'), meta: { title: '数学建模算法图鉴' } },
    {
      path: '/algorithms',
      name: 'algorithms',
      component: () => import('@/views/AlgorithmsView.vue'),
      meta: { title: '算法图鉴' },
    },
    {
      path: '/algorithms/:id',
      name: 'algorithm',
      component: () => import('@/views/AlgorithmDetailView.vue'),
      meta: { title: '算法详情' },
    },
    { path: '/paths', name: 'paths', component: () => import('@/views/PathsView.vue'), meta: { title: '学习路径' } },
    { path: '/about', name: 'about', component: () => import('@/views/AboutView.vue'), meta: { title: '关于作品' } },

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
      meta: { lab: true, title: '算法对比 · 对比实验室' },
    },
    {
      path: '/lab/data',
      name: 'lab-data',
      component: () => import('@/views/DataView.vue'),
      meta: { lab: true, title: '数据 · 对比实验室' },
    },
    {
      path: '/lab/goal',
      name: 'lab-goal',
      component: () => import('@/views/GoalView.vue'),
      meta: { lab: true, title: '目标 · 对比实验室' },
    },
    {
      path: '/lab/models',
      name: 'lab-models',
      component: () => import('@/views/ModelsView.vue'),
      meta: { lab: true, title: '模型 · 对比实验室' },
    },
    {
      path: '/lab/verdict',
      name: 'lab-verdict',
      component: () => import('@/views/VerdictView.vue'),
      meta: { lab: true, title: '结论 · 对比实验室' },
    },
    {
      path: '/lab/export',
      name: 'lab-export',
      component: () => import('@/views/ExportView.vue'),
      meta: { lab: true, title: '导出 · 对比实验室' },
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
    // 从详情返回图鉴时由页面自己恢复滚动位置（restore=1），路由不要再把页面拉回顶部
    if (to.query.restore) return false
    if (to.hash) return { el: to.hash, top: 84, behavior: 'smooth' }
    if (to.path === from.path) return false
    return { top: 0 }
  },
})

export default router

router.afterEach((to, from) => {
  // 标签页标题跟着路由走：收藏、后退与读屏都靠它区分页面
  const title = (to.meta as { title?: string }).title
  document.title = title ? `${title} · 白箱` : '白箱 · 数学建模算法图鉴'

  if (!from.name || to.name === from.name) return
  // 路由切换后把焦点移到主内容，读屏用户才能知道页面已经变了
  requestAnimationFrame(() => {
    document.getElementById('main')?.focus({ preventScroll: true })
  })
})
