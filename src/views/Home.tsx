import PageLayout from '../components/PageLayout'
import { Alert, Button, Input, Spin } from 'antd'
import { appConfig } from '../config'
import { useStatus } from '../hooks/useStatus'

export default function Home() {
  const { state, retry } = useStatus()
  const { appMode, mode } = appConfig
  const loginRequired = appMode === 'standalone' && state.status === 'error' && state.code === 401

  return (
    <PageLayout title="店铺连接">
      <dl className="connection-details">
        <div><dt>运行环境</dt><dd>{mode}</dd></div>
        <div><dt>接入方式</dt><dd>{{ demo: '本地演示', embedded: 'Shopify 后台内嵌', standalone: '独立站点' }[appMode]}</dd></div>
      </dl>
      <div aria-live="polite" className="status">
        {state.status === 'loading' && <span><Spin size="small" /> 正在读取状态…</span>}
        {state.status === 'success' && <Alert type="success" showIcon title={state.data.message} />}
        {state.status === 'error' && <Alert type={loginRequired ? 'info' : 'error'} showIcon title={state.message} />}
      </div>
      {loginRequired ? (
        <form method="get" action="/auth/login">
          <label htmlFor="shop">店铺域名</label>
          <Input id="shop" name="shop" required autoCapitalize="none" autoComplete="off"
            placeholder="example-shop.myshopify.com" defaultValue={new URLSearchParams(location.search).get('shop') ?? ''} />
          <Button type="primary" htmlType="submit">前往 Shopify 登录</Button>
        </form>
      ) : state.status !== 'loading' && (
        <div className="actions">
          <Button onClick={retry}>{state.status === 'error' ? '重试' : '刷新状态'}</Button>
          {appMode === 'standalone' && state.status === 'success' &&
            <form action="/auth/logout" method="post"><Button htmlType="submit">退出登录</Button></form>}
        </div>
      )}
    </PageLayout>
  )
}
