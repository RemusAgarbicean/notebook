<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { useAttrs, useId } from 'vue'
import { cn } from '@/lib/utils'
import { vDialog, vFocus } from './dialog'

// A modal dialog: the dimmed backdrop, a panel with a title and a Close button, and the content in the default slot.
// Esc, a click on the backdrop and Close all emit `close`. Attributes (data-testid, a max-w-* width…) go on the panel.
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  title: string
  /** data-testid of the Close button. */
  closeTestid?: string
  /** Close takes the focus when the dialog opens: for dialogs with nothing to type into. */
  focusClose?: boolean
  /** Opened over another dialog: drawn above it, and its Esc doesn't reach the one below. */
  stacked?: boolean
}>()
const emit = defineEmits<{ close: [] }>()

const id = useId()
const attrs = useAttrs()
const close = () => emit('close')
// A directive can't be switched off by its value, so Close gets vFocus or nothing.
const vFocusClose = props.focusClose ? vFocus : {}
</script>

<template>
  <div
    v-dialog
    class="fixed inset-0 flex items-center justify-center bg-black/50 p-4 text-sm text-foreground"
    :class="stacked ? 'z-40' : 'z-30'"
    @click.self="close"
    @keydown.esc="(e: KeyboardEvent) => (stacked && e.stopPropagation(), close())"
  >
    <div
      v-bind="{ ...attrs, class: undefined }"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="id"
      :class="cn('flex max-h-full w-full max-w-lg flex-col gap-3 overflow-y-auto rounded-lg border bg-background p-4 shadow-lg', attrs.class as string)"
    >
      <header class="flex items-center gap-3">
        <h2 :id="id" class="font-semibold" :class="{ 'flex-1': !$slots.header }">{{ title }}</h2>
        <!-- Beside the title, before Close: it takes the free width. -->
        <slot name="header" />
        <button v-focus-close type="button" :data-testid="closeTestid" aria-label="Close" class="rounded-md p-1 hover:bg-accent" @click="close">
          <X class="size-4" />
        </button>
      </header>
      <slot />
    </div>
  </div>
</template>
