import { describe, expect, it } from 'vitest'
import { checkVideoAccess, type AccessRules } from '../server/utils/access'
import {
  customerSessionId,
  discordIdOf,
  memberRolesOnly,
  ownsCourse,
  sessionIdFor,
} from '../shared/utils/identity'
import { hasLibrary, tierMeta } from '../shared/utils/tier'

const DAY = 86_400_000
const NOW = Date.parse('2026-12-03T12:00:00Z')
const iso = (days: number) => new Date(NOW + days * DAY).toISOString()
const LESSON = 'cursos/principal/01 Bienvenida.mp4'
const CUSTOMER = '6fc21da4-3cd5-469a-b791-607e01969e7e'
const DISCORD = '513723055625994241'

// The course folder is hidden from the library, and Delta sees 30 days back.
const rules: AccessRules = {
  windows: { alpha: null, delta: 30 },
  folderRules: [{ prefix: 'cursos/', allowed: { alpha: false, delta: false } }],
}

const lesson = (over: Partial<Parameters<typeof checkVideoAccess>[0]> = {}) =>
  checkVideoAccess({ group: null, key: LESSON, uploadedAt: NOW - 400 * DAY, now: NOW, rules, courseSlug: 'principal', ...over })

describe('a course lesson', () => {
  it('plays for a buyer with no member tier, for as long as the purchase lasts', () => {
    expect(lesson({ owned: [{ slug: 'principal', endsAt: null }] })).toEqual({ allowed: true })
    expect(lesson({ owned: [{ slug: 'principal', endsAt: iso(1) }] })).toEqual({ allowed: true })
    expect(lesson({ owned: [{ slug: 'principal', endsAt: iso(-1) }] })).toEqual({ allowed: false, reason: 'course' })
  })

  it('is refused to someone who bought nothing, or another course', () => {
    expect(lesson()).toEqual({ allowed: false, reason: 'course' })
    expect(lesson({ owned: [{ slug: 'otro', endsAt: null }] })).toEqual({ allowed: false, reason: 'course' })
  })

  it('is included for every member tier, past the folder block and the Delta window', () => {
    expect(lesson({ group: 'alpha' })).toEqual({ allowed: true })
    expect(lesson({ group: 'delta' })).toEqual({ allowed: true })
  })
})

describe('an ordinary video', () => {
  const video = (over: Partial<Parameters<typeof checkVideoAccess>[0]>) =>
    checkVideoAccess({ group: null, key: 'Live/2026/sesion.mp4', uploadedAt: NOW - 400 * DAY, now: NOW, rules, ...over })

  it('never opens for a course purchase', () => {
    expect(video({ owned: [{ slug: 'principal', endsAt: null }] })).toEqual({ allowed: false, reason: 'no-group' })
  })

  it('keeps the tier rules it had', () => {
    expect(video({ group: 'alpha' })).toEqual({ allowed: true })
    expect(video({ group: 'delta' })).toEqual({ allowed: false, reason: 'window' })
    expect(video({ group: 'alpha', key: LESSON })).toEqual({ allowed: false, reason: 'folder' })
  })
})

describe('session identity', () => {
  it('uses the Discord id whenever one is known, so both logins are one person', () => {
    expect(sessionIdFor({ discordId: DISCORD, customerId: CUSTOMER })).toBe(DISCORD)
    expect(sessionIdFor({ discordId: null, customerId: CUSTOMER })).toBe(`c_${CUSTOMER}`)
    expect(customerSessionId(CUSTOMER)).toBe(`c_${CUSTOMER}`)
    expect(() => sessionIdFor({})).toThrow()
  })

  it('never treats an email-only id as a Discord id', () => {
    expect(discordIdOf({ id: DISCORD })).toBe(DISCORD)
    expect(discordIdOf({ id: `c_${CUSTOMER}` })).toBeUndefined()
    expect(discordIdOf(null)).toBeUndefined()
  })

  it('gives an email login the member tier but no staff role', () => {
    expect(memberRolesOnly(['👨🏻‍💻Admin', 'Alpha.'])).toEqual(['Alpha'])
    expect(memberRolesOnly(['🧠Coach'])).toEqual(['Alpha'])
    expect(memberRolesOnly(['Delta'])).toEqual(['Delta'])
    expect(memberRolesOnly(['Interesado'])).toEqual([])
  })

  it('knows when a purchase has ended', () => {
    expect(ownsCourse([{ slug: 'principal', endsAt: iso(-1) }], 'principal', NOW)).toBe(false)
    expect(ownsCourse([{ slug: 'principal', endsAt: iso(-1) }, { slug: 'principal', endsAt: null }], 'principal', NOW)).toBe(true)
    expect(ownsCourse(undefined, 'principal', NOW)).toBe(false)
  })
})

describe('who gets the member library', () => {
  it('is members and admins, not course buyers', () => {
    expect(hasLibrary({ roles: ['Delta'] })).toBe(true)
    expect(hasLibrary({ roles: [], roleIds: ['714214136506220625'] })).toBe(true)
    expect(hasLibrary({ roles: [] })).toBe(false)
    expect(hasLibrary(null)).toBe(false)
  })

  it('calls a course buyer that, not an account without a plan', () => {
    expect(tierMeta(null, 1).label).toBe('Curso')
    expect(tierMeta(null).label).toBe('Sin plan')
    expect(tierMeta('delta', 1).label).toBe('Delta')
  })
})
