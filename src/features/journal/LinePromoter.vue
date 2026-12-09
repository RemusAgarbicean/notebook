<script setup lang="ts">
import { CircleQuestionMark, SquareCheck, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { vFocus } from '@/components/ui/dialog'
import { mentionFor } from '@/features/editor/mentions'
import { attendeesNamed, lineUnits, promoteLine, title as lineTitle, UNIT_SELECTOR } from './promote'
import { createRecord, deleteRecord, getRecord, sameRecord, transaction, type RecordRef, type Titled } from '@/core/records'
import { LABEL, slotsOf } from '@/core/relation-slots'
import { addToSlot, slotRecords } from '@/core/relations'

// A Journal entry's Notes, read view: a line pointed at or focused offers ☐ Task and ? Question (or T and Q),
// which make the Record from the line and append its Mention to the line. Lines are matched to the view by `lineUnits`.
const props = defineProps<{ view: HTMLElement | null; source: string; owner: RecordRef }>()
const emit = defineEmits<{ update: [value: string] }>()

type Kind = 'task' | 'open_question'
const ASK = slotsOf('open_question').find((s) => s.labelId === LABEL.askAbout)!
const ATTENDEES = slotsOf('journal_entry').find((s) => s.labelId === LABEL.attended)!
const attendees = computed(() => slotRecords(ATTENDEES, props.owner.id))

// Each promotable unit of the view gets its line and a tab stop. A view the lines don't match (raw HTML) gets none.
function mark() {
  const el = props.view
  if (!el) return
  const units = [...el.querySelectorAll<HTMLElement>(UNIT_SELECTOR)]
  const lines = lineUnits(props.source)
  if (units.length !== lines.length) return
  units.forEach((u, i) => {
    if (lines[i] === null) return
    u.dataset.line = String(lines[i])
    u.tabIndex = 0
    u.classList.add('promotable')
  })
}
// After the view has rendered the new text, which replaces its elements.
watch(() => [props.view, props.source], mark, { flush: 'post', immediate: true })

// The line the buttons sit by: the one pointed at or focused. Its place is measured in the wrapper, which is `relative`.
const active = ref<{ line: number; top: number; bottom: number } | null>(null)
const unitOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>('[data-line]') : null)
function show(e: Event) {
  const u = unitOf(e.target)
  if (u) active.value = { line: Number(u.dataset.line), top: u.offsetTop, bottom: u.offsetTop + u.offsetHeight }
}

const form = ref<{ kind: Kind; line: number; bottom: number; title: string; due: string; ask: Titled[] } | null>(null)
const error = ref('')
function open(kind: Kind) {
  const at = active.value
  if (!at) return
  const text = props.source.split('\n')[at.line]
  const named = attendeesNamed(text, attendees.value)
  const ask = kind === 'open_question' ? (named.length ? named : attendees.value.length === 1 ? attendees.value : []) : []
  form.value = { kind, line: at.line, bottom: at.bottom, title: lineTitle(text), due: '', ask }
  error.value = ''
}
function onKeydown(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey || !unitOf(e.target) || e.target !== unitOf(e.target)) return
  const kind = ({ t: 'task', q: 'open_question' } as const)[e.key.toLowerCase() as 't' | 'q']
  if (!kind) return
  e.preventDefault()
  show(e)
  open(kind)
}
const asked = (p: Titled) => !!form.value?.ask.some((a) => sameRecord(a, p))
function toggleAsk(p: Titled) {
  if (!form.value) return
  form.value.ask = asked(p) ? form.value.ask.filter((a) => !sameRecord(a, p)) : [...form.value.ask, p]
}

// Back to the line, so the keyboard goes on from where it was.
function close() {
  const line = form.value?.line
  form.value = null
  nextTick(() => props.view?.querySelector<HTMLElement>(`[data-line="${line}"]`)?.focus())
}

const undoButton = useTemplateRef('undoButton')
const done = ref<{ ref: RecordRef; title: string; kind: Kind; before: string; after: string; mention: string } | null>(null)
function create() {
  const f = form.value
  if (!f) return
  const line = props.source.split('\n')[f.line]
  try {
    // Both or neither: no Open question is left without the People to ask.
    const made = transaction(() => {
      const id = createRecord(f.kind, f.title, { notes: line.trim(), ...(f.kind === 'task' && f.due ? { due: f.due } : {}) })
      for (const p of f.ask) addToSlot(ASK, id, p)
      return { type: f.kind, id }
    })
    const title = getRecord(made.type, made.id)!.title
    const mention = mentionFor({ ...made, title })
    const after = promoteLine(props.source, f.line, mention)
    done.value = { ref: made, title, kind: f.kind, before: props.source, after, mention }
    emit('update', after)
    // The line can't be promoted again, so the focus goes to Undo.
    form.value = null
    nextTick(() => undoButton.value?.focus())
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
}

// Undo: the Record goes, with no "Deleted" notice of its own, and the line reads as it did. Text written since stays.
function undo() {
  const d = done.value
  if (!d) return
  deleteRecord(d.ref.type, d.ref.id, { undoable: false })
  emit('update', props.source === d.after ? d.before : props.source.replace(` → ${d.mention}`, ''))
  done.value = null
}
// The notice is about this entry only.
watch(() => props.owner.id, () => (done.value = null))
onBeforeUnmount(() => (form.value = null))

const button = 'flex h-6 items-center gap-1 rounded-md border bg-background px-2 text-xs shadow-sm hover:bg-accent hover:text-accent-foreground'
const box = 'h-7 rounded-md border bg-background px-2 text-xs'
defineExpose({ show, onKeydown, clear: () => !form.value && (active.value = null) })
</script>

<template>
  <div
    v-if="active && !form"
    data-testid="promote-buttons"
    class="absolute right-0 z-10 flex gap-1"
    :style="{ top: `${active.top}px` }"
  >
    <button type="button" data-testid="promote-task" aria-keyshortcuts="T" title="Make a Task from this line (T)" :class="button" @click="open('task')">
      <SquareCheck class="size-3.5" />
      Task
    </button>
    <button
      type="button"
      data-testid="promote-question"
      aria-keyshortcuts="Q"
      title="Make an Open question from this line (Q)"
      :class="button"
      @click="open('open_question')"
    >
      <CircleQuestionMark class="size-3.5" />
      Question
    </button>
  </div>

  <form
    v-if="form"
    data-testid="promote-form"
    :aria-label="form.kind === 'task' ? 'New Task from the line' : 'New Open question from the line'"
    class="absolute inset-x-0 z-20 flex flex-col gap-2 rounded-md border bg-popover p-2 text-popover-foreground shadow-md"
    :style="{ top: `${form.bottom}px` }"
    @submit.prevent="create"
    @keydown.esc.stop="close"
  >
    <input v-model="form.title" v-focus data-testid="promote-title" aria-label="Title" required :class="[box, 'w-full']" />
    <label v-if="form.kind === 'task'" class="flex items-center gap-2 text-xs">
      Due
      <input v-model="form.due" type="date" data-testid="promote-due" :class="box" />
    </label>
    <div v-else role="group" aria-label="Ask" class="flex flex-wrap items-center gap-1 text-xs">
      <span class="text-muted-foreground">Ask</span>
      <button
        v-for="p in attendees"
        :key="p.id"
        type="button"
        data-testid="promote-ask"
        :aria-pressed="asked(p)"
        class="h-6 rounded-md border px-2"
        :class="asked(p) ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'"
        @click="toggleAsk(p)"
      >
        {{ p.title }}
      </button>
      <span v-if="!attendees.length" class="text-muted-foreground">No Attendees yet</span>
    </div>
    <p v-if="error" role="alert" class="text-xs text-destructive">{{ error }}</p>
    <div class="flex justify-end gap-2">
      <button type="button" data-testid="promote-cancel" class="h-7 rounded-md px-2 text-xs hover:bg-accent" @click="close">Cancel</button>
      <button type="submit" data-testid="promote-create" class="h-7 rounded-md bg-primary px-3 text-xs text-primary-foreground">Create</button>
    </div>
  </form>

  <p v-if="done" data-testid="promote-done" role="status" class="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
    <span class="flex-1">{{ done.kind === 'task' ? 'Task' : 'Open question' }} “{{ done.title }}” created from the line.</span>
    <button ref="undoButton" type="button" data-testid="promote-undo" class="rounded-md px-2 hover:bg-accent hover:text-accent-foreground" @click="undo">Undo</button>
    <button type="button" aria-label="Dismiss" class="rounded-md p-1 hover:bg-accent" @click="done = null"><X class="size-3" /></button>
  </p>
</template>
