<script setup lang="ts">
import Button from '@/components/ui/Button.vue'
import Modal from '@/components/ui/Modal.vue'
import { Upload } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { vFocus } from '@/components/ui/dialog'
import { openRecord } from '@/app/navigation'
import type { RecordType } from '@/core/record-types'
import { createRecord, listRecords } from '@/core/records'
import { readDiagramFile } from '@/features/diagram/model/diagram-file'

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
  <Button
    variant="icon"
    data-testid="diagram-import-open"
    aria-label="Import a Diagram"
    title="Import a Diagram from a Diagram file (.json)"
    @click="start"
  >
    <Upload class="size-3.5" />
  </Button>

  <Modal
    v-if="open"
    title="Import a Diagram"
    data-testid="diagram-import-dialog"
    class="max-w-xl"
    @close="open = false"
  >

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
        {{ plural(read.counts.nodes, 'Node') }}, {{ plural(read.counts.edges, 'Edge') }}, {{ plural(read.counts.frames, 'Frame') }}<template v-if="read.counts.texts">, {{ plural(read.counts.texts, 'Text') }}</template><template v-if="read.counts.dividers">, {{ plural(read.counts.dividers, 'Divider') }}</template><template v-if="read.counts.cues">, an Animation of {{ plural(read.counts.cues, 'Cue') }}</template>
      </p>
      <p v-if="read.unlinked.length" class="text-muted-foreground">
        Not in the Notebook, so plain text instead of linked: {{ read.unlinked.join(', ') }}
      </p>
    </div>

    <footer class="flex items-center justify-end gap-2 border-t pt-3">
      <Button @click="open = false">Cancel</Button>
      <Button
        variant="primary"
        data-testid="diagram-import-save"
        :disabled="!read"
        @click="save"
      >
        Import
      </Button>
    </footer>
  </Modal>
</template>
