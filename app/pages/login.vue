<script setup lang="ts">
const route = useRoute()
const error = computed(() => (typeof route.query.error === 'string' ? route.query.error : null))

// Where the visitor was going (set by the auth middleware). A course link is
// what a buyer follows from their receipt, so their button comes first there.
const next = computed(() => {
  const n = typeof route.query.next === 'string' ? route.query.next : ''
  return n.startsWith('/') && !n.startsWith('//') ? n : ''
})
const forCourse = computed(() => next.value.startsWith('/cursos'))
const billingLogin = computed(() => (next.value ? `/auth/billing?next=${encodeURIComponent(next.value)}` : '/auth/billing'))

useSeoMeta({ title: 'Iniciar sesión' })
</script>

<template>
  <div class="flex min-h-[60vh] items-center justify-center py-10">
    <div class="w-full max-w-lg text-center">
      <AppLogo height="h-20" class="mx-auto" />

      <p class="stc-eyebrow mt-10">Acceso privado</p>

      <h1 class="mt-5 font-display text-[clamp(2.5rem,9vw,4rem)] font-extrabold uppercase leading-[0.9] tracking-tight text-chalk">
        Videoteca<br><span class="stc-gold-text">{{ forCourse ? 'y cursos' : 'de miembros' }}</span>
      </h1>

      <p class="mx-auto mt-6 max-w-sm text-sm leading-relaxed text-ash">
        Sesiones en vivo, análisis de premarket, revisiones de trades y Q&amp;A para miembros de la
        comunidad, y los cursos de STC para quienes los compraron.
      </p>

      <div class="mx-auto mt-9 flex max-w-sm flex-col gap-3" :class="{ 'flex-col-reverse': forCourse }">
        <UButton
          to="/auth/discord"
          external
          size="xl"
          :color="forCourse ? 'neutral' : 'primary'"
          :variant="forCourse ? 'outline' : 'solid'"
          icon="i-simple-icons-discord"
          label="Continuar con Discord"
          class="justify-center px-8 font-semibold uppercase tracking-wider"
        />
        <UButton
          :to="billingLogin"
          external
          size="xl"
          :color="forCourse ? 'primary' : 'neutral'"
          :variant="forCourse ? 'solid' : 'outline'"
          icon="i-lucide-mail"
          label="Entrar con correo"
          class="justify-center px-8 font-semibold uppercase tracking-wider"
        />
      </div>
      <p class="mx-auto mt-4 max-w-xs text-xs leading-relaxed text-ash">
        ¿Compraste un curso? Entra con el correo y la contraseña de tu compra.
      </p>

      <UAlert
        v-if="error === 'oauth'"
        color="error"
        variant="subtle"
        title="Error al iniciar sesión"
        description="Tu cuenta de Discord no está autorizada o algo salió mal. Contacta a un administrador si crees que es un error."
        icon="i-lucide-alert-triangle"
        class="mt-8 text-left"
      />
      <UAlert
        v-else-if="error === 'billing'"
        color="error"
        variant="subtle"
        title="No pudimos iniciar tu sesión"
        description="El inicio de sesión con correo no se completó. Inténtalo de nuevo; si sigue fallando, escríbenos."
        icon="i-lucide-alert-triangle"
        class="mt-8 text-left"
      />

      <div class="stc-rule mx-auto mt-12 max-w-xs" />
      <p class="mt-6 text-[10px] uppercase tracking-[0.22em] text-ash">
        Stocks Trading Club
      </p>
    </div>
  </div>
</template>
