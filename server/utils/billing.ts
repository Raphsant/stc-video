// What stc-billing tells us about a person: who they are and which courses
// they bought. Billing never calls us; we ask (x-api-key, server to server).
//
// Like botRoles.ts these run inline on page requests, so they are short, never
// retry, and report "could not ask" (null) apart from a definite answer.

import type { CourseGrant } from '../../shared/utils/identity'

export interface BillingIdentity {
  customerId: string
  discordId: string | null
  email: string | null
  name: string
  passwordChangedAt: number | null
  courses: CourseGrant[]
}

export function isBillingConfigured(): boolean {
  const config = useRuntimeConfig()
  return Boolean(config.billingApiKey && config.public.billingUrl)
}

function ask<T>(path: string, options: { method?: 'GET' | 'POST'; query?: Record<string, string>; body?: unknown }) {
  const config = useRuntimeConfig()
  return $fetch<T>(path, {
    ...options,
    baseURL: config.public.billingUrl,
    headers: { 'x-api-key': config.billingApiKey },
    timeout: 3000,
    retry: 0,
  })
}

/** Trades the one-time code a visitor came back with for who they are. Null when it is refused or billing is down. */
export async function exchangeSsoCode(code: string): Promise<BillingIdentity | null> {
  if (!isBillingConfigured()) return null
  try {
    return await ask<BillingIdentity>('/api/video/sso/exchange', { method: 'POST', body: { code } })
  } catch (err: any) {
    console.error('Billing sign-in exchange failed:', err?.statusCode ?? err?.message ?? err)
    return null
  }
}

// Three outcomes, as in fetchMemberRoles:
//   BillingIdentity — the current answer
//   'not_found'     — billing has no such customer
//   null            — billing unreachable or unconfigured; keep what we have
export async function fetchBillingAccess(
  by: { customerId: string } | { discordId: string },
): Promise<BillingIdentity | 'not_found' | null> {
  if (!isBillingConfigured()) return null
  try {
    return await ask<BillingIdentity>('/api/video/access', { query: by })
  } catch (err: any) {
    if (err?.statusCode === 404 || err?.status === 404) return 'not_found'
    console.error('Billing access fetch failed:', err?.message ?? err)
    return null
  }
}
