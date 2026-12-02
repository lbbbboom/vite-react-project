import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import { createBackend } from './server/app.ts'
import { buildSettings } from './server/config.ts'
import type { BuildSettings } from './server/config.ts'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_', 'SHOPIFY_'])
  const settings = buildSettings(env)
  return {
    devtools: settings.mode === 'demo' ? { apply: 'serve' } : false,
    server: { allowedHosts: env.SHOPIFY_APP_URL ? [new URL(env.SHOPIFY_APP_URL).hostname] : [] },
    plugins: [react(), {
      name: 'shopify-spa',
      transformIndexHtml: {
        order: 'post',
        handler() {
          if (settings.mode !== 'embedded') return []
          return [
            { tag: 'meta', attrs: { name: 'shopify-api-key', content: settings.clientId }, injectTo: 'head-prepend' },
            { tag: 'script', attrs: { src: 'https://cdn.shopify.com/shopifycloud/app-bridge.js' }, injectTo: 'head-prepend' },
          ]
        },
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: '.spa-config.json', source: JSON.stringify(settings) })
      },
      configureServer(server) {
        server.middlewares.use(createBackend(settings, env, path.resolve('public')))
      },
      configurePreviewServer(server) {
        const dist = path.resolve(server.config.build.outDir)
        const built: BuildSettings = JSON.parse(readFileSync(path.join(dist, '.spa-config.json'), 'utf8'))
        server.middlewares.use(createBackend(built, env, dist))
      },
    }],
  }
})
