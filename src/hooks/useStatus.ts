import { useEffect, useState } from 'react'
import { getStatus } from '../api/status'
import { HttpError } from '../plugins/http'
import type { StatusResponse } from '../type/status'

type StatusState =
  | { status: 'loading' }
  | { status: 'success'; data: StatusResponse }
  | { status: 'error'; code?: number; message: string }

export function useStatus() {
  const [state, setState] = useState<StatusState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    getStatus(signal).then(
      (data) => {
        if (!signal.aborted) setState({ status: 'success', data })
      },
      (error: unknown) => {
        if (!signal.aborted) setState({
          status: 'error',
          code: error instanceof HttpError ? error.status : undefined,
          message: error instanceof Error && error.name === 'TimeoutError' ? '连接超时，请重试。'
            : error instanceof Error ? error.message : '未能取得状态，请重试。',
        })
      },
    )

    return () => controller.abort()
  }, [attempt])

  function retry() {
    setState({ status: 'loading' })
    setAttempt(previous => previous + 1)
  }
  return { state, retry }
}
