// Two gates, both cosmetic (every API enforces its own access):
//   - signed out: everything but /login goes to /login, remembering where to
//     come back to (a "Ver el curso" link from a receipt lands on the course).
//   - signed in with no member tier (a course buyer): the member library is
//     not theirs, so anything outside their courses and profile goes to /cursos.
const COURSE_ONLY = ['/cursos', '/me']

export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn, user } = useUserSession()
  if (!loggedIn.value) {
    if (to.path === '/login') return
    return navigateTo(to.path === '/' ? '/login' : { path: '/login', query: { next: to.fullPath } })
  }
  if (to.path === '/login') return navigateTo('/')
  if (!hasLibrary(user.value) && !COURSE_ONLY.some(p => to.path === p || to.path.startsWith(p + '/'))) {
    return navigateTo('/cursos')
  }
})
