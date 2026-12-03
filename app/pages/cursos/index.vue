<script setup lang="ts">
useSeoMeta({ title: 'Cursos' })

const { user } = useUserSession()
const { data: courses } = await useFetch('/api/courses', { default: () => [] })
const billingUrl = useRuntimeConfig().public.billingUrl

// Someone who bought one course lands straight on it: a list of one is a
// detour. Members and staff keep the list, since they see every course.
if (!hasLibrary(user.value) && courses.value.length === 1) {
  await navigateTo(coursePath(courses.value[0]!.slug), { replace: true })
}
</script>

<template>
  <div>
    <header class="mb-12">
      <p class="stc-eyebrow mb-4">Formación</p>
      <h1 class="font-display text-[clamp(2.4rem,7vw,4rem)] font-extrabold uppercase leading-[0.92] tracking-tight text-chalk">
        Cursos
      </h1>
    </header>

    <div v-if="courses.length" class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      <NuxtLink
        v-for="course in courses"
        :key="course.slug"
        :to="coursePath(course.slug)"
        class="group overflow-hidden rounded-2xl border border-hair bg-card transition hover:border-gold/50"
      >
        <div class="relative aspect-video bg-black">
          <img
            v-if="course.thumb"
            :src="course.thumb"
            alt=""
            class="h-full w-full object-cover opacity-80 transition group-hover:opacity-100"
            @error="($event.target as HTMLImageElement).style.display = 'none'"
          >
          <span
            v-if="!course.published"
            class="absolute left-3 top-3 rounded-md border border-hair bg-black/80 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-ash"
          >Borrador</span>
        </div>
        <div class="p-5">
          <h2 class="font-display text-2xl font-bold uppercase leading-none tracking-tight text-chalk transition group-hover:text-gold">
            {{ course.title }}
          </h2>
          <p v-if="course.description" class="mt-3 line-clamp-2 text-sm text-ash">{{ course.description }}</p>
          <div class="mt-5 h-1 overflow-hidden rounded-full bg-raised">
            <div class="h-full bg-gold" :style="{ width: course.lessons ? `${(course.completed / course.lessons) * 100}%` : '0%' }" />
          </div>
          <p class="mt-2 text-[11px] uppercase tracking-[0.16em] text-ash">
            {{ course.completed }} de {{ course.lessons }} lecciones
            <template v-if="course.endsAt"> · hasta el {{ formatDay(course.endsAt) }}</template>
          </p>
        </div>
      </NuxtLink>
    </div>

    <div v-else class="rounded-2xl border border-hair bg-card p-10 text-center">
      <UIcon name="i-lucide-graduation-cap" class="mx-auto h-8 w-8 text-gold-dark" />
      <p class="mt-4 font-display text-2xl font-bold uppercase tracking-tight text-chalk">
        {{ hasLibrary(user) ? 'Todavía no hay cursos publicados' : 'Tu cuenta no tiene cursos activos' }}
      </p>
      <p v-if="!hasLibrary(user)" class="mx-auto mt-3 max-w-md text-sm text-ash">
        Si acabas de comprar, espera un momento y vuelve a cargar. Si tu acceso terminó, puedes comprarlo de nuevo.
      </p>
      <UButton
        v-if="!hasLibrary(user) && billingUrl"
        :to="billingUrl"
        external
        color="primary"
        label="Ver cursos disponibles"
        class="mt-6 font-semibold uppercase tracking-wider"
      />
    </div>
  </div>
</template>
