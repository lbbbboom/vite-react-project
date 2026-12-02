import { readFileSync } from 'node:fs'
import path from 'node:path'
import express from 'express'
import { createBackend } from './app.ts'
import type { BuildSettings } from './config.ts'
import { isDocumentRequest } from './documents.ts'

const dist = path.resolve(process.argv[2] ?? 'dist')
const settings: BuildSettings = JSON.parse(readFileSync(path.join(dist, '.spa-config.json'), 'utf8'))
const app = createBackend(settings, process.env, dist)
app.use('/assets', express.static(path.join(dist, 'assets'), {
  immutable: true, maxAge: '1y',
  setHeaders: res => res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'),
}))
app.use(express.static(dist, { index: false, redirect: false }))
app.use((req, res) => {
  if (isDocumentRequest(req) && !path.extname(req.path) && !req.path.startsWith('/assets/')) {
    res.sendFile(path.join(dist, 'index.html'))
  } else res.sendStatus(404)
})
const port = Number(process.env.PORT ?? 3000)
app.listen(port, process.env.HOST ?? '0.0.0.0', () => console.log('SPA (' + settings.mode + ') listening on port ' + port))
