// <SignIn>: <st-sign-in> for React. Props are the element's properties; see ../sign-in.ts.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { SignInPaths, SignInView } from '../sign-in'
import '../sign-in'

export type { SignInMethod, SignInPaths, SignInView } from '../sign-in'

export interface SignInProps {
  readonly view?: SignInView
  readonly methods?: string
  readonly site?: string
  /** Whose account this is, where it is not this site's own: `Kith.town`. */
  readonly account?: string
  readonly sites?: Readonly<Record<string, string>>
  readonly to?: string
  readonly token?: string
  readonly signInHref?: string
  readonly signUpHref?: string
  readonly forgotHref?: string
  readonly cookiePrefix?: string
  readonly paths?: Partial<SignInPaths>
  /** Before it goes to `to` after a sign-in; cancel it to go yourself. */
  readonly onStSignedIn?: (event: CustomEvent<{ readonly to: string }>) => void
}

export const SignIn: Wrapper<SignInProps> = wrap<SignInProps>('st-sign-in', {
  onStSignedIn: 'st-signed-in'
})
