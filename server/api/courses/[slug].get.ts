// GET /api/courses/:slug — one course with its modules and lessons in order,
// and this viewer's progress. No video URL is signed here: the lesson page
// asks /api/videos/<key> for the one it plays, which runs the same access check.
export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const slug = getRouterParam(event, 'slug') ?? ''
  const course = (await getCourses()).find(c => c.slug === slug)

  const staff = isAdmin(user.roleIds) || isContentManager(user.roles)
  if (!course || (!course.published && !staff)) {
    throw createError({ statusCode: 404, message: 'Curso no encontrado' })
  }
  if (!canOpenCourse(user, course)) {
    // Bought once and since expired or refunded, or never bought.
    throw createError({
      statusCode: 403,
      message: 'No tienes acceso a este curso',
      data: { reason: 'course', title: course.title },
    })
  }

  const config = useRuntimeConfig()
  const progress = await lessonProgressFor(user.id, lessonKeys(course))

  return {
    slug: course.slug,
    title: course.title,
    description: course.description,
    published: course.published,
    endsAt: courseEndsAt(user, course.slug),
    resumeKey: resumeLesson(course, progress),
    modules: course.modules.map(mod => ({
      title: mod.title,
      lessons: mod.lessons.map(lesson => ({
        key: lesson.s3Key,
        title: lesson.title,
        thumb: signVideoUrl(`${lesson.s3Key}.jpg`, config),
        percent: progress.get(lesson.s3Key)?.percent ?? 0,
        completed: progress.get(lesson.s3Key)?.completed ?? false,
      })),
    })),
  }
})
