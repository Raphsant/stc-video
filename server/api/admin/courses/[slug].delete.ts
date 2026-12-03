import { Course } from '~~/server/models/Course'

// Staff-only: remove a course. The videos stay where they are; they just stop
// being lessons, so the normal library rules apply to them again. Buyers of
// the course lose it, which is why a published course must be unpublished first.
export default defineEventHandler(async (event) => {
  await requireContentManager(event)
  const slug = getRouterParam(event, 'slug') ?? ''
  invalidateCoursesCache()
  const course = (await getCourses()).find(c => c.slug === slug)
  if (!course) throw createError({ statusCode: 404, message: 'Curso no encontrado' })
  if (course.published) {
    throw createError({ statusCode: 409, message: 'Despublica el curso antes de eliminarlo' })
  }
  await Course.deleteOne({ slug } as any)
  invalidateCoursesCache()
  return { ok: true }
})
