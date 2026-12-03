// Staff-only: every course, drafts included, for the /admin/cursos editor.
export default defineEventHandler(async (event) => {
  await requireContentManager(event)
  // Fresh from Mongo: the editor must not show a 30-second-old copy of what
  // another instance just saved.
  invalidateCoursesCache()
  return getCourses()
})
