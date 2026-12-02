import path from 'node:path'
import express from 'express'
import type { ErrorRequestHandler, Request, Response } from 'express'
import {
  BotActivityDetected, CookieNotFound, HttpResponseError, InvalidHmacError,
  InvalidJwtError, InvalidOAuthError, RequestedTokenType, SafeCompareError,
} from '@shopify/shopify-api'
import type { Session } from '@shopify/shopify-api'
import type { BuildSettings } from './config.ts'
import { embeddedDocument, isDocumentRequest, signedShop } from './documents.ts'
import { configureShopify, RequestError, shopDomain, tokenShop, upstreamError } from './shopify.ts'

export function createBackend(settings: BuildSettings, env: NodeJS.ProcessEnv, publicDir: string) {
  const app = express()
  app.disable('x-powered-by')
  app.use((_req, res, next) => {
    res.set({
      'Content-Security-Policy': "frame-ancestors 'none'",
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    })
    next()
  })

  app.get('/healthz', (_req, res) => res.json({ status: 'ok', mode: settings.mode }))
  if (settings.mode === 'demo') {
    app.get(settings.apiPath + '/status.json', (_req, res) => {
      res.sendFile(path.join(publicDir, 'api/status.json'))
    })
  } else {
    const { sdk, origin } = configureShopify(settings, env)
    const sessions = new Map<string, Session>()
    async function browserSession(req: Request, res: Response) {
      const id = await sdk.session.getCurrentId({ isOnline: true, rawRequest: req, rawResponse: res })
      const session = id ? sessions.get(id) : undefined
      if (session?.expires && session.expires.getTime() > Date.now()) return session
      if (id) sessions.delete(id)
    }

    if (settings.mode === 'standalone') {
      app.get('/auth/login', async (req, res) => {
        const shop = shopDomain(req.query.shop)
        await sdk.auth.begin({ shop, callbackPath: '/auth/callback', isOnline: true, rawRequest: req, rawResponse: res })
      })
      app.get('/auth/callback', async (req, res) => {
        shopDomain(req.query.shop)
        if (typeof req.query.code !== 'string' || !req.query.code || typeof req.query.state !== 'string') {
          throw new RequestError(400, '授权回调缺少所需参数，请重新登录。')
        }
        const { session } = await sdk.auth.callback({ rawRequest: req, rawResponse: res })
        for (const name of ['shopify_app_state', 'shopify_app_state.sig']) {
          res.clearCookie(name, { httpOnly: true, secure: true, sameSite: 'lax', path: '/auth/callback' })
        }
        if (!session.isOnline || !session.accessToken || !session.expires || session.expires.getTime() <= Date.now()) {
          throw new RequestError(401, '未取得有效的用户会话，请重新登录。')
        }
        for (const [id, previous] of sessions) {
          if (!previous.expires || previous.expires.getTime() <= Date.now()) sessions.delete(id)
        }
        sessions.set(session.id, session)
        res.redirect(303, '/')
      })
      app.post('/auth/logout', async (req, res) => {
        if (req.get('Origin') !== origin) throw new RequestError(403, '请求来源无效。')
        const session = await browserSession(req, res)
        if (session) sessions.delete(session.id)
        for (const name of ['shopify_app_session', 'shopify_app_session.sig']) {
          res.clearCookie(name, { httpOnly: true, secure: true, sameSite: 'lax', path: '/' })
        }
        res.redirect(303, '/')
      })
    }

    app.get(settings.apiPath + '/status', async (req, res) => {
      let session: Session | undefined
      if (settings.mode === 'embedded') {
        const token = /^Bearer ([^\s]+)$/i.exec(req.get('Authorization') ?? '')?.[1]
        if (!token) throw new RequestError(401, '缺少 Shopify 身份凭据。')
        const shop = await tokenShop(sdk, token)
        try {
          const exchange = await sdk.auth.tokenExchange({
            shop, sessionToken: token, requestedTokenType: RequestedTokenType.OnlineAccessToken,
          })
          session = exchange.session
        } catch (error) {
          if (error instanceof InvalidJwtError || (error instanceof HttpResponseError && error.response.code === 400)) {
            throw new RequestError(401, 'Shopify 登录已失效，请重新打开应用。')
          }
          throw upstreamError(error)
        }
      } else {
        session = await browserSession(req, res)
      }
      if (!session?.isOnline || !session.accessToken) throw new RequestError(401, '请登录店铺。')
      try {
        const client = new sdk.clients.Graphql({ session })
        const result = await client.request<{ shop: { name: string } }>('query AppStatus { shop { name } }')
        if (!result.data?.shop?.name) throw new Error('Missing shop name')
        res.json({ message: '已连接店铺「' + result.data.shop.name + '」。' })
      } catch (error) {
        const failure = upstreamError(error)
        if (failure.status === 401) sessions.delete(session.id)
        throw failure
      }
    })

    app.use(async (req, res, next) => {
      if (!isDocumentRequest(req) || req.path.startsWith(settings.apiPath + '/') ||
          req.path.startsWith('/auth/') || req.path.startsWith('/assets/')) return next()
      if (settings.mode === 'embedded') {
        await embeddedDocument(req, res, sdk, origin)
        if (res.headersSent) return
      } else if (req.query.hmac !== undefined) {
        const shop = await signedShop(sdk, new URL(req.originalUrl, origin).searchParams)
        const current = await browserSession(req, res)
        res.redirect(302, current?.shop === shop ? '/' : '/auth/login?shop=' + encodeURIComponent(shop))
        return
      }
      next()
    })
  }

  // Reserve API and OAuth paths even for unknown endpoints. The SPA fallback serves only pages.
  app.use([settings.apiPath, '/api', '/auth'], (_req, res) => res.status(404).json({ message: '接口不存在。' }))
  const handleError: ErrorRequestHandler = (error, req, res, next) => {
    if (res.headersSent) return next(error)
    let failure: RequestError
    if (error instanceof RequestError) failure = error
    else if (error instanceof CookieNotFound || error instanceof InvalidHmacError ||
             error instanceof InvalidOAuthError || error instanceof SafeCompareError || error instanceof BotActivityDetected) {
      failure = new RequestError(401, '授权未通过或已过期，请重新打开应用。')
    } else if (error instanceof HttpResponseError) failure = upstreamError(error)
    else failure = new RequestError(500, '服务暂时不可用。')
    if (settings.mode === 'embedded' && failure.status === 401 && req.path === settings.apiPath + '/status') {
      res.set('X-Shopify-Retry-Invalid-Session-Request', '1')
    }
    res.status(failure.status)
    if (isDocumentRequest(req) && !req.path.startsWith(settings.apiPath + '/')) {
      res.type('text/plain; charset=utf-8').send(failure.message)
    } else res.json({ message: failure.message })
  }
  app.use(handleError)
  return app
}
