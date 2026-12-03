import { Course } from '~~/server/models/Course'
import { VIDEO_EXT } from '~~/shared/utils/videoExt'

// Staff-only: create or replace a course. The whole course is sent each time
// (the editor reorders lessons, so a partial update would have nothing stable
// to address them by).
// Body: { title, description?, published, modules: [{ title, lessons: [{ s3Key, title }] }] }
//
// The slug is the URL and what stc-billing's product points at
// (video_course_slug), so it is fixed once the course exists: PUT to a new
// slug creates another course.

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const MAX_MODULES = 50
const MAX_LESSONS = 500

function text(raw: unknown, label: string, max: number, required = true): string {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if ((required && !value) || value.length > max) {
    throw createError({ statusCode: 400, message: `${label}: escribe un texto de hasta ${max} caracteres` })
  }
  return value
}

function parseKey(raw: unknown): string {
  const key = typeof raw === 'string' ? raw : ''
  const valid =
    key.length > 0 &&
    key.length <= 1024 &&
    !key.startsWith('/') &&
    VIDEO_EXT.test(key) &&
    // eslint-disable-next-line no-control-regex
    !/[\x00-\x1F\x7F]/.test(key) &&
    !key.split('/').some(s => !s.trim() || s === '.' || s === '..')
  if (!valid) throw createError({ statusCode: 400, message: `Lección inválida: "${key}"` })
  return key
}

export default defineEventHandler(async (event) => {
  await requireContentManager(event)
  const slug = getRouterParam(event, 'slug') ?? ''
  if (!SLUG.test(slug) || slug.length > 80) {
    throw createError({ statusCode: 400, message: 'El identificador solo admite minúsculas, números y guiones' })
  }

  const body = await readBody(event)
  const rawModules = Array.isArray(body?.modules) ? body.modules : []
  if (rawModules.length > MAX_MODULES) {
    throw createError({ statusCode: 400, message: `Máximo ${MAX_MODULES} módulos` })
  }

  const seen = new Set<string>()
  const modules = rawModules.map((m: any) => ({
    title: text(m?.title, 'Título del módulo', 120),
    lessons: (Array.isArray(m?.lessons) ? m.lessons : []).map((l: any) => {
      const s3Key = parseKey(l?.s3Key)
      if (seen.has(s3Key)) {
        throw createError({ statusCode: 400, message: `El video "${s3Key}" está dos veces en el curso` })
      }
      seen.add(s3Key)
      return { s3Key, title: text(l?.title, 'Título de la lección', 160) }
    }),
  }))
  if (seen.size > MAX_LESSONS) throw createError({ statusCode: 400, message: `Máximo ${MAX_LESSONS} lecciones` })

  const published = body?.published === true
  if (published && seen.size === 0) {
    throw createError({ statusCode: 400, message: 'Agrega al menos una lección antes de publicar' })
  }

  // A video is a lesson of one published course at most: the access check
  // asks "which course is this key in?" and needs one answer.
  if (published) {
    const clash = (await getCourses()).find(
      c => c.slug !== slug && c.published && lessonKeys(c).some(k => seen.has(k)),
    )
    if (clash) {
      throw createError({ statusCode: 409, message: `Algún video ya es una lección del curso "${clash.title}"` })
    }
  }

  // Casts: nuxt-mongoose types the filter loosely (same quirk as the models).
  await Course.findOneAndUpdate(
    { slug } as any,
    {
      $set: {
        title: text(body?.title, 'Título', 120),
        description: text(body?.description, 'Descripción', 2000, false),
        published,
        modules,
      },
    } as any,
    { upsert: true },
  )
  invalidateCoursesCache()
  return (await getCourses()).find(c => c.slug === slug)
})
