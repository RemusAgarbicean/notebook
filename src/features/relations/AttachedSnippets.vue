<script setup lang="ts">
import { Code } from 'lucide-vue-next'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import CodeField from '@/features/editor/CodeField.vue'
import { openRecord } from '@/app/navigation'
import type { RecordType } from '@/core/record-types'
import { createRecord, getRecord, rows, transaction, updateRecord, type Rec } from '@/core/records'
import { LABEL } from '@/core/relation-slots'
import { addRelation, attached } from '@/core/relations'

// The Snippets attached to a Concept, each editable in place, and the form that writes a new one.
const props = defineProps<{ type: RecordType; id: number; record?: unknown }>()

const snippets = computed(() =>
  attached(props, 'snippet').flatMap((s): Rec[] => {
    const snippet = getRecord('snippet', s.id)
    return snippet ? [snippet] : []
  }),
)

// A new Snippet is most likely in the language of the last one.
const lastLanguage = () =>
  rows<{ language: string }>("select language from snippet where language <> '' order by updated_at desc, id desc limit 1")[0]?.language ?? ''
const title = ref('')
const language = ref(lastLanguage())
const section = useTemplateRef('section')

async function add() {
  if (!title.value.trim() || !language.value.trim()) return
  // Both or neither: no Snippet is left behind outside its Concept.
  const id = transaction(() => {
    const id = createRecord('snippet', title.value, { language: language.value })
    addRelation({ type: 'snippet', id }, LABEL.about, props)
    return id
  })
  title.value = ''
  await nextTick()
  section.value?.querySelector<HTMLElement>(`[data-snippet="${id}"] textarea`)?.focus()
}

function setLanguage(s: Rec, e: Event) {
  const input = e.target as HTMLInputElement
  // A Snippet's language is required: an emptied box goes back to what is saved.
  if (input.value.trim()) updateRecord('snippet', s.id, { language: input.value })
  else input.value = String(s.language)
}

const box = 'h-7 rounded-md border bg-background px-2 text-xs'
</script>

<template>
  <section ref="section" data-testid="attached-snippets" aria-label="Snippets" class="flex flex-col gap-3">
    <div v-for="s in snippets" :key="s.id" data-testid="attached-snippet" :data-snippet="s.id">
      <div class="flex items-center gap-2">
        <button type="button" class="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-medium hover:underline" @click="openRecord('snippet', s.id)">
          <Code class="size-4 shrink-0 text-muted-foreground" />
          <span class="truncate">{{ s.title }}</span>
        </button>
        <input
          :value="s.language"
          list="all-languages"
          :aria-label="`Language of ${s.title}`"
          placeholder="Language"
          :class="[box, 'w-32']"
          @change="setLanguage(s, $event)"
        />
      </div>
      <CodeField
        label="Code"
        :language="String(s.language)"
        :model-value="String(s.code ?? '')"
        @update:model-value="updateRecord('snippet', s.id, { code: $event })"
      />
    </div>
    <form data-testid="new-concept-snippet" class="flex gap-2" @submit.prevent="add">
      <input v-model="title" aria-label="New Snippet" placeholder="+ Snippet" required :class="[box, 'min-w-0 flex-1']" />
      <input v-model="language" aria-label="Language of the new Snippet" list="all-languages" placeholder="Language" required :class="[box, 'w-32']" />
      <button type="submit" class="h-7 shrink-0 rounded-md border px-2 text-xs hover:bg-accent hover:text-accent-foreground">Add</button>
    </form>
  </section>
</template>
