<script setup lang="ts">
import { ref } from 'vue'
import { caretSpot, placePopup } from '@/lib/caret'
import { applyEdit } from './editing'
import { mentionFor, suggestMentions } from './mentions'
import { RECORD_FIELDS } from '@/core/record-fields'
import type { Titled } from '@/core/records'

// Mention autocomplete for a text field: open while the caret sits in an unclosed `[[`, picking inserts the Mention.
// The field calls `update` on input, `key` on keydown (true: the key was the list's) and `close` on blur.
// It goes in the field's wrapper, which must be `relative`.
const props = defineProps<{ field: HTMLTextAreaElement | HTMLInputElement | null }>()

const options = ref<Titled[]>([])
const active = ref(0)
let from = 0 // where the `[[` being completed starts
// The list opens at the caret. Its size is known without measuring: w-72, and h-8 rows inside p-1 and a border.
const WIDTH = 288
const spot = ref({ left: '0px', top: '0px' })
function place(el: HTMLTextAreaElement | HTMLInputElement) {
  const size = { width: WIDTH, height: options.value.length * 32 + 10 }
  const box = el.getBoundingClientRect()
  // Not past the field's right side either: there the page column would grow a scrollbar.
  const room = { width: Math.min(innerWidth, box.right), height: innerHeight }
  const at = placePopup(caretSpot(el, el.selectionStart ?? 0), size, room)
  // The list is positioned in the field's wrapper, which starts where the field does.
  spot.value = { left: `${at.left - box.left}px`, top: `${at.top - box.top}px` }
}

function update() {
  const el = props.field
  if (!el) return
  const open = /\[\[([^[\]\n]*)$/.exec(el.value.slice(0, el.selectionStart ?? 0))
  from = open?.index ?? 0
  options.value = open ? suggestMentions(open[1]) : []
  active.value = 0
  if (options.value.length) place(el)
}

function pick(record: Titled) {
  const el = props.field!
  const before = el.value.slice(0, from) + mentionFor(record)
  // The caret goes behind the Mention.
  applyEdit(el, { text: before + el.value.slice(el.selectionStart ?? 0), start: before.length, end: before.length })
  options.value = []
}

/** While the list is open its keys come first: true when the key was one of them (the caller prevents its default). */
function key(e: KeyboardEvent): boolean {
  const n = options.value.length
  if (!n) return false
  if (e.key === 'ArrowDown') active.value = (active.value + 1) % n
  else if (e.key === 'ArrowUp') active.value = (active.value + n - 1) % n
  else if (e.key === 'Enter' || e.key === 'Tab') pick(options.value[active.value])
  else if (e.key === 'Escape') options.value = []
  else return false
  return true
}

defineExpose({ update, key, close: () => (options.value = []) })
</script>

<template>
  <ul
    v-if="options.length"
    role="listbox"
    aria-label="Mention a Record"
    data-testid="mention-list"
    :style="spot"
    class="absolute z-10 w-72 rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
  >
    <!-- mousedown, not click: a click would blur the field and close the list first. -->
    <li
      v-for="(o, i) in options"
      :key="`${o.type}:${o.id}`"
      role="option"
      data-testid="mention-option"
      :aria-selected="i === active"
      class="flex h-8 cursor-default items-center gap-2 rounded px-2"
      :class="i === active && 'bg-accent text-accent-foreground'"
      @mousedown.prevent="pick(o)"
    >
      <span class="truncate">{{ o.title }}</span>
      <span class="ml-auto shrink-0 text-xs text-muted-foreground">{{ RECORD_FIELDS[o.type].singular }}</span>
    </li>
  </ul>
</template>
