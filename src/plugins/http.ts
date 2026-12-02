import { appConfig } from '../config'
import { joinUrl } from '../utils/joinUrl'

export class HttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function identityToken(signal: AbortSignal) {
  if (typeof window.shopify?.idToken !== 'function') {
    throw new HttpError(401, '无法连接 App Bridge，请从 Shopify 后台打开应用。')
  }
  const stopped = () => rejectAbort(signal.reason)
  let rejectAbort: (reason: unknown) => void
  const aborted = new Promise<never>((_resolve, reject) => { rejectAbort = reject })
  signal.addEventListener('abort', stopped, { once: true })
  try {
    signal.throwIfAborted()
    const token = await Promise.race([window.shopify.idToken(), aborted])
    if (!token?.trim()) throw new Error('Missing ID token')
    return token
  } catch {
    signal.throwIfAborted()
    throw new HttpError(401, '未取得 Shopify 身份凭据，请重新打开应用。')
  } finally {
    signal.removeEventListener('abort', stopped)
  }
}

export async function requestJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = joinUrl(appConfig.apiBaseUrl, path)
  const timeout = AbortSignal.timeout(15000)
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  // Free ngrok endpoints serve a browser interstitial to API requests without this client header.
  if (/\.ngrok-free\.(app|dev)$/.test(location.hostname)) headers.set('ngrok-skip-browser-warning', '1')
  if (appConfig.appMode === 'embedded') headers.set('Authorization', 'Bearer ' + await identityToken(signal))
  signal.throwIfAborted()
  const response = await fetch(url, {
    ...options, signal, headers, redirect: 'error', mode: 'same-origin',
    credentials: appConfig.appMode === 'standalone' ? 'same-origin' : 'omit',
  })
  const json = response.headers.get('content-type')?.includes('application/json')
  if (!response.ok) {
    const body = json ? await response.json().catch(() => null) : null
    throw new HttpError(response.status, typeof body?.message === 'string' ? body.message : '请求失败（' + response.status + '）。')
  }
  if (!json) throw new Error('接口未返回 JSON，请检查 API 路径和代理规则。')
  return response.json()
}
