<script setup lang="ts">
import { ref } from 'vue'
import { addLogLine } from './log-lines'
import type { RecordType } from './record-types'
import { updateRecord, type Rec } from './records'

// A log Journal entry: a box that adds a timestamped Log line to the end of its Notes, to keep adding through the day.
const props = defineProps<{ type: RecordType; id: number; record: Rec }>()
const text = ref('')

function add() {
  if (!text.value.trim()) return
  updateRecord(props.type, props.id, { notes: addLogLine(String(props.record.notes ?? ''), text.value) })
  text.value = ''
}
</script>

<template>
  <form v-if="record.kind === 'log'" data-testid="log-line-form" class="flex gap-2" @submit.prevent="add">
    <input
      v-model="text"
      data-testid="log-line"
      aria-label="Add a Log line"
      placeholder="Add a Log line: what happened? Enter adds it with the time."
      class="h-8 min-w-0 flex-1 rounded-md border bg-background px-2"
    />
    <button type="submit" class="h-8 shrink-0 rounded-md border px-3 text-xs hover:bg-accent hover:text-accent-foreground">Add</button>
  </form>
</template>
