import { useRoutes } from 'react-router-dom'
import Home from '../views/Home'
import NotFound from '../views/NotFound'

const routes = [
  { path: '/', element: <Home /> },
  { path: '*', element: <NotFound /> },
]

export default function AppRoutes() {
  return useRoutes(routes)
}
