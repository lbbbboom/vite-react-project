export function joinUrl(base: string, path: string) {
  const prefix = base.replace(/\/+$/, '') + '/'
  const url = new URL(path, location.origin + prefix)
  if (url.origin !== location.origin || !url.pathname.startsWith(prefix)) {
    throw new Error('接口地址超出了当前应用的 API 路径。')
  }
  return url.href
}
