// Tier resolution shared by the server (access enforcement) and the client
// (profile display) so the role->tier mapping lives in exactly one place.

export type AccessGroup = 'alpha' | 'delta'

// Discord role -> tier. Roles are normalized (lowercased, non-letters stripped)
// before matching so messy variants all collapse to one key:
//   "Alpha", "Alpha.", "alpha"           -> "alpha"
//   "Delta", "Delta.", "delta"           -> "delta"
//   "👨🏻‍💻Admin", "👮🏻‍♂️Mod", "🧠Coach" -> "admin" / "mod" / "coach"
// Staff roles are treated as alpha so moderators are never locked out.
const ALPHA_ROLE_KEYS = new Set(['alpha', 'admin', 'mod', 'coach'])
const DELTA_ROLE_KEYS = new Set(['delta'])

// Staff roles allowed to manage content (rename/move/visibility). A subset of
// the alpha roles: every manager is also alpha, but a plain alpha member is not
// a manager.
const STAFF_ROLE_KEYS = new Set(['admin', 'mod', 'coach'])

// The Discord role ID of "Admin". Deleting a video is matched against this ID
// rather than a name: names are editable in Discord and normalizeRoleKey would
// collapse a renamed role onto the same key, IDs cannot be spoofed that way.
export const ADMIN_ROLE_ID = '714214136506220625'

// Individual Discord user IDs granted upload rights on top of the Admin role.
// Upload only: this does not grant delete or anything else behind isAdmin.
// Matched on the user ID, which comes from the OAuth-sealed session and cannot
// be edited by the user the way a display name or role name can.
const EXTRA_UPLOADER_IDS = new Set([
  '513723055625994241', // Edu_Trades (Coach)
])

function normalizeRoleKey(role: string): string {
  return role.toLowerCase().replace(/[^a-z]/g, '')
}

// True when the user holds the Admin role. Takes role IDs, not names — do not
// route these through normalizeRoleKey, which strips digits and would turn
// every ID into an empty string.
export function isAdmin(roleIds: string[] | null | undefined): boolean {
  return !!roleIds?.includes(ADMIN_ROLE_ID)
}

// True when the user holds a staff role and may edit video metadata. Used to
// gate admin endpoints (server) and reveal management UI (client).
export function isContentManager(roles: string[] | null | undefined): boolean {
  if (!roles?.length) return false
  return roles.map(normalizeRoleKey).some(k => STAFF_ROLE_KEYS.has(k))
}

// True when the user may upload videos: every admin, plus the allowlisted IDs
// above. An allowlisted user must also still hold a staff role, so losing it
// in Discord revokes upload without a code change. The upload page's folder
// picker is staff-gated anyway, so a non-staff uploader could not use it.
export function canUploadVideos(
  user: { id?: string | null; roles?: string[] | null; roleIds?: string[] | null } | null | undefined,
): boolean {
  if (!user) return false
  if (isAdmin(user.roleIds)) return true
  return !!user.id && EXTRA_UPLOADER_IDS.has(user.id) && isContentManager(user.roles)
}

// Resolve a user's tier from their roles. Returns null when the user holds
// neither an alpha nor a delta role (e.g. only @everyone + interest tags).
export function resolveGroup(roles: string[] | null | undefined): AccessGroup | null {
  if (!roles?.length) return null
  const keys = roles.map(normalizeRoleKey)
  if (keys.some(k => ALPHA_ROLE_KEYS.has(k))) return 'alpha'
  if (keys.some(k => DELTA_ROLE_KEYS.has(k))) return 'delta'
  return null
}

// Whether the member library (home, folders, "Todo") is for this session.
// Someone who only bought a course has no tier: they get their courses and the
// library is neither listed nor linked.
export function hasLibrary(
  user: { roles?: string[] | null; roleIds?: string[] | null } | null | undefined,
): boolean {
  return !!resolveGroup(user?.roles) || isAdmin(user?.roleIds)
}

// Presentation metadata for a resolved tier — used by the profile UI.
// `courses` is how many courses the session bought: with no tier but a course,
// the account is a course buyer, not an account "without a plan".
export function tierMeta(group: AccessGroup | null, courses = 0): {
  label: string
  description: string
  color: 'warning' | 'primary' | 'neutral'
  icon: string
} {
  switch (group) {
    case 'alpha':
      return {
        label: 'Alpha',
        description: 'Acceso completo a todo el archivo, sin límite de tiempo.',
        color: 'warning',
        icon: 'i-lucide-crown',
      }
    case 'delta':
      return {
        label: 'Delta',
        description: 'Acceso a los últimos 30 días de contenido.',
        color: 'primary',
        icon: 'i-lucide-clock',
      }
    default:
      if (courses > 0) {
        return {
          label: 'Curso',
          description: 'Tu cuenta tiene acceso a los cursos que compraste.',
          color: 'primary',
          icon: 'i-lucide-graduation-cap',
        }
      }
      return {
        label: 'Sin plan',
        description: 'Tu cuenta no tiene un plan activo. Contacta al equipo de STC.',
        color: 'neutral',
        icon: 'i-lucide-lock',
      }
  }
}
