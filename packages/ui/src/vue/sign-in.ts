// <SignIn>: <st-sign-in> for Vue. Props are the element's properties; listen with `@st-…`.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { SignInPaths, SignInView } from '../sign-in'
import '../sign-in'

export type SignInProps = {
  readonly view?: SignInView
  readonly methods?: string
  readonly site?: string
  readonly account?: string
  readonly sites?: Readonly<Record<string, string>>
  readonly to?: string
  readonly token?: string
  readonly signInHref?: string
  readonly signUpHref?: string
  readonly forgotHref?: string
  readonly cookiePrefix?: string
  readonly paths?: Partial<SignInPaths>
}

export const SignIn: VueWrapper<SignInProps> = wrapVue<SignInProps>('StSignIn', 'st-sign-in', [
  'view',
  'methods',
  'site',
  'account',
  'sites',
  'to',
  'token',
  'signInHref',
  'signUpHref',
  'forgotHref',
  'cookiePrefix',
  'paths'
])
