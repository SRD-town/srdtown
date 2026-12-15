/**
 * Starts browser error reporting as a side effect. main.tsx imports it
 * first: imports run in order, so the router and every page load after it.
 */
import { initObservability } from './observability.ts'

initObservability()
