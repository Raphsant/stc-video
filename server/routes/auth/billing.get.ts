import { randomBytes } from 'node:crypto'

// GET /auth/billing[?next=/cursos/…]
// "Entrar con correo": the password lives in stc-billing, so the visitor is
// sent there and comes back to /auth/billing/callback with a one-time code.
// `state` ties that code to this browser: the callback only accepts a code
// that returns with the value stored in this cookie.
const COOKIE = { httpOnly: true, sameSite: 'lax' as const, path: '/', maxAge: 600 }

export default defineEventHandler((event) => {
  const { billingUrl } = useRuntimeConfig(event).public
  if (!isBillingConfigured()) return sendRedirect(event, '/login?error=billing')

  const secure = getRequestURL(event, { xForwardedProto: true }).protocol === 'https:'
  const state = randomBytes(24).toString('base64url')
  setCookie(event, 'stc-sso-state', state, { ...COOKIE, secure })

  // Where to land afterwards. Same-site paths only.
  const next = String(getQuery(event).next ?? '')
  if (next.startsWith('/') && !next.startsWith('//') && !next.includes('\\')) {
    setCookie(event, 'stc-sso-next', next, { ...COOKIE, secure })
  } else {
    deleteCookie(event, 'stc-sso-next', { path: '/' })
  }

  const target = new URL('/sso/video', billingUrl)
  target.searchParams.set('state', state)
  return sendRedirect(event, target.toString())
})
