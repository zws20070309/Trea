import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { reveal } from './directives/reveal'
import router from './router'
import './styles/main.css'

createApp(App).use(createPinia()).use(router).directive('reveal', reveal).mount('#app')
