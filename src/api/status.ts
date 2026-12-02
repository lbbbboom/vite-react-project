import { requestJson } from '../plugins/http'
import { appConfig } from '../config'
import type { StatusResponse } from '../type/status'

export async function getStatus(signal: AbortSignal): Promise<StatusResponse> {
  const data = await requestJson<Partial<StatusResponse> | null>(
    appConfig.appMode === 'demo' ? 'status.json' : 'status', { signal },
  )
  if (typeof data?.message !== 'string') throw new Error('状态接口缺少 message 字段。')
  return { message: data.message }
}
