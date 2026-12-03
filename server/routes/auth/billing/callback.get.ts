import { timingSafeEqual } from 'node:crypto'
import { DiscordUser } from '~~/server/models/DiscordUser'

// GET /auth/billing/callback?code=…&state=…
// The way back from stc-billing. The code is exchanged server to server; it
// says which billing customer this is and which courses they bought.
function sameState(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const expected = getCookie(event, 'stc-sso-state') ?? ''
  const next = getCookie(event, 'stc-sso-next') ?? ''
  deleteCookie(event, 'stc-sso-state', { path: '/' })
  deleteCookie(event, 'stc-sso-next', { path: '/' })

  const state = String(query.state ?? '')
  const code = String(query.code ?? '')
  if (!expected || !code || !sameState(state, expected)) return sendRedirect(event, '/login?error=billing')

  const identity = await exchangeSsoCode(code)
  if (!identity) return sendRedirect(event, '/login?error=billing')

  // A billing account with Discord connected is the same person as that
  // Discord member: same id, same library. Not being in the server is not an
  // error here, it only means there is no member tier.
  let roles: string[] = []
  let rolesSyncedAt = 0
  if (identity.discordId) {
    const fetched = await fetchMemberRoles(identity.discordId)
    if (fetched && fetched !== 'not_found') {
      roles = fetched.roles.map(r => r.name)
      rolesSyncedAt = Date.now()
    } else if (fetched === null) {
      // Bot unreachable: sign in on the stored roles; the refresh retries.
      const record = await DiscordUser.findById(identity.discordId).lean().catch(() => null)
      roles = (record?.roles ?? []).map(String)
    } else {
      rolesSyncedAt = Date.now()
    }
  }

  const id = sessionIdFor(identity)
  if (identity.discordId) await adoptProgress(customerSessionId(identity.customerId), id)

  // replace, not set: see discord.get.ts.
  await replaceUserSession(event, {
    user: {
      id,
      via: 'billing',
      customerId: identity.customerId,
      username: identity.name,
      email: identity.email,
      // Tier only, never staff roles or role ids: see memberRolesOnly().
      roles: memberRolesOnly(roles),
      roleIds: [],
      rolesSyncedAt,
      courses: identity.courses,
      coursesSyncedAt: Date.now(),
      passwordChangedAt: identity.passwordChangedAt,
    },
  })

  const safe = next.startsWith('/') && !next.startsWith('//') && !next.includes('\\')
  return sendRedirect(event, safe ? next : '/')
})
