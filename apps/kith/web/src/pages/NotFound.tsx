import { type ErrorComponentProps, Link } from '@tanstack/react-router'
import { useEffect } from 'react'
import { GetJarvis } from '../components/GetJarvis.tsx'
import { captureException } from '../observability.ts'

export function NotFound() {
  return (
    <main className="page">
      <h1>Nothing here</h1>
      <p className="muted">
        Kith does not have a page at this address. <Link to="/">Back to the front page</Link>
      </p>
      <GetJarvis />
    </main>
  )
}

/** Anything a page throws while drawing itself, rather than a blank screen. */
/**
 * What a page shows when it throws while loading or rendering. The router
 * catches that error, so the window never hears it: it is reported here.
 */
export function Broken({ error }: ErrorComponentProps) {
  useEffect(() => captureException(error), [error])
  return (
    <main className="page">
      <h1>Something went wrong</h1>
      <p className="muted">
        This page didn't load. Try again in a moment, or{' '}
        <Link to="/">go back to the front page</Link>.
      </p>
      <GetJarvis />
    </main>
  )
}
