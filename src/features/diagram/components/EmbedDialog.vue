<script lang="ts">
import { ref } from 'vue'

// Kept between openings, for every Diagram: the last size chosen is likely the next one.
const size = ref({ width: 800, height: 500 })
</script>

<script setup lang="ts">
import { computed } from 'vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import { copyText } from '@/lib/clipboard'
import { iframeCode } from '@/features/diagram/model/embed'
import type { ExportTheme } from '@/features/diagram/composables/useDiagramExport'
import type { EmbedPlayback } from '@/features/diagram/model/embed-animation'

// The Embed dialog: choose the iframe's size and theme, and copy the code that puts the Diagram, read-only, in another page.
const props = defineProps<{
  title: string
  /** The page the iframe carries (embedHtml). */
  page: string
  theme: ExportTheme
  /** True while the page is drawn again in another theme. */
  busy?: boolean
  /** The Diagram has an Animation: then how it plays in the page can be chosen. */
  animated?: boolean
}>()
const playback = defineModel<EmbedPlayback>('playback', { default: () => ({ autoplay: true, loop: false }) })
const emit = defineEmits<{ theme: [theme: ExportTheme]; copied: []; refused: []; cancel: [] }>()
const THEMES: Record<ExportTheme, string> = { light: 'Light', dark: 'Dark' }

const code = computed(() => iframeCode(props.title, props.page, size.value))
// A refused clipboard leaves the dialog open, so the code can still be selected and copied by hand.
async function copy() {
  if (await copyText(code.value)) emit('copied')
  else emit('refused')
}
</script>

<template>
  <ConfirmDialog data-testid="embed-dialog" title="Embed" confirm-label="Copy code" @confirm="copy" @cancel="emit('cancel')">
    <div class="flex gap-3">
      <label class="flex items-center gap-2">
        Width
        <input v-model.number="size.width" data-testid="embed-width" type="number" min="100" step="10" class="h-8 w-20 rounded-md border bg-background px-2" />
      </label>
      <label class="flex items-center gap-2">
        Height
        <input v-model.number="size.height" data-testid="embed-height" type="number" min="100" step="10" class="h-8 w-20 rounded-md border bg-background px-2" />
      </label>
      <span class="self-center text-muted-foreground">pixels</span>
    </div>
    <div role="group" aria-label="Theme" class="flex items-center gap-2">
      Theme
      <div class="flex gap-1">
        <button
          v-for="(name, t) in THEMES"
          :key="t"
          type="button"
          :aria-pressed="theme === t"
          :disabled="busy"
          :title="`Draw the Diagram in its ${name.toLowerCase()} colors`"
          class="h-8 rounded-md border px-3 hover:bg-accent disabled:opacity-50 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          @click="theme !== t && emit('theme', t)"
        >
          {{ name }}
        </button>
      </div>
    </div>
    <div v-if="animated" role="group" aria-label="Animation" class="flex flex-wrap items-center gap-x-4 gap-y-1">
      Animation
      <label class="flex items-center gap-1" title="Play as soon as the page shows it; otherwise it waits at the start for Play">
        <input data-testid="embed-autoplay" type="checkbox" :checked="playback.autoplay" @change="playback = { ...playback, autoplay: ($event.target as HTMLInputElement).checked }" />
        Play by itself
      </label>
      <label class="flex items-center gap-1" title="Start again at the end">
        <input data-testid="embed-loop" type="checkbox" :checked="playback.loop" @change="playback = { ...playback, loop: ($event.target as HTMLInputElement).checked }" />
        Loop
      </label>
    </div>
    <textarea
      data-testid="embed-code"
      aria-label="Embed code"
      readonly
      rows="5"
      :value="code"
      class="w-full resize-none rounded-md border bg-muted px-2 py-1 font-mono text-xs break-all"
      @focus="($event.target as HTMLTextAreaElement).select()"
    />
  </ConfirmDialog>
</template>
