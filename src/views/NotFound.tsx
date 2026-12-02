import { Link } from 'react-router-dom'
import PageLayout from '../components/PageLayout'
import { appConfig } from '../config'

export default function NotFound() {
  const context = new URLSearchParams()
  if (appConfig.appMode === 'embedded') {
    const search = new URLSearchParams(location.search)
    for (const key of ['shop', 'host', 'embedded', 'locale', 'frame']) {
      if (search.has(key)) context.set(key, search.get(key)!)
    }
  }
  return (
    <PageLayout title="页面不存在">
      <Link to={{ pathname: '/', search: context.toString() }}>返回店铺连接</Link>
    </PageLayout>
  )
}
