// Mirrors app/../auth.d.ts so the nuxt-auth-utils `User` augmentation is also
// visible to the Nitro server context (its tsconfig includes shared/**/*.d.ts
// but not the root auth.d.ts). Keep the two in sync.
declare module '#auth-utils' {
  interface User {
    // The Discord id, or `c_<customerId>` for an email-only account. See
    // shared/utils/identity.ts — never assume it is numeric.
    id: string
    username: string
    roles: string[]
    // Discord role IDs, from the bot API. Optional: sessions created before
    // the role sync existed, or while the bot was unreachable, have none.
    roleIds?: string[]
    // ms epoch of the last successful role sync. Missing/0 reads as stale, so
    // those older sessions refresh on their next request.
    rolesSyncedAt?: number
    // How this session was opened. Missing = 'discord' (older sessions).
    via?: 'discord' | 'billing'
    // The stc-billing customer behind this session: always set for an email
    // login, set for a Discord login when billing knows that Discord account.
    customerId?: string
    email?: string | null
    // Courses bought in stc-billing ({ slug, endsAt }), re-read every few
    // minutes by the refresh middleware. Members see every course regardless.
    courses?: { slug: string; endsAt: string | null }[]
    coursesSyncedAt?: number
    // Email logins only: billing's password_changed_at when the session was
    // opened. A different value later means the password was reset.
    passwordChangedAt?: number | null
  }

  interface UserSession {
    user: User
  }
}

export {}
