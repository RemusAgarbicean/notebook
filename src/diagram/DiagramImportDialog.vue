<script setup lang="ts">
import { Upload, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { vDialog, vFocus } from '../dialog'
import { openRecord } from '../navigation'
import type { RecordType } from '../record-types'
import { createRecord, listRecords } from '../records'
import { readDiagramFile } from './diagram-file'

// The Diagrams list's "Import…" button and its dialog: paste a Diagram file or pick one, check it, and it becomes a new Diagram.
const open = ref(false)
const text = ref('')

// A link finds its Record by title, as the sidebar search would: case and outer spaces aside.
function find(type: RecordType, title: string) {
  const wanted = title.toLocaleLowerCase()
  return listRecords(type, { texts: false }).find((r) => r.title.trim().toLocaleLowerCase() === wanted)?.id
}
const result = computed(() => (open.value && text.value.trim() ? readDiagramFile(text.value, find) : null))
const read = computed(() => (result.value && !('errors' in result.value) ? result.value : null))
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

function start() {
  text.value = ''
  open.value = true
}
async function pick(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file) text.value = await file.text()
}
function save() {
  const { title, notes, canvas } = read.value!
  open.value = false
  openRecord('diagram', createRecord('diagram', title, { notes, canvas }))
}
</script>

<template>
  <button
    type="button"
    data-testid="diagram-import-open"
    aria-label="Import a Diagram"
    title="Import a Diagram from a Diagram file (.json)"
    class="flex size-7 shrink-0 items-center justify-center rounded-md border hover:bg-accent hover:text-accent-foreground"
    @click="start"
  >
    <Upload class="size-3.5" />
  </button>

  <div
    v-if="open"
    v-dialog
    class="fixed inset-0 z-30 flex items-center justify-center bg-black/50 p-4 text-sm text-foreground"
    @click.self="open = false"
    @keydown.esc="open = false"
  >
    <div
      data-testid="diagram-import-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="diagram-import-title"
      class="flex max-h-full w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-lg border bg-background p-4 shadow-lg"
    >
      <header class="flex items-center">
        <h2 id="diagram-import-title" class="flex-1 font-semibold">Import a Diagram</h2>
        <button type="button" aria-label="Close" class="rounded-md p-1 hover:bg-accent" @click="open = false">
          <X class="size-4" />
        </button>
      </header>

      <p class="text-muted-foreground">Paste a Diagram file or pick one. It becomes a new Diagram; nothing else in the Notebook changes.</p>
      <textarea
        v-model="text"
        v-focus
        data-testid="diagram-import-text"
        aria-label="Diagram file to import"
        rows="8"
        spellcheck="false"
        class="w-full shrink-0 rounded-md border bg-background p-2 font-mono text-xs"
      />
      <input
        type="file"
        accept=".json,application/json"
        data-testid="diagram-import-file"
        aria-label="Diagram file to import"
        class="text-xs file:mr-2 file:h-7 file:rounded-md file:border file:border-solid file:bg-background file:px-2 file:font-medium"
        @change="pick"
      />

      <div v-if="result && 'errors' in result" role="alert" data-testid="diagram-import-errors" class="text-destructive">
        <p class="font-medium">This file can't be imported:</p>
        <ul class="list-disc pl-5 font-mono text-xs">
          <li v-for="e in result.errors" :key="e">{{ e }}</li>
        </ul>
      </div>
      <div v-else-if="read" data-testid="diagram-import-summary" class="flex flex-col gap-1">
        <p>
          <span class="font-medium">{{ read.title }}</span>:
          {{ plural(read.counts.nodes, 'Node') }}, {{ plural(read.counts.edges, 'Edge') }}, {{ plural(read.counts.frames, 'Frame') }}
        </p>
        <p v-if="read.unlinked.length" class="text-muted-foreground">
          Not in the Notebook, so plain text instead of linked: {{ read.unlinked.join(', ') }}
        </p>
      </div>

      <footer class="flex items-center justify-end gap-2 border-t pt-3">
        <button type="button" class="h-7 rounded-md border px-3 font-medium hover:bg-accent" @click="open = false">Cancel</button>
        <button
          type="button"
          data-testid="diagram-import-save"
          :disabled="!read"
          class="h-7 rounded-md bg-primary px-3 font-medium text-primary-foreground disabled:opacity-50"
          @click="save"
        >
          Import
        </button>
      </footer>
    </div>
  </div>
</template>
