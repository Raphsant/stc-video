// Who a session belongs to, now that there are two ways in.
//
//   Discord login          id = the Discord id (as it always was)
//   "Entrar con correo"    id = the Discord id when the billing account has
//                          Discord connected, else `c_<customerId>`
//
// One person therefore has one id under either login once their billing
// account is connected to Discord, and their watch progress (keyed by this id)
// is the same on both. Never assume `user.id` is numeric: use discordIdOf().

import { resolveGroup } from './tier'

export interface CourseGrant {
  slug: string
  // ISO date the purchase ends, or null for access with no end date.
  endsAt: string | null
}

const DISCORD_ID = /^\d{15,21}$/

/** The Discord id behind a session, or undefined for an email-only account. */
export function discordIdOf(user: { id?: string | null } | null | undefined): string | undefined {
  return user?.id && DISCORD_ID.test(user.id) ? user.id : undefined
}

/** The id an email-only account gets. */
export function customerSessionId(customerId: string): string {
  return `c_${customerId}`
}

/** The session id for a person: their Discord id whenever one is known. */
export function sessionIdFor(who: { discordId?: string | null; customerId?: string | null }): string {
  if (who.discordId && DISCORD_ID.test(who.discordId)) return who.discordId
  if (who.customerId) return customerSessionId(who.customerId)
  throw new Error('A session needs a Discord id or a billing customer id')
}

/** Whether a purchased course is in this list and has not ended. */
export function ownsCourse(courses: CourseGrant[] | null | undefined, slug: string, now = Date.now()): boolean {
  return !!courses?.some(c => c.slug === slug && (c.endsAt == null || Date.parse(c.endsAt) > now))
}

// An email login proves a billing password, not a Discord account. It carries
// the member tier of the connected Discord (so the library is the same) but
// never a staff role: managing, uploading and deleting need a Discord login.
export function memberRolesOnly(roles: string[] | null | undefined): string[] {
  const group = resolveGroup(roles)
  return group === 'alpha' ? ['Alpha'] : group === 'delta' ? ['Delta'] : []
}
