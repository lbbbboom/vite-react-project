import '@shopify/shopify-api/adapters/node'
import {
  ApiVersion, GraphqlQueryError, HttpResponseError, LogSeverity, shopifyApi,
} from '@shopify/shopify-api'
import type { BuildSettings } from './config.ts'

export class RequestError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function shopDomain(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.myshopify\.com$/i.test(value)) {
    throw new RequestError(400, '请输入完整的 myshopify.com 店铺域名。')
  }
  return value.toLowerCase()
}

export function configureShopify(settings: BuildSettings, env: NodeJS.ProcessEnv) {
  if (!env.SHOPIFY_APP_URL) throw new Error('Set SHOPIFY_APP_URL to the public HTTPS origin')
  const appUrl = new URL(env.SHOPIFY_APP_URL)
  if (appUrl.protocol !== 'https:' || appUrl.href !== appUrl.origin + '/') {
    throw new Error('SHOPIFY_APP_URL must be the public HTTPS origin')
  }
  if (settings.clientId && env.SHOPIFY_API_KEY && settings.clientId !== env.SHOPIFY_API_KEY) {
    throw new Error('The runtime client ID differs from the embedded build')
  }
  const sdk = shopifyApi({
    apiKey: settings.clientId || env.SHOPIFY_API_KEY,
    apiSecretKey: env.SHOPIFY_API_SECRET ?? '',
    hostName: appUrl.host,
    hostScheme: 'https',
    apiVersion: ApiVersion.October26,
    isEmbeddedApp: settings.mode === 'embedded',
    scopes: env.SHOPIFY_SCOPES?.split(',').map(scope => scope.trim()).filter(Boolean),
    // SDK debug/error contexts can contain OAuth parameters. Log only sanitized errors in the app.
    logger: { level: LogSeverity.Error, log: () => {} },
  })
  return { sdk, origin: appUrl.origin }
}

export type ShopifySdk = ReturnType<typeof configureShopify>['sdk']

export async function tokenShop(sdk: ShopifySdk, token: string): Promise<string> {
  try {
    const claims = await sdk.session.decodeSessionToken(token)
    const destination = new URL(claims.dest)
    const shop = shopDomain(destination.hostname)
    if (destination.href !== 'https://' + shop + '/' || claims.iss !== 'https://' + shop + '/admin' ||
        !Number.isInteger(claims.exp) || !Number.isInteger(claims.nbf) || !claims.sub) {
      throw new Error('Invalid Shopify ID token claims')
    }
    return shop
  } catch {
    throw new RequestError(401, 'Shopify 登录已失效，请从后台重新打开应用。')
  }
}

export function upstreamError(error: unknown): RequestError {
  const status = error instanceof HttpResponseError ? error.response.code : undefined
  const gqlErrors = error instanceof GraphqlQueryError ? error.body?.errors?.graphQLErrors : undefined
  const codes = Array.isArray(gqlErrors) ? gqlErrors.map(item => item?.extensions?.code) : []
  if (status === 401) return new RequestError(401, '登录已失效，请重新登录。')
  if (status === 403 || codes.includes('ACCESS_DENIED')) return new RequestError(403, '当前账户没有所需权限。')
  if (status === 429 || codes.includes('THROTTLED')) return new RequestError(429, '请求过于频繁，请稍后重试。')
  return new RequestError(502, '暂时无法读取 Shopify 店铺，请稍后重试。')
}
