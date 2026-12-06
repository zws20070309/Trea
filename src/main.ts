import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { reveal } from './directives/reveal'
import { slideIn } from './directives/slide-in'
import { tilt } from './directives/tilt'
import { scrollFx } from './directives/scroll-fx'
import router from './router'
import './styles/main.css'

// 静态托管无法下发 X-Frame-Options 时，仍阻止页面被跨源 iframe 嵌套。
// 若上层窗口不可访问（跨源），直接隐藏文档，避免点击劫持界面被展示。
// 本地开发预览可能被工具嵌在 iframe 里，localhost 不受影响。
const embedded = window.top !== window.self
const localPreview = ['localhost', '127.0.0.1'].includes(window.location.hostname)
if (embedded && !localPreview) {
  try {
    window.top!.location.href = window.self.location.href
  } catch {
    document.documentElement.style.display = 'none'
  }
}

createApp(App)
  .use(createPinia())
  .use(router)
  .directive('reveal', reveal)
  .directive('slide-in', slideIn)
  .directive('tilt', tilt)
  .directive('scroll-fx', scrollFx)
  .mount('#app')
