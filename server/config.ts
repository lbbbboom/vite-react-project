export type AppMode = 'demo' | 'embedded' | 'standalone'

export interface BuildSettings {
  mode: AppMode
  apiPath: string
  clientId: string
}

export function buildSettings(env: Record<string, string | undefined>): BuildSettings {
  const mode = env.VITE_APP_MODE
  if (mode !== 'demo' && mode !== 'embedded' && mode !== 'standalone') {
    throw new Error('VITE_APP_MODE must be demo, embedded or standalone')
  }
  const apiPath = (env.VITE_BASE_URL ?? '/api').replace(/\/+$/, '')
  if (!/^\/(?:[\w-]+\/)*[\w-]+$/.test(apiPath) || /^\/(auth|assets)(\/|$)/.test(apiPath)) {
    throw new Error('VITE_BASE_URL must be a same-origin API path, for example /api')
  }
  const clientId = mode === 'embedded' ? env.VITE_SHOPIFY_API_KEY?.trim() ?? '' : ''
  if (mode === 'embedded' && !/^[a-zA-Z0-9_-]+$/.test(clientId)) {
    throw new Error('Embedded mode requires the public client ID in VITE_SHOPIFY_API_KEY')
  }
  return { mode, apiPath, clientId }
}
