import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    vue(),
    tailwindcss(),
    ...(mode === 'single' ? [viteSingleFile()] : []),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    emptyOutDir: true,
    // 单文件产物需要把 KaTeX 字体与关于页截图一起内联，断网双击打开时公式与图片都不缺：
    // src/assets/about 下的过程图与致谢图都在 3MB 以内，单文件模式全部转成 base64；
    // 普通构建仍按 4KB 阈值输出独立文件，线上继续保留 /about/shots 原图路径。
    assetsInlineLimit: mode === 'single' ? 3 * 1024 * 1024 : 4096,
  },
}))
