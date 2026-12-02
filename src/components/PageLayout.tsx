import type { ReactNode } from 'react'

interface PageLayoutProps {
  title: string
  children: ReactNode
}

export default function PageLayout({ title, children }: PageLayoutProps) {
  return (
    <main>
      <h1>{title}</h1>
      {children}
    </main>
  )
}
