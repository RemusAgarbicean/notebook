<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { copyText } from '@/lib/clipboard'
import { indentCode, newLine } from './code-edit'
import { applyEdit, type Edit } from './editing'
import { highlight } from './highlight'
import { shortcut } from '@/lib/platform'

// A code box with a highlighted view: a Snippet's code, an Exercise's solution, an Error's message.
const props = defineProps<{ modelValue: string; label: string; language: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const editing = ref(!props.modelValue.trim())
const area = useTemplateRef('area')
const view = useTemplateRef('view')
const toggler = useTemplateRef('toggler')
// The spans come from the highlighter, which escapes the code.
const html = computed(() => highlight(props.modelValue, props.language))

function toggle() {
  editing.value = !editing.value
  nextTick(() => (editing.value ? area.value : toggler.value)?.focus())
}

function edit(change: (e: Edit) => Edit) {
  const el = area.value!
  applyEdit(el, change({ text: el.value, start: el.selectionStart, end: el.selectionEnd }))
}

// Escape leaves the box, so Tab typing an indent never traps the keyboard.
function onKeydown(e: KeyboardEvent) {
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === 'Escape') toggle()
  else if (e.key === 'Tab') edit((s) => indentCode(s, e.shiftKey))
  else if (e.key === 'Enter' && !e.shiftKey) edit(newLine)
  else return
  e.preventDefault()
}

const copied = ref('Copy')
async function copy() {
  if (await copyText(props.modelValue)) copied.value = 'Copied'
  else {
    // The clipboard refused: select the code, so the copy key finishes the job.
    if (view.value) getSelection()?.selectAllChildren(view.value)
    else area.value?.select()
    copied.value = `Press ${shortcut('C')}`
  }
  setTimeout(() => (copied.value = 'Copy'), 2000)
}

const button = 'h-6 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground'
</script>

<template>
  <section class="min-w-0">
    <div class="flex h-8 items-center">
      <h2 class="flex-1 text-xs font-medium text-muted-foreground">{{ label }}</h2>
      <button v-if="modelValue" type="button" data-testid="copy-field" :aria-label="`${copied} ${label}`" :class="button" @click="copy">
        {{ copied }}
      </button>
      <button ref="toggler" type="button" :aria-label="`${editing ? 'Done editing' : 'Edit'} ${label}`" :class="button" @click="toggle">
        {{ editing ? 'Done' : 'Edit' }}
      </button>
    </div>
    <!-- The text is typed in a see-through box over the same code highlighted, which gives the box its size. -->
    <div v-if="editing" class="code-editor rounded-md border bg-muted">
      <pre aria-hidden="true" class="code-text"><code class="hljs" v-html="html + '\n'" /></pre>
      <textarea
        ref="area"
        :value="modelValue"
        :aria-label="label"
        rows="4"
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
        wrap="off"
        placeholder="Tab indents. Esc leaves."
        class="code-text"
        @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
        @keydown="onKeydown"
      />
    </div>
    <div v-else class="markdown">
      <pre ref="view" data-testid="code-view" tabindex="0" :aria-label="label" class="[tab-size:4]"><code class="hljs" v-html="html" /></pre>
    </div>
  </section>
</template>

<style>
.code-editor {
  display: grid;
  min-height: 6rem;
  max-height: 70vh;
  overflow: auto;
}
.code-editor:focus-within {
  outline: 2px solid var(--ring);
  outline-offset: -1px;
}
/* Both layers must lay their text out alike, or the caret drifts from the colours. */
.code-editor > .code-text {
  grid-area: 1 / 1;
  min-width: max-content;
  margin: 0;
  padding: 0.5rem;
  font-family: ui-monospace, monospace;
  font-size: 0.875rem;
  line-height: 1.5;
  letter-spacing: normal;
  font-variant-ligatures: none;
  white-space: pre;
  tab-size: 4;
}
.code-editor code,
.code-editor code * {
  font: inherit;
}
.code-editor > textarea {
  width: 100%;
  min-width: 100%;
  height: 100%;
  overflow: hidden;
  resize: none;
  background: transparent;
  color: transparent;
  caret-color: var(--foreground);
  outline: none;
}
/* High contrast gives the text its own colour back, and must not show it twice. */
@media (forced-colors: active) {
  .code-editor > pre {
    visibility: hidden;
  }
}
@media print {
  .code-editor {
    max-height: none;
  }
}
</style>
