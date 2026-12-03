import type { User } from '#auth-utils'
import { Course } from '../models/Course'

// Courses, loaded from Mongo and cached like the access rules: the listing and
// signing endpoints need "is this key a lesson?" on every request. Per
// serverless instance; after a save other instances converge within the TTL.
const CACHE_TTL_MS = 30_000

export interface CourseLesson {
  s3Key: string
  title: string
}

export interface CourseDoc {
  slug: string
  title: string
  description: string
  published: boolean
  modules: { title: string; lessons: CourseLesson[] }[]
}

interface Loaded {
  courses: CourseDoc[]
  // s3Key -> slug of the PUBLISHED course it is a lesson of.
  lessonIndex: Map<string, string>
  at: number
}

let cached: Loaded | null = null

function build(docs: any[]): Loaded {
  const courses: CourseDoc[] = docs.map(d => ({
    slug: String(d.slug),
    title: String(d.title),
    description: String(d.description ?? ''),
    published: d.published === true,
    modules: (d.modules ?? []).map((m: any) => ({
      title: String(m.title),
      lessons: (m.lessons ?? []).map((l: any) => ({ s3Key: String(l.s3Key), title: String(l.title) })),
    })),
  }))
  const lessonIndex = new Map<string, string>()
  for (const course of courses) {
    if (!course.published) continue
    for (const mod of course.modules) for (const lesson of mod.lessons) lessonIndex.set(lesson.s3Key, course.slug)
  }
  return { courses, lessonIndex, at: Date.now() }
}

async function load(): Promise<Loaded> {
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached
  try {
    cached = build(await Course.find({} as any).sort({ createdAt: 1 }).lean())
    return cached
  } catch {
    // DB hiccup: serve the stale cache. With none, no key counts as a lesson,
    // so course videos fall back to the library rules (locked for buyers).
    return cached ?? build([])
  }
}

export async function getCourses(): Promise<CourseDoc[]> {
  return (await load()).courses
}

/** s3Key -> slug of the published course it belongs to. Pass the result to checkVideoAccess. */
export async function getLessonIndex(): Promise<Map<string, string>> {
  return (await load()).lessonIndex
}

export function invalidateCoursesCache(): void {
  cached = null
}

/** Members and staff open every published course; anyone else needs to have bought it. */
export function canOpenCourse(user: User, course: CourseDoc, now = Date.now()): boolean {
  if (isAdmin(user.roleIds) || isContentManager(user.roles)) return true
  if (!course.published) return false
  return !!resolveGroup(user.roles) || ownsCourse(user.courses, course.slug, now)
}
