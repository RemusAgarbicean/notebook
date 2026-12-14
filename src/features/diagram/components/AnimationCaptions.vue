<script setup lang="ts">
import { computed } from 'vue'
import { notes } from '@/features/diagram/model/animation-look'
import { useViewLook } from '@/features/diagram/composables/animation-player'

// The Captions showing now: banners at the top or bottom of the view, over the drawing, that say what happens.
// They slide in from their edge and are read out to a screen reader as they come.
/** `lift`: the bottom ones sit higher, above a toolbar at the foot of the view. `docked`: they keep clear of the Animate dock at the right. */
const props = defineProps<{ lift?: boolean; docked?: boolean }>()
const { look, styles } = useViewLook()
const shown = computed(() => notes(look.value, 'caption', styles.value))
const at = (place: string) => shown.value.filter((n) => (place === 'top' ? n.place === 'top' : n.place !== 'top'))
</script>

<template>
  <div v-for="place in ['top', 'bottom']" :key="place" class="pointer-events-none absolute left-0 z-10 flex flex-col items-center gap-1 px-4" :class="[place === 'top' ? 'top-3' : props.lift ? 'bottom-16' : 'bottom-3', props.docked ? 'right-[21rem]' : 'right-0']" aria-live="polite">
    <div
      v-for="note in at(place)"
      :key="note.id"
      data-testid="animation-caption"
      class="animation-caption max-w-[min(40rem,90%)] rounded-lg px-4 py-2 text-center text-sm leading-snug whitespace-pre-line shadow-lg"
      :style="{ opacity: note.shown, transform: `translateY(${(1 - note.shown) * (place === 'top' ? -12 : 12)}px)` }"
    >
      {{ note.text }}
    </div>
  </div>
</template>

<style>
.animation-caption {
  background: color-mix(in srgb, var(--dg-text, #18181b) 88%, transparent);
  color: var(--dg-bg, #fafafa);
  backdrop-filter: blur(4px);
}
</style>
