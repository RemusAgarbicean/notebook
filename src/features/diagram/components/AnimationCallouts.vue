<script setup lang="ts">
import { computed } from 'vue'
import { notes, type Look, type Styles } from '@/features/diagram/model/animation-look'

// The Callouts of a Node showing now: speech bubbles beside it that say what happens there.
// Inside the Node, so they go where it goes; they never take a click meant for the canvas.
const props = defineProps<{ look: Look | undefined; styles: Styles }>()
const shown = computed(() => notes(props.look, 'callout', props.styles))

const PLACE = {
  above: 'bottom-full left-1/2 mb-3 -translate-x-1/2',
  below: 'top-full left-1/2 mt-3 -translate-x-1/2',
  left: 'right-full top-1/2 mr-3 -translate-y-1/2',
  right: 'left-full top-1/2 ml-3 -translate-y-1/2',
  top: 'bottom-full left-1/2 mb-3 -translate-x-1/2',
  bottom: 'top-full left-1/2 mt-3 -translate-x-1/2',
} as const
// The tail points back at the Node.
const TAIL = {
  above: 'top-full left-1/2 -mt-1 -translate-x-1/2',
  below: 'bottom-full left-1/2 -mb-1 -translate-x-1/2',
  left: 'left-full top-1/2 -ml-1 -translate-y-1/2',
  right: 'right-full top-1/2 -mr-1 -translate-y-1/2',
  top: 'top-full left-1/2 -mt-1 -translate-x-1/2',
  bottom: 'bottom-full left-1/2 -mb-1 -translate-x-1/2',
} as const
</script>

<template>
  <div
    v-for="note in shown"
    :key="note.id"
    data-testid="animation-callout"
    role="note"
    class="animation-callout pointer-events-none absolute z-10 w-max max-w-56 rounded-lg px-2.5 py-1.5 text-left text-xs leading-snug whitespace-pre-line shadow-lg"
    :class="PLACE[note.place]"
    :style="{ opacity: note.shown }"
  >
    {{ note.text }}
    <span class="animation-callout-tail absolute size-2.5 rotate-45" :class="TAIL[note.place]" />
  </div>
</template>

<style>
.animation-callout,
.animation-callout-tail {
  background: var(--dg-text, #18181b);
  color: var(--dg-bg, #fafafa);
}
</style>
