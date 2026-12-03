<script setup lang="ts">
// Staff-only: build courses out of videos already in the bucket. A course is
// an ordered list of lessons in modules; the videos themselves are not moved.
// The identifier is what stc-billing's product points at, so it cannot change
// once the course exists.
const { user } = useUserSession()
if (!isContentManager(user.value?.roles)) {
  throw createError({ statusCode: 403, statusMessage: 'Acceso restringido al staff' })
}

useSeoMeta({ title: 'Cursos · Administración' })
const toast = useToast()

interface Lesson { s3Key: string; title: string }
interface Module { title: string; lessons: Lesson[] }
interface Course { slug: string; title: string; description: string; published: boolean; modules: Module[] }

const { data: courses, refresh } = await useFetch<Course[]>('/api/admin/courses', { default: () => [] })

// The course being edited: a working copy, saved as a whole.
const draft = ref<Course | null>(null)
const isNew = ref(false)
const saving = ref(false)

const clone = (c: Course): Course => JSON.parse(JSON.stringify(c))
const dirty = computed(() => {
  if (!draft.value) return false
  const saved = courses.value.find(c => c.slug === draft.value!.slug)
  return isNew.value || JSON.stringify(saved) !== JSON.stringify(draft.value)
})

function edit(course: Course) {
  draft.value = clone(course)
  isNew.value = false
}

function create() {
  draft.value = { slug: '', title: '', description: '', published: false, modules: [{ title: 'Módulo 1', lessons: [] }] }
  isNew.value = true
}

function move<T>(list: T[], from: number, by: number) {
  const to = from + by
  if (to < 0 || to >= list.length) return
  list.splice(to, 0, list.splice(from, 1)[0]!)
}

const usedKeys = computed(() => new Set(draft.value?.modules.flatMap(m => m.lessons.map(l => l.s3Key)) ?? []))

async function save() {
  if (!draft.value) return
  saving.value = true
  try {
    const saved = await $fetch<Course>(`/api/admin/courses/${encodeURIComponent(draft.value.slug)}`, {
      method: 'PUT',
      body: draft.value,
    })
    await refresh()
    edit(saved)
    toast.add({ title: 'Curso guardado', color: 'success', icon: 'i-lucide-check' })
  } catch (err: any) {
    toast.add({
      title: 'No se pudo guardar',
      description: err?.data?.message ?? 'Inténtalo de nuevo',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!draft.value || isNew.value) return
  try {
    await $fetch(`/api/admin/courses/${encodeURIComponent(draft.value.slug)}`, { method: 'DELETE' })
    draft.value = null
    await refresh()
    toast.add({ title: 'Curso eliminado', color: 'success', icon: 'i-lucide-check' })
  } catch (err: any) {
    toast.add({ title: 'No se pudo eliminar', description: err?.data?.message, color: 'error', icon: 'i-lucide-alert-triangle' })
  }
}

// --- Lesson picker: browse a folder, add its videos to one module ---
const pickerOpen = ref(false)
const pickerModule = ref(0)
const pickerPrefix = ref('')
const pickerVideos = ref<{ key: string; name: string }[]>([])
const pickerLoading = ref(false)

function openPicker(moduleIndex: number) {
  pickerModule.value = moduleIndex
  pickerOpen.value = true
}

watch([pickerPrefix, pickerOpen], async ([prefix, open]) => {
  if (!open) return
  pickerLoading.value = true
  try {
    const res = await $fetch<{ videos: { key: string; name: string }[] }>('/api/admin/courses/videos', { query: { prefix } })
    pickerVideos.value = res.videos
  } catch {
    pickerVideos.value = []
  } finally {
    pickerLoading.value = false
  }
})

const addable = computed(() => pickerVideos.value.filter(v => !usedKeys.value.has(v.key)))

function addLessons(videos: { key: string; name: string }[]) {
  const target = draft.value?.modules[pickerModule.value]
  if (!target) return
  for (const video of videos) {
    if (!usedKeys.value.has(video.key)) target.lessons.push({ s3Key: video.key, title: video.name })
  }
}
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <header class="mb-12">
      <NuxtLink
        to="/admin"
        class="group mb-6 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-ash transition hover:text-gold"
      >
        <UIcon name="i-lucide-arrow-left" class="h-3.5 w-3.5" />
        Administración
      </NuxtLink>
      <p class="stc-eyebrow mb-4">Staff</p>
      <h1 class="font-display text-[clamp(2.4rem,7vw,4rem)] font-extrabold uppercase leading-[0.92] tracking-tight text-chalk">
        Cursos
      </h1>
      <p class="mt-4 max-w-2xl text-sm leading-relaxed text-ash">
        Un curso ordena videos que ya están en la videoteca. Los miembros Alpha y Delta ven todos los cursos
        publicados; quien no es miembro necesita comprarlo. Para que un curso no aparezca también en la
        videoteca, oculta su carpeta en Administración.
      </p>
    </header>

    <!-- List -->
    <section v-if="!draft" class="mb-12">
      <SectionHeading title="Todos los cursos" :count="courses.length" />
      <div v-if="courses.length" class="divide-y divide-hair overflow-hidden rounded-xl border border-hair bg-card">
        <button
          v-for="course in courses"
          :key="course.slug"
          type="button"
          class="group flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-raised"
          @click="edit(course)"
        >
          <span class="min-w-0">
            <span class="block truncate text-sm text-chalk transition group-hover:text-gold">{{ course.title }}</span>
            <span class="mt-1 block font-mono text-[11px] text-ash">{{ course.slug }}</span>
          </span>
          <span
            class="shrink-0 rounded-md border px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em]"
            :class="course.published ? 'border-gold-dim bg-gold-bg text-gold' : 'border-hair text-ash'"
          >{{ course.published ? 'Publicado' : 'Borrador' }}</span>
        </button>
      </div>
      <p v-else class="text-sm text-ash">Todavía no hay cursos.</p>
      <UButton
        color="primary"
        icon="i-lucide-plus"
        label="Nuevo curso"
        class="mt-6 font-semibold uppercase tracking-wider"
        @click="create"
      />
    </section>

    <!-- Editor -->
    <section v-else>
      <div class="mb-8 space-y-5 rounded-xl border border-hair bg-card p-5">
        <UFormField label="Título">
          <UInput v-model="draft.title" placeholder="Curso principal de STC" class="w-full" />
        </UFormField>
        <UFormField
          label="Identificador"
          :help="isNew
            ? 'Minúsculas, números y guiones. Es la dirección del curso y lo que se pone en el producto de pagos; no se puede cambiar después.'
            : 'Es lo que se pone en el producto de pagos (videoCourseSlug). No se puede cambiar.'"
        >
          <UInput v-model="draft.slug" :disabled="!isNew" placeholder="principal" class="w-full font-mono" />
        </UFormField>
        <UFormField label="Descripción">
          <UTextarea v-model="draft.description" :rows="3" class="w-full" />
        </UFormField>
        <USwitch
          v-model="draft.published"
          label="Publicado"
          description="Un borrador solo lo ve el staff, y comprarlo no abre nada todavía."
        />
      </div>

      <div v-for="(mod, m) in draft.modules" :key="m" class="mb-6 rounded-xl border border-hair bg-card p-5">
        <div class="mb-4 flex items-center gap-2">
          <span class="shrink-0 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-dark">Módulo {{ m + 1 }}</span>
          <UInput v-model="mod.title" placeholder="Título del módulo" class="flex-1" />
          <UButton icon="i-lucide-arrow-up" color="neutral" variant="ghost" size="sm" aria-label="Subir módulo" :disabled="m === 0" @click="move(draft.modules, m, -1)" />
          <UButton icon="i-lucide-arrow-down" color="neutral" variant="ghost" size="sm" aria-label="Bajar módulo" :disabled="m === draft.modules.length - 1" @click="move(draft.modules, m, 1)" />
          <UButton icon="i-lucide-trash-2" color="error" variant="ghost" size="sm" aria-label="Quitar módulo" @click="draft.modules.splice(m, 1)" />
        </div>

        <ol v-if="mod.lessons.length" class="mb-4 space-y-2">
          <li v-for="(lesson, l) in mod.lessons" :key="lesson.s3Key" class="flex items-center gap-2">
            <span class="w-6 shrink-0 text-center font-mono text-xs text-ash">{{ l + 1 }}</span>
            <div class="min-w-0 flex-1">
              <UInput v-model="lesson.title" placeholder="Título de la lección" class="w-full" />
              <p class="mt-1 truncate font-mono text-[10px] text-ash">{{ lesson.s3Key }}</p>
            </div>
            <UButton icon="i-lucide-arrow-up" color="neutral" variant="ghost" size="sm" aria-label="Subir lección" :disabled="l === 0" @click="move(mod.lessons, l, -1)" />
            <UButton icon="i-lucide-arrow-down" color="neutral" variant="ghost" size="sm" aria-label="Bajar lección" :disabled="l === mod.lessons.length - 1" @click="move(mod.lessons, l, 1)" />
            <UButton icon="i-lucide-x" color="error" variant="ghost" size="sm" aria-label="Quitar lección" @click="mod.lessons.splice(l, 1)" />
          </li>
        </ol>
        <p v-else class="mb-4 text-sm text-ash">Este módulo no tiene lecciones.</p>

        <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-plus" label="Agregar lecciones" @click="openPicker(m)" />
      </div>

      <UButton
        color="neutral"
        variant="ghost"
        icon="i-lucide-plus"
        label="Agregar módulo"
        @click="draft.modules.push({ title: `Módulo ${draft.modules.length + 1}`, lessons: [] })"
      />

      <div class="mt-10 flex flex-wrap items-center gap-3 border-t border-hair pt-6">
        <UButton
          color="primary"
          label="Guardar"
          :loading="saving"
          :disabled="!dirty || !draft.title.trim() || !draft.slug.trim()"
          class="font-semibold uppercase tracking-wider"
          @click="save"
        />
        <UButton color="neutral" variant="ghost" label="Volver a la lista" :disabled="saving" @click="draft = null" />
        <UButton
          v-if="!isNew && !draft.published"
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          label="Eliminar curso"
          class="ml-auto"
          @click="remove"
        />
      </div>
    </section>

    <UModal v-model:open="pickerOpen" title="Agregar lecciones">
      <template #body>
        <FolderPicker v-model="pickerPrefix" />
        <div class="mt-5">
          <div class="mb-2 flex items-center justify-between gap-3">
            <p class="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-dark">Videos en esta carpeta</p>
            <UButton
              v-if="addable.length > 1"
              size="xs"
              color="neutral"
              variant="subtle"
              :label="`Agregar los ${addable.length}`"
              @click="addLessons(addable)"
            />
          </div>
          <p v-if="pickerLoading" class="text-sm text-ash">Cargando…</p>
          <p v-else-if="!pickerVideos.length" class="text-sm text-ash">No hay videos directamente en esta carpeta.</p>
          <ul v-else class="max-h-64 divide-y divide-hair overflow-y-auto rounded-lg border border-hair">
            <li v-for="video in pickerVideos" :key="video.key" class="flex items-center justify-between gap-3 px-3 py-2">
              <span class="min-w-0 truncate text-sm text-chalk">{{ video.name }}</span>
              <span v-if="usedKeys.has(video.key)" class="shrink-0 text-[10px] uppercase tracking-wider text-ash">Ya está</span>
              <UButton v-else size="xs" color="primary" variant="subtle" label="Agregar" @click="addLessons([video])" />
            </li>
          </ul>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end">
          <UButton color="primary" label="Listo" @click="pickerOpen = false" />
        </div>
      </template>
    </UModal>
  </div>
</template>
