<script setup lang="ts">
const route = useRoute()
const slug = String(route.params.slug)
// Catch-all, like /videos/[...key]: the key's slashes are real path segments.
const key = (Array.isArray(route.params.lesson) ? route.params.lesson : [route.params.lesson])
  .filter((s): s is string => !!s)
  .map(s => decodeURIComponent(s))
  .join('/')

interface VideoResponse {
  key: string
  name: string
  url: string | null
  locked: boolean
}

const { data: course, error: courseError, refresh: refreshCourse } = await useFetch(`/api/courses/${encodeURIComponent(slug)}`)
// No access (or no such course): the course page explains which.
if (courseError.value || !course.value) await navigateTo(coursePath(slug), { replace: true })

const flat = computed(() => course.value?.modules.flatMap(m => m.lessons.map(l => ({ ...l, module: m.title }))) ?? [])
const index = computed(() => flat.value.findIndex(l => l.key === key))
const lesson = computed(() => flat.value[index.value])
const previous = computed(() => (index.value > 0 ? flat.value[index.value - 1] : null))
const upcoming = computed(() => (index.value >= 0 ? flat.value[index.value + 1] ?? null : null))

// A video that is not a lesson of this course does not play from this page.
if (course.value && index.value === -1) {
  throw createError({ statusCode: 404, statusMessage: 'Lección no encontrada' })
}

// Signed for this viewer by the same access check as every other video.
const { data: video } = await useFetch<VideoResponse>(videoApiPath(key))

const finished = ref(false)
async function onEnded() {
  finished.value = true
  await refreshCourse()
}

useSeoMeta({ title: () => lesson.value?.title ?? 'Lección' })
</script>

<template>
  <div v-if="course && lesson">
    <NuxtLink
      :to="coursePath(slug)"
      class="group mb-8 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-ash transition hover:text-gold"
    >
      <UIcon name="i-lucide-arrow-left" class="h-3.5 w-3.5 transition group-hover:-translate-x-0.5" />
      Volver a {{ course.title }}
    </NuxtLink>

    <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div class="min-w-0">
        <div
          v-if="video?.url"
          class="mb-6 overflow-hidden rounded-2xl border border-hair bg-black shadow-[0_30px_80px_-40px_rgba(234,157,19,0.4)]"
        >
          <VideoPlayer :src="video.url" :title="lesson.title" :video-key="key" @ended="onEnded" />
        </div>
        <div v-else class="mb-6 grid aspect-video place-items-center rounded-2xl border border-hair bg-black px-6 text-center">
          <p class="text-sm text-ash">Este video no está disponible en este momento.</p>
        </div>

        <p class="stc-eyebrow mb-3 truncate">{{ lesson.module }} · Lección {{ index + 1 }} de {{ flat.length }}</p>
        <h1 class="font-display text-[clamp(1.9rem,5vw,3rem)] font-extrabold uppercase leading-[0.95] tracking-tight text-chalk">
          {{ lesson.title }}
        </h1>

        <div
          v-if="finished"
          class="mt-6 flex items-center gap-3 rounded-xl border border-gold-dim bg-gold-bg px-4 py-3 text-sm text-chalk"
        >
          <UIcon name="i-lucide-circle-check" class="h-5 w-5 shrink-0 text-gold" />
          {{ upcoming ? 'Lección completada. Sigue con la próxima.' : '¡Terminaste el curso!' }}
        </div>

        <div class="mt-6 flex flex-wrap gap-3">
          <UButton
            v-if="previous"
            :to="lessonPath(slug, previous.key)"
            variant="outline"
            color="neutral"
            icon="i-lucide-arrow-left"
            label="Anterior"
            class="font-semibold uppercase tracking-wider"
          />
          <UButton
            v-if="upcoming"
            :to="lessonPath(slug, upcoming.key)"
            :color="finished ? 'primary' : 'neutral'"
            :variant="finished ? 'solid' : 'outline'"
            trailing-icon="i-lucide-arrow-right"
            label="Siguiente lección"
            class="font-semibold uppercase tracking-wider"
          />
        </div>
      </div>

      <!-- The whole course, so the next lesson is one click away. -->
      <aside class="lg:max-h-[80vh] lg:overflow-y-auto">
        <div v-for="(mod, m) in course.modules" :key="m" class="mb-6">
          <p class="mb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-dark">Módulo {{ m + 1 }} · {{ mod.title }}</p>
          <ol class="divide-y divide-hair overflow-hidden rounded-xl border border-hair bg-card">
            <li v-for="item in mod.lessons" :key="item.key">
              <NuxtLink
                :to="lessonPath(slug, item.key)"
                class="flex items-center gap-3 px-3.5 py-2.5 text-sm transition hover:bg-raised"
                :class="item.key === key ? 'bg-gold-bg text-gold' : 'text-chalk'"
                :aria-current="item.key === key ? 'page' : undefined"
              >
                <UIcon
                  :name="item.completed ? 'i-lucide-circle-check' : item.key === key ? 'i-lucide-play' : 'i-lucide-circle'"
                  class="h-4 w-4 shrink-0"
                  :class="item.completed ? 'text-gold' : 'text-ash'"
                />
                <span class="min-w-0 flex-1 truncate">{{ item.title }}</span>
              </NuxtLink>
            </li>
          </ol>
        </div>
      </aside>
    </div>
  </div>
</template>
