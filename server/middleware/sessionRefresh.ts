// Keeps a logged-in session current: its Discord roles (at most once a day)
// and the courses it bought in stc-billing (every few minutes).
//
// Sessions are sealed cookies with no server-side store, so they can only be
// rewritten during a request the user makes — a cron job has nothing to write
// to. This piggybacks on normal navigation instead: the first eligible request
// after an interval re-reads the answer. Someone promoted to Alpha (or demoted
// out of it) sees the change on their next visit rather than at their next
// login, which may be months away; a refunded or expired course stops playing
// within minutes.
//
// Every access decision reads the session (resolveGroup, isContentManager,
// isAdmin, ownsCourse), so rewriting it here is all that's needed for the new
// answer to take effect everywhere.

import type { User } from '#auth-utils'
import { DiscordUser } from '../models/DiscordUser'

const ROLES_INTERVAL_MS = 24 * 60 * 60 * 1000
// Short on purpose: this is how a refund reaches us. Billing is asked once per
// session per interval, so the cost is one small request every ten minutes.
const COURSES_INTERVAL_MS = 10 * 60 * 1000

// A failed sync leaves its timestamp untouched, so without a separate brake
// every request would retry a down service. Last-attempt lives in memory
// rather than the cookie — writing it would mean a Set-Cookie on every
// request. Per serverless instance, same tradeoff as the getAccessRules cache.
const FAILURE_BACKOFF_MS = 5 * 60 * 1000
const lastAttempt = new Map<string, number>()

function mayAttempt(key: string, now: number): boolean {
  if (now - (lastAttempt.get(key) ?? 0) < FAILURE_BACKOFF_MS) return false
  lastAttempt.set(key, now)
  return true
}

const STATIC_EXT = /\.(js|mjs|css|map|json|png|jpe?g|webp|svg|gif|ico|woff2?|ttf|txt|xml|webmanifest)$/i

// Worth a sync check? Covers API calls (client-side navigation) and page
// documents (SSR), skipping assets and the endpoints that manage the session
// themselves.
function isEligible(path: string, method: string): boolean {
  const p = path.split('?')[0] ?? path
  if (p.startsWith('/api/')) return !p.startsWith('/api/_auth')
  if (method !== 'GET') return false
  if (p.startsWith('/_') || p.startsWith('/__')) return false
  if (p.startsWith('/auth/')) return false
  return !STATIC_EXT.test(p)
}

export default defineEventHandler(async (event) => {
  if (!isEligible(event.path, event.method)) return

  // Cheapest possible bail-out for anonymous traffic: no session cookie means
  // nothing to refresh, and we skip unsealing entirely.
  const config = useRuntimeConfig(event)
  const cookieName = (config.session as { name?: string } | undefined)?.name ?? 'nuxt-session'
  if (!getCookie(event, cookieName)) return

  const { user } = await getUserSession(event)
  if (!user?.id) return

  const now = Date.now()
  const viaBilling = user.via === 'billing'
  const discordId = discordIdOf(user)
  let next: User = user
  let changed = false

  // ── Discord roles ────────────────────────────────────────────────────────
  if (discordId && now - (user.rolesSyncedAt ?? 0) >= ROLES_INTERVAL_MS && mayAttempt(`roles:${user.id}`, now)) {
    const fetched = await fetchMemberRoles(discordId)

    // Bot unreachable (null): keep the roles we have. A sync outage must not
    // lock members out of content they paid for.
    if (fetched === 'not_found') {
      // Left the guild. A Discord login has nothing else to stand on, so the
      // session ends: pages render logged-out and API calls 401. A session
      // with a billing customer keeps its courses and only loses the tier.
      if (!user.customerId) {
        await clearUserSession(event)
        return
      }
      next = { ...next, roles: [], roleIds: [], rolesSyncedAt: now }
      changed = true
    } else if (fetched) {
      const roles = fetched.roles.map(r => r.name)
      next = viaBilling
        ? { ...next, roles: memberRolesOnly(roles), roleIds: [], rolesSyncedAt: now }
        : { ...next, username: fetched.username, roles, roleIds: fetched.roles.map(r => r.id), rolesSyncedAt: now }
      changed = true

      // Fire and forget: keeps the next login correct even if the bot is down then.
      DiscordUser.findByIdAndUpdate(discordId, { roles, username: fetched.username } as any).catch(() => {})
    }
  }

  // ── Courses bought in stc-billing ────────────────────────────────────────
  // A member with no billing customer on record is not asked about: every
  // course is already open to them, so the answer would change nothing.
  const asksBilling = isBillingConfigured() && (user.customerId || (discordId && !resolveGroup(next.roles)))
  if (asksBilling && now - (user.coursesSyncedAt ?? 0) >= COURSES_INTERVAL_MS && mayAttempt(`courses:${user.id}`, now)) {
    const billing = await fetchBillingAccess(user.customerId ? { customerId: user.customerId } : { discordId: discordId! })

    if (billing === 'not_found') {
      // The customer is gone from billing. An email login was only ever that
      // customer; a Discord login just has no purchases.
      if (viaBilling) {
        await clearUserSession(event)
        return
      }
      const { customerId: _gone, ...rest } = next
      next = { ...rest, courses: [], coursesSyncedAt: now }
      changed = true
    } else if (billing) {
      // The password was reset in billing since this email login: the same
      // rule that ends billing's own older sessions.
      if (viaBilling && (user.passwordChangedAt ?? null) !== billing.passwordChangedAt) {
        await clearUserSession(event)
        return
      }
      next = { ...next, customerId: billing.customerId, email: billing.email, courses: billing.courses, coursesSyncedAt: now }
      changed = true
    }
  }

  // replace, not set: setUserSession merges through defu, which concatenates
  // arrays — a demoted user would keep their old roles alongside the new ones
  // (and a refunded buyer their course) and never actually lose access.
  if (changed) await replaceUserSession(event, { user: next })
})
