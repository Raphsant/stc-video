<script setup lang="ts">
const route = useRoute()
const slug = String(route.params.slug)
const billingUrl = useRuntimeConfig().public.billingUrl

const { data: course, error } = await useFetch(`/api/courses/${encodeURIComponent(slug)}`)

// 403 is a real state to show (never bought, expired or refunded), not a crash.
const denied = computed(() => error.value?.statusCode === 403)
if (error.value && !denied.value) {
  throw createError({ statusCode: 404, statusMessage: 'Curso no encontrado' })
}

const lessons = computed(() => course.value?.modules.flatMap(m => m.lessons) ?? [])
const done = computed(() => lessons.value.filter(l => l.completed).length)
const started = computed(() => lessons.value.some(l => l.completed || l.percent > 0))

useSeoMeta({ title: () => course.value?.title ?? 'Curso' })
</script>

<template>
  <div v-if="denied" class="mx-auto max-w-xl rounded-2xl border border-hair bg-card p-10 text-center">
    <div class="mx-auto grid h-16 w-16 place-items-center rounded-full border border-gold/30 bg-gold-bg text-gold">
      <UIcon name="i-lucide-lock" class="h-7 w-7" />
    </div>
    <p class="mt-6 font-display text-3xl font-bold uppercase leading-tight tracking-tight text-chalk">
      No tienes acceso a este curso
    </p>
    <p class="mt-3 text-sm text-ash">
      Tu cuenta no tiene este curso, o tu acceso ya terminó. Si lo compraste con otro correo, cierra sesión y entra con ese.
    </p>
    <UButton
      v-if="billingUrl"
      :to="billingUrl"
      external
      color="primary"
      label="Comprar el curso"
      class="mt-7 font-semibold uppercase tracking-wider"
    />
  </div>

  <div v-else-if="course">
    <header class="mb-12 max-w-3xl">
      <p class="stc-eyebrow mb-4">Curso<template v-if="!course.published"> · borrador</template></p>
      <h1 class="font-display text-[clamp(2.4rem,7vw,4.2rem)] font-extrabold uppercase leading-[0.92] tracking-tight text-chalk">
        {{ course.title }}
      </h1>
      <p v-if="course.description" class="mt-5 whitespace-pre-line text-sm leading-relaxed text-ash">{{ course.description }}</p>

      <div class="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
        <UButton
          v-if="course.resumeKey"
          :to="lessonPath(course.slug, course.resumeKey)"
          size="xl"
          color="primary"
          icon="i-lucide-play"
          :label="started ? 'Continuar' : 'Empezar el curso'"
          class="px-8 font-semibold uppercase tracking-wider"
        />
        <div class="min-w-48 flex-1">
          <div class="h-1 overflow-hidden rounded-full bg-raised">
            <div class="h-full bg-gold transition-all" :style="{ width: lessons.length ? `${(done / lessons.length) * 100}%` : '0%' }" />
          </div>
          <p class="mt-2 text-[11px] uppercase tracking-[0.16em] text-ash">
            {{ done }} de {{ lessons.length }} lecciones completadas
            <template v-if="course.endsAt"> · acceso hasta el {{ formatDay(course.endsAt) }}</template>
          </p>
        </div>
      </div>
    </header>

    <section v-for="(mod, m) in course.modules" :key="m" v-reveal class="mb-12">
      <SectionHeading :eyebrow="`Módulo ${m + 1}`" :title="mod.title" :count="mod.lessons.length" />
      <ol class="divide-y divide-hair overflow-hidden rounded-xl border border-hair bg-card">
        <li v-for="(lesson, l) in mod.lessons" :key="lesson.key">
          <NuxtLink :to="lessonPath(course.slug, lesson.key)" class="group flex items-center gap-4 px-4 py-3 transition hover:bg-raised sm:px-5">
            <span
              class="grid h-8 w-8 shrink-0 place-items-center rounded-full border text-xs font-semibold"
              :class="lesson.completed ? 'border-gold bg-gold text-black' : 'border-hair text-ash'"
            >
              <UIcon v-if="lesson.completed" name="i-lucide-check" class="h-4 w-4" />
              <template v-else>{{ l + 1 }}</template>
            </span>
            <!-- A lesson with no thumbnail yet keeps its box, without the broken-image icon. -->
            <span class="hidden aspect-video h-12 shrink-0 overflow-hidden rounded bg-raised sm:block">
              <img :src="lesson.thumb" alt="" class="h-full w-full object-cover" @error="($event.target as HTMLImageElement).style.display = 'none'">
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm text-chalk transition group-hover:text-gold">{{ lesson.title }}</span>
              <span v-if="!lesson.completed && lesson.percent > 0" class="mt-1.5 block h-0.5 w-24 overflow-hidden rounded-full bg-raised">
                <span class="block h-full bg-gold" :style="{ width: `${lesson.percent}%` }" />
              </span>
            </span>
            <UIcon name="i-lucide-play" class="h-4 w-4 shrink-0 text-gold-dark transition group-hover:text-gold" />
          </NuxtLink>
        </li>
      </ol>
    </section>

    <p v-if="!lessons.length" class="text-sm text-ash">Este curso todavía no tiene lecciones.</p>
  </div>
</template>
