export const appConfig = {
  title: import.meta.env.VITE_APP_TITLE,
  mode: import.meta.env.MODE,
  appMode: import.meta.env.VITE_APP_MODE,
  apiBaseUrl: (import.meta.env.VITE_BASE_URL ?? '/api').replace(/\/+$/, ''),
}
