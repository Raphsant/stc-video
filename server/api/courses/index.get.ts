// GET /api/courses — the courses this session can open: every published one
// for a member, the purchased ones for a buyer. Staff also see drafts here so
// they can preview a course before publishing it.
export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const config = useRuntimeConfig()
  const courses = (await getCourses()).filter(c => canOpenCourse(user, c))

  return Promise.all(
    courses.map(async (course) => {
      const keys = lessonKeys(course)
      const progress = await lessonProgressFor(user.id, keys)
      return {
        slug: course.slug,
        title: course.title,
        description: course.description,
        published: course.published,
        lessons: keys.length,
        completed: keys.filter(k => progress.get(k)?.completed).length,
        thumb: keys[0] ? signVideoUrl(`${keys[0]}.jpg`, config) : null,
        endsAt: courseEndsAt(user, course.slug),
      }
    }),
  )
})
