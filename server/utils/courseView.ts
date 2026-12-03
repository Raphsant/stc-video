import type { User } from '#auth-utils'
import { videoProgress } from '../models/VideoProgress'
import type { CourseDoc } from './courses'

// Per-lesson progress for one viewer, keyed by S3 key.
export interface LessonProgress {
  percent: number
  completed: boolean
  updatedAt: number
}

export async function lessonProgressFor(userId: string, keys: string[]): Promise<Map<string, LessonProgress>> {
  const map = new Map<string, LessonProgress>()
  if (!keys.length) return map
  // Cast: nuxt-mongoose types the filter loosely (same quirk as the models).
  const rows = await videoProgress.find({ userId, videoKey: { $in: keys } } as any).lean()
  for (const row of rows as any[]) {
    const duration = Number(row.duration) || 0
    map.set(String(row.videoKey), {
      percent: duration > 0 ? Math.min(100, Math.round((Number(row.timestamp) / duration) * 100)) : 0,
      completed: !!row.completedAt,
      updatedAt: row.updatedAt ? new Date(row.updatedAt).getTime() : 0,
    })
  }
  return map
}

export const lessonKeys = (course: CourseDoc) => course.modules.flatMap(m => m.lessons.map(l => l.s3Key))

/** When a buyer's access to this course ends: an ISO date, or null (no end, or a member). */
export function courseEndsAt(user: User, slug: string): string | null {
  if (resolveGroup(user.roles)) return null
  return user.courses?.find(c => c.slug === slug)?.endsAt ?? null
}

/**
 * Where "Continuar" goes: the lesson watched most recently if it is unfinished,
 * else the first lesson not completed, else the first lesson.
 */
export function resumeLesson(course: CourseDoc, progress: Map<string, LessonProgress>): string | null {
  const keys = lessonKeys(course)
  if (!keys.length) return null
  const recent = keys
    .filter(k => progress.has(k) && !progress.get(k)!.completed)
    .sort((a, b) => progress.get(b)!.updatedAt - progress.get(a)!.updatedAt)[0]
  return recent ?? keys.find(k => !progress.get(k)?.completed) ?? keys[0]!
}
