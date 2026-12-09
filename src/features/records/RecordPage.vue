<script setup lang="ts">
import { ArrowDown, ArrowUp, CircleAlert, ExternalLink, GripVertical, LayoutList, RotateCcw, Trash2, X } from 'lucide-vue-next'
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import CodeField from '@/features/editor/CodeField.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import CopyMarkdown from './CopyMarkdown.vue'
import DiagramCanvas from '@/features/diagram/components/DiagramCanvas.vue'
import DuplicateButton from './DuplicateButton.vue'
import { inDiagrams } from '@/features/diagram/model/links'
import { LANGUAGES } from '@/features/editor/highlight'
import MarkdownField from '@/features/editor/MarkdownField.vue'
import { current } from '@/app/navigation'
import { moveBlock, pageBlocks, resetPageOrder } from './page-layout'
import { PAGE_SECTIONS } from './page-sections'
import PinToggle from './PinToggle.vue'
import { RECORD_FIELDS } from '@/core/record-fields'
import { recordType, type RecordType } from '@/core/record-types'
import {
  addTag,
  deleteRecord,
  getRecord,
  listTags,
  recordTags,
  removeTag,
  updateRecord,
  type Patch,
  type Value,
} from '@/core/records'
import { getTemplate, templateKey, untouched } from '@/app/templates'

// The parent keys this component by Record, so local state starts fresh for each one.
const props = defineProps<{ type: RecordType; id: number }>()

const record = computed(() => getRecord(props.type, props.id))
const info = computed(() => ({ ...recordType(props.type), ...RECORD_FIELDS[props.type] }))
const fields = computed(() => info.value.fields.filter((f) => f.kind !== 'hidden'))
const tags = computed(() => recordTags(props.type, props.id))
const fieldSections = computed(() => PAGE_SECTIONS.filter((s) => s.slot === 'fields' && (!s.types || s.types.includes(props.type))))
const blocks = computed(() => pageBlocks(props.type))

// Arrange: the blocks move by their bars, by drag and drop or the arrow buttons; each move is saved for the type.
const arranging = ref(false)
const dragging = ref<string | null>(null)
const dragOver = ref<string | null>(null)
function onDragStart(key: string, e: DragEvent) {
  if (!arranging.value) return
  dragging.value = key
  e.dataTransfer?.setData('text/plain', key)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDragOver(key: string, e: DragEvent) {
  if (!dragging.value) return
  e.preventDefault()
  dragOver.value = key
}
// Dropped on a block: the dragged one takes its place, above it when it came from below and below it when it came from above.
function onDrop(key: string, e: DragEvent) {
  const from = dragging.value
  dragging.value = dragOver.value = null
  if (!from || from === key) return
  e.preventDefault()
  const keys = blocks.value.map((b) => b.key)
  const down = keys.indexOf(from) < keys.indexOf(key)
  moveBlock(props.type, from, down ? (keys[keys.indexOf(key) + 1] ?? null) : key)
}

const error = ref('')

function save(name: string, value: Value | boolean, input?: HTMLInputElement) {
  try {
    const patch: Patch = { [name]: value }
    // A Journal entry whose notes are still untouched takes the template of its new kind.
    if (name === 'kind' && untouched(record.value?.notes ?? '')) patch.notes = getTemplate(templateKey(props.type, value))
    updateRecord(props.type, props.id, patch)
    error.value = ''
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
    // The refused value is not what is saved, so show the saved one again.
    if (input) input.value = String(record.value?.[name] ?? '')
  }
}
const onChange = (name: string, e: Event) => {
  const input = e.target as HTMLInputElement
  save(name, input.type === 'checkbox' ? input.checked : input.value, input)
}

function addTagFrom(e: Event) {
  const input = e.target as HTMLInputElement
  addTag(props.type, props.id, input.value)
  input.value = ''
}

// Delete asks first, in a dialog.
const deleting = ref(false)
const usedIn = computed(() => (deleting.value ? inDiagrams(props).length : 0))
function remove() {
  deleting.value = false
  deleteRecord(props.type, props.id)
  current.value = null
}

const isWebUrl = (v: Value | undefined): v is string => typeof v === 'string' && /^https?:\/\//i.test(v)
const when = (iso: Value | undefined) => (iso ? new Date(String(iso)).toLocaleString() : '')

// A Record nobody has edited yet was just created: its title is ready to be typed over.
// One that already has its title (made in the palette or a picker) starts at its empty required field instead.
const title = useTemplateRef('title')
const page = useTemplateRef('page')
/** Moves the focus to the first required field that is still empty; false when there is none. */
function leadToRequired() {
  const empty = page.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
  empty?.focus()
  return !!empty
}
onMounted(() => {
  const r = record.value
  if (!r) return
  const fresh = r.created_at === r.updated_at
  if (!(fresh && r.title === `New ${info.value.singular}`) && leadToRequired()) return
  if (fresh) {
    title.value?.focus()
    title.value?.select()
  }
})

const input = 'h-8 w-full rounded-md border bg-background px-2 disabled:opacity-50'
const headerButton = 'flex h-7 items-center gap-1 rounded-md px-2 text-xs hover:bg-accent hover:text-accent-foreground'
const barButton = 'rounded-md p-1 hover:bg-accent hover:text-accent-foreground disabled:opacity-30'
</script>

<template>
  <p v-if="!record" class="p-4 text-muted-foreground">Select a Record to see its page.</p>
  <article v-else ref="page" class="mx-auto flex max-w-3xl min-w-0 flex-col gap-4 p-6">
    <header class="flex items-center gap-2 text-muted-foreground">
      <component :is="info.icon" class="size-4" />
      <span class="flex-1">{{ info.singular }}</span>
      <button
        v-if="arranging"
        type="button"
        data-testid="reset-layout"
        :title="`Put every ${info.singular} page back in the order it came with`"
        :class="headerButton"
        @click="resetPageOrder(type)"
      >
        <RotateCcw class="size-3.5" />
        Reset
      </button>
      <button
        type="button"
        data-testid="arrange-page"
        :aria-pressed="arranging"
        :title="arranging ? 'Done arranging' : `Arrange the blocks of every ${info.singular} page`"
        :class="[headerButton, arranging && 'bg-accent text-accent-foreground']"
        @click="arranging = !arranging"
      >
        <LayoutList class="size-3.5" />
        {{ arranging ? 'Done' : 'Arrange' }}
      </button>
      <PinToggle :type="type" :id="id" />
      <CopyMarkdown :type="type" :id="id" />
      <DuplicateButton :type="type" :id="id" />
      <button
        type="button"
        data-testid="delete-record"
        class="flex h-7 items-center gap-1 rounded-md px-2 text-xs hover:bg-accent hover:text-destructive"
        @click="deleting = true"
      >
        <Trash2 class="size-3.5" />
        Delete
      </button>
    </header>
    <ConfirmDialog
      v-if="deleting"
      data-testid="confirm-dialog"
      :title="`Delete the ${info.singular} &quot;${record.title}&quot;?`"
      confirm-label="Delete"
      destructive
      @confirm="remove"
      @cancel="deleting = false"
    >
      <p class="text-muted-foreground">
        Its Relations and Tags go with it. Undo is offered right after; later only a Backup brings it back.
        <template v-if="usedIn">
          It is used in {{ usedIn }} {{ usedIn > 1 ? 'Diagrams' : 'Diagram' }}; its Nodes there become free text.
        </template>
      </p>
    </ConfirmDialog>

    <input
      ref="title"
      data-testid="record-title"
      aria-label="Title"
      :value="record.title"
      :title="record.title"
      class="w-full rounded-md bg-transparent text-2xl font-semibold"
      @change="onChange('title', $event)"
      @keydown.enter="leadToRequired"
    />
    <p v-if="error" role="alert" class="text-destructive">{{ error }}</p>

    <!-- The blocks in this type's saved order. Arranging shows each with a bar to move it by, its content out of reach. -->
    <section
      v-for="(b, i) in blocks"
      :key="b.key"
      data-testid="page-block"
      :data-block="b.key"
      :aria-label="arranging ? b.label : undefined"
      :class="arranging && ['rounded-md border border-dashed p-2', dragOver === b.key && 'border-primary bg-accent/40']"
      :draggable="arranging"
      @dragstart="onDragStart(b.key, $event)"
      @dragover="onDragOver(b.key, $event)"
      @dragleave="dragOver = dragOver === b.key ? null : dragOver"
      @drop="onDrop(b.key, $event)"
      @dragend="dragging = dragOver = null"
    >
      <div v-if="arranging" data-testid="block-bar" class="mb-2 flex h-7 cursor-grab items-center gap-1 text-xs text-muted-foreground">
        <GripVertical class="size-4 shrink-0" />
        <span data-testid="block-label" class="flex-1 font-medium">{{ b.label }}</span>
        <button
          type="button"
          data-testid="block-up"
          :aria-label="`Move up: ${b.label}`"
          :disabled="i === 0"
          :class="barButton"
          @click="moveBlock(type, b.key, blocks[i - 1].key)"
        >
          <ArrowUp class="size-4" />
        </button>
        <button
          type="button"
          data-testid="block-down"
          :aria-label="`Move down: ${b.label}`"
          :disabled="i === blocks.length - 1"
          :class="barButton"
          @click="moveBlock(type, b.key, blocks[i + 2]?.key ?? null)"
        >
          <ArrowDown class="size-4" />
        </button>
      </div>
      <div :inert="arranging || undefined" :class="arranging && 'pointer-events-none opacity-70'">
        <div v-if="b.key === 'fields'" class="flex flex-col gap-1">
          <template v-for="f in fields" :key="f.name">
            <label v-if="f.kind !== 'markdown' && f.kind !== 'code'" class="flex min-h-8 items-center gap-2">
              <span class="w-28 shrink-0 text-muted-foreground">{{ f.label }}</span>
              <input
                v-if="f.kind === 'checkbox'"
                type="checkbox"
                :data-testid="`field-${f.name}`"
                :checked="!!record[f.name]"
                class="size-4"
                @change="onChange(f.name, $event)"
              />
              <select
                v-else-if="f.kind === 'choice'"
                :data-testid="`field-${f.name}`"
                :value="record[f.name]"
                :class="input"
                @change="onChange(f.name, $event)"
              >
                <option v-for="o in f.options" :key="o" :value="o">{{ o }}</option>
              </select>
              <input
                v-else
                :type="f.kind"
                :list="f.name === 'language' ? 'all-languages' : undefined"
                :data-testid="`field-${f.name}`"
                :value="record[f.name]"
                :required="f.required"
                :aria-invalid="f.required && !record[f.name] ? 'true' : undefined"
                :class="[input, 'aria-invalid:border-destructive']"
                @change="onChange(f.name, $event)"
              />
              <span
                v-if="f.required && !record[f.name]"
                class="flex shrink-0 items-center gap-1 text-xs text-destructive"
              >
                <CircleAlert class="size-3.5" />
                Required
              </span>
              <a
                v-if="f.kind === 'url' && isWebUrl(record[f.name])"
                :href="String(record[f.name])"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="`Open ${f.label}`"
                class="shrink-0 text-muted-foreground hover:text-foreground"
              >
                <ExternalLink class="size-4" />
              </a>
            </label>
          </template>

          <datalist id="all-languages">
            <option v-for="l in LANGUAGES" :key="l" :value="l" />
          </datalist>

          <component
            :is="s.component"
            v-for="(s, i) in fieldSections"
            :key="i"
            :type="type"
            :id="id"
            :record="record"
            v-bind="s.props"
          />

          <div class="flex min-h-8 items-center gap-2">
            <span class="w-28 shrink-0 text-muted-foreground">Tags</span>
            <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1">
              <span
                v-for="t in tags"
                :key="t.id"
                data-testid="record-tag"
                class="flex h-6 max-w-full items-center gap-1 rounded-md bg-secondary pl-2 pr-1 text-xs text-secondary-foreground"
              >
                <span class="truncate">{{ t.name }}</span>
                <button
                  type="button"
                  :aria-label="`Remove Tag ${t.name}`"
                  class="shrink-0 rounded hover:bg-background"
                  @click="removeTag(type, id, t.id)"
                >
                  <X class="size-3" />
                </button>
              </span>
              <input
                data-testid="tag-input"
                aria-label="Add Tag"
                placeholder="Add Tag"
                list="all-tags"
                class="h-6 w-28 rounded-md border bg-background px-2 text-xs"
                @keydown.enter="addTagFrom"
              />
              <datalist id="all-tags">
                <option v-for="t in listTags()" :key="t.id" :value="t.name" />
              </datalist>
            </div>
          </div>
        </div>

        <MarkdownField
          v-else-if="b.key === 'notes'"
          data-testid="notes"
          label="Notes"
          :owner="{ type, id }"
          :promote="type === 'journal_entry'"
          :rendered="type === 'journal_entry' && record.kind === 'log'"
          :model-value="record.notes"
          @update:model-value="save('notes', $event)"
        />

        <DiagramCanvas v-else-if="b.key === 'canvas'" :id="id" :record="record" />

        <template v-else-if="b.field">
          <CodeField
            v-if="b.field.kind === 'code'"
            :data-testid="`field-${b.field.name}`"
            :label="b.field.label"
            :language="String(record.language ?? '')"
            :model-value="String(record[b.field.name] ?? '')"
            @update:model-value="save(b.field.name, $event)"
          />
          <MarkdownField
            v-else
            :data-testid="`field-${b.field.name}`"
            :label="b.field.label"
            :owner="{ type, id }"
            :model-value="String(record[b.field.name] ?? '')"
            @update:model-value="save(b.field.name, $event)"
          />
        </template>

        <component
          :is="b.section.component"
          v-else-if="b.section"
          :type="type"
          :id="id"
          :record="record"
          v-bind="b.section.props"
        />
      </div>
    </section>

    <footer class="border-t pt-2 text-xs text-muted-foreground">
      Created {{ when(record.created_at) }} · Updated {{ when(record.updated_at) }}
      <template v-if="record.done_at"> · Done {{ when(record.done_at) }}</template>
      <template v-if="record.answered_at"> · Answered {{ when(record.answered_at) }}</template>
    </footer>
  </article>
</template>
