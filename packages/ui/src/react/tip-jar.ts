// <TipJar>: <st-tip-jar> for React. Props are the element's properties; see ../tip-jar.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../tip-jar'

export interface TipJarProps {
  readonly href?: string | undefined
  readonly label?: string | undefined
  readonly target?: string | undefined
}

export const TipJar: Wrapper<TipJarProps> = wrap<TipJarProps>('st-tip-jar')
