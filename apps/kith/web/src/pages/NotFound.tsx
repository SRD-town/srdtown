import { type ErrorComponentProps, Link } from '@tanstack/react-router'
import { useEffect } from 'react'
import { GetJarvis } from '../components/GetJarvis.tsx'
import { captureException } from '../observability.ts'

export function NotFound() {
  return (
    <main className="page">
      <h1>Well, there's nothing here</h1>
      <p className="muted">
        Kith.town doesn't have a page at this address. <Link to="/">Back to the front page</Link>
      </p>
      <GetJarvis />
    </main>
  )
}

/**
 * What a page shows when it throws while loading or rendering. The router
 * catches that error, so the window never hears it: it is reported here.
 */
export function Broken({ error }: ErrorComponentProps) {
  useEffect(() => captureException(error), [error])
  return (
    <main className="page">
      <h1>Huh. That broke.</h1>
      <p className="muted">
        This page didn't load, so give it a sec and try again, or{' '}
        <Link to="/">go back to the front page</Link>.
      </p>
      <GetJarvis />
    </main>
  )
}
