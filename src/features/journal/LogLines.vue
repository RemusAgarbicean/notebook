<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { addLogLine } from './log-lines'
import MentionList from '@/features/editor/MentionList.vue'
import type { RecordType } from '@/core/record-types'
import { updateRecord, type Rec } from '@/core/records'

// A log Journal entry: a box that adds a timestamped Log line to the end of its Notes, to keep adding through the day.
const props = defineProps<{ type: RecordType; id: number; record: Rec }>()
const text = ref('')
const field = useTemplateRef('field')
const mentions = useTemplateRef('mentions')

// While the Mention list is open, Enter picks from it instead of adding the line.
function onKeydown(e: KeyboardEvent) {
  if (mentions.value?.key(e)) e.preventDefault()
}

function add() {
  if (!text.value.trim()) return
  updateRecord(props.type, props.id, { notes: addLogLine(String(props.record.notes ?? ''), text.value) })
  text.value = ''
}
</script>

<template>
  <form v-if="record.kind === 'log'" data-testid="log-line-form" class="flex gap-2" @submit.prevent="add">
    <div class="relative min-w-0 flex-1">
      <input
        ref="field"
        v-model="text"
        data-testid="log-line"
        aria-label="Add a Log line"
        placeholder="Add a Log line: what happened? Type [[ to mention a Record. Enter adds it with the time."
        class="h-8 w-full rounded-md border bg-background px-2"
        @input="mentions?.update()"
        @keydown="onKeydown"
        @blur="mentions?.close()"
      />
      <MentionList ref="mentions" :field="field" />
    </div>
    <button type="submit" class="h-8 shrink-0 rounded-md border px-3 text-xs hover:bg-accent hover:text-accent-foreground">Add</button>
  </form>
</template>
