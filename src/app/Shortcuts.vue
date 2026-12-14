<script setup lang="ts">
import Modal from '@/components/ui/Modal.vue'
import { Keyboard } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { shortcut } from '@/lib/platform'
import { shortcutAction, type ShortcutAction } from './shortcuts'

// The sidebar's "Shortcuts" button, the dialog that lists them, and the single-key shortcuts themselves.
const open = ref(false)

const ROWS: { keys: string[]; does: string }[] = [
  { keys: [shortcut('K')], does: 'Search the Notebook' },
  { keys: [shortcut('S')], does: 'Save now' },
  { keys: [shortcut('Z')], does: 'Undo the last delete of a Record, while its notice shows' },
  { keys: ['/'], does: 'Filter the list' },
  { keys: ['N'], does: 'New Record of the type shown' },
  { keys: ['J', 'K'], does: 'Next and previous Record in the list; Enter opens it' },
  { keys: ['↓', '↑'], does: 'The same, from inside the list' },
  { keys: ['E'], does: 'Edit the notes of the open Record' },
  { keys: [shortcut('B'), shortcut('I'), shortcut('E')], does: 'Bold, italic and code while editing notes' },
  { keys: ['Tab', 'Shift Tab'], does: 'Indent and outdent a list item while editing notes; Esc ends editing' },
  { keys: [shortcut('V')], does: 'Paste a screenshot into notes while editing; dropping an image file works too' },
  { keys: ['?'], does: 'Show these shortcuts' },
]

const DIAGRAM_ROWS: typeof ROWS = [
  { keys: [shortcut('Z'), shortcut('Shift Z')], does: 'Undo and redo' },
  { keys: ['Double-click'], does: 'On the canvas: a new Node. On a Node or Edge: its text or options' },
  { keys: ['Tab'], does: 'A connected Node after the selected one' },
  { keys: ['Enter', 'F2'], does: 'Edit the selected Node, Frame or Edge; Shift Enter breaks the line' },
  { keys: [shortcut('D')], does: 'Duplicate the selection' },
  { keys: [shortcut('C'), shortcut('X'), shortcut('V')], does: 'Copy, cut and paste, also into another Diagram' },
  { keys: ['←↑↓→'], does: 'Nudge the selection; with Shift, further' },
  { keys: ['Delete'], does: 'Remove the selection' },
  { keys: ['S'], does: 'Turn the selection tool on or off: a drag on the canvas boxes Nodes in. Shift drag does it any time' },
  { keys: ['Shift F10'], does: 'The menu of the selected Node or Edge, like a right-click' },
  { keys: ['Esc'], does: 'Deselect the Node in focus; leave full screen' },
]

// The Animation timeline's own keys; its ? button lists them all.
const ANIMATION_ROWS: typeof ROWS = [
  { keys: ['Space', 'K'], does: 'Play or pause' },
  { keys: ['L', 'J'], does: 'Next step; back a step' },
  { keys: [',', '.'], does: 'Move the playhead a tenth of a second; with Shift, a second' },
  { keys: ['A', 'E'], does: 'Add an Effect; edit the motion curve of the picked Cue' },
  { keys: ['P', 'C'], does: 'Add a Pause; add a Caption' },
  { keys: ['←', '→'], does: 'On a Cue: move it in time; with Alt, its end' },
  { keys: ['?'], does: 'All the timeline keys' },
]

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)

// Each shortcut presses the control a mouse would, so the two can't drift apart.
const ACTIONS: Record<ShortcutAction, () => void> = {
  help: () => (open.value = true),
  filter() {
    const box = find<HTMLInputElement>('[data-testid="list-filter"]')
    box?.focus()
    box?.select()
  },
  new: () => find('[data-testid="new-record"]')?.click(),
  edit() {
    const notes = find('[data-testid="notes"]')
    const area = notes?.querySelector('textarea')
    if (area) area.focus()
    else notes?.querySelector('button')?.click()
  },
  next: () => move(1),
  previous: () => move(-1),
}

// From the focused row, else the open Record's row, else the top.
function move(by: number) {
  const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="list-row"]')]
  const at = rows.findIndex((r) => r === document.activeElement)
  const from = at >= 0 ? at : rows.findIndex((r) => r.getAttribute('aria-current'))
  rows[Math.min(Math.max(from + by, 0), rows.length - 1)]?.focus()
}

function onKey(e: KeyboardEvent) {
  const action = shortcutAction(e)
  if (!action) return
  // The key is spent: it must not be typed into the box that just got the focus.
  e.preventDefault()
  ACTIONS[action]()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

const kbd = 'rounded border bg-muted px-1.5 py-0.5 font-sans text-xs'
</script>

<template>
  <button
    type="button"
    data-testid="open-shortcuts"
    class="mb-1 flex h-7 w-full items-center gap-2 rounded-md px-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
    @click="open = true"
  >
    <Keyboard class="size-4" />
    Shortcuts
    <kbd class="ml-auto rounded border px-1 font-sans">?</kbd>
  </button>

  <Modal
    v-if="open"
    title="Keyboard shortcuts"
    data-testid="shortcuts-dialog"
    close-testid="close-shortcuts"
    focus-close
    @close="open = false"
  >
    <dl class="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2">
      <template v-for="r in ROWS" :key="r.does">
        <dt data-testid="shortcut-keys" class="flex gap-1">
          <kbd v-for="k in r.keys" :key="k" :class="kbd">{{ k }}</kbd>
        </dt>
        <dd>{{ r.does }}</dd>
      </template>
    </dl>
    <h3 class="pt-1 text-xs font-medium text-muted-foreground">In a Diagram</h3>
    <dl class="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2">
      <template v-for="r in DIAGRAM_ROWS" :key="r.does">
        <dt data-testid="shortcut-keys" class="flex flex-wrap gap-1">
          <kbd v-for="k in r.keys" :key="k" :class="kbd">{{ k }}</kbd>
        </dt>
        <dd>{{ r.does }}</dd>
      </template>
    </dl>
    <h3 class="pt-1 text-xs font-medium text-muted-foreground">In a Diagram's Animation timeline</h3>
    <dl class="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2">
      <template v-for="r in ANIMATION_ROWS" :key="r.does">
        <dt data-testid="shortcut-keys" class="flex flex-wrap gap-1">
          <kbd v-for="k in r.keys" :key="k" :class="kbd">{{ k }}</kbd>
        </dt>
        <dd>{{ r.does }}</dd>
      </template>
    </dl>
    <p class="text-muted-foreground">
      The single keys work when you are not typing in a field or working in a Diagram. The browser's Back and Forward move between the places
      you have been.
    </p>
  </Modal>
</template>
