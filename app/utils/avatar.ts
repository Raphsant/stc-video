// Discord's default avatar for an account, picked from its id. An email-only
// account has no Discord id (its session id is `c_<customerId>`), so there is
// no avatar: callers render an icon instead. Never BigInt() a session id raw.
export function defaultAvatarUrl(user: { id?: string | null } | null | undefined): string | undefined {
  const discordId = discordIdOf(user)
  if (!discordId) return undefined
  return `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(discordId) % 5n)}.png`
}
