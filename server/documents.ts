import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Request, Response } from 'express'
import { RequestError, shopDomain, tokenShop } from './shopify.ts'
import type { ShopifySdk } from './shopify.ts'

export function isDocumentRequest(req: Request) {
  return (req.method === 'GET' || req.method === 'HEAD') &&
    (req.path === '/' || req.path.endsWith('.html') || Boolean(req.get('Accept')?.includes('text/html')))
}

export async function signedShop(sdk: ShopifySdk, params: URLSearchParams) {
  try {
    if (new Set(params.keys()).size !== params.size || !await sdk.utils.validateHmac(params)) {
      throw new Error('Invalid launch')
    }
    return shopDomain(params.get('shop'))
  } catch {
    throw new RequestError(401, '应用启动链接已失效，请从 Shopify 后台重新打开。')
  }
}

// This proof selects a framing policy after a reload. No API accepts it as a credential.
function frameProof(sdk: ShopifySdk, shop: string) {
  return createHmac('sha256', sdk.config.apiSecretKey).update('spa-frame\n' + shop).digest('hex')
}

export async function embeddedDocument(req: Request, res: Response, sdk: ShopifySdk, origin: string) {
  const url = new URL(origin)
  url.pathname = req.path
  const input = new URL(req.originalUrl, origin).searchParams
  const proof = input.get('frame')
  if (!input.has('hmac') && !input.has('id_token') && proof && /^[a-f0-9]{64}$/.test(proof)) {
    const shop = shopDomain(input.get('shop'))
    if (timingSafeEqual(Buffer.from(frameProof(sdk, shop)), Buffer.from(proof))) {
      res.set('Content-Security-Policy', 'frame-ancestors https://' + shop + ' https://admin.shopify.com')
      return
    }
  }

  let shop: string
  if (input.has('hmac')) shop = await signedShop(sdk, input)
  else if (input.has('id_token')) shop = await tokenShop(sdk, input.get('id_token')!)
  else throw new RequestError(401, '请从 Shopify 后台的应用菜单打开本应用。')

  // Keep routing filters and App Bridge context, removing launch credentials from the address.
  for (const [key, value] of input) {
    if (!['id_token', 'hmac', 'timestamp', 'session', 'code', 'state', 'signature', 'frame'].includes(key)) {
      url.searchParams.append(key, value)
    }
  }
  url.searchParams.set('shop', shop)
  url.searchParams.set('frame', frameProof(sdk, shop))
  res.redirect(302, url.href)
}
