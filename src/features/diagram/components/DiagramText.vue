<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { applyEdit, type Edit } from '@/features/editor/editing'
import { FORMAT, formatKey } from '@/features/editor/format'
import FormatBar, { type FormatAction } from '@/features/editor/FormatBar.vue'
import { renderMarkdown } from '@/features/editor/markdown'
import { useLabelEdit } from '@/features/diagram/composables/label-edit'
import type { NodeData } from '@/features/diagram/model/canvas'
import { fillVars } from '@/features/diagram/model/fills'
import { boxLook } from '@/features/diagram/model/animation-look'
import { useAnimationLook } from '@/features/diagram/composables/animation-player'
import AnimationCallouts from './AnimationCallouts.vue'
import ResizeHandles from './ResizeHandles.vue'

// A Text: a note on the canvas, written in Markdown and shown formatted. It has no handles, so nothing connects to it.
// A double-click (or Enter) opens it for writing; Esc, Ctrl+Enter or a click elsewhere puts the text back, formatted.
defineOptions({ inheritAttrs: false })
const props = defineProps<{ id: string; data: NodeData; selected?: boolean }>()

const input = useTemplateRef('input')
const root = useTemplateRef('root')
// While an Animation plays: shown or not, size, glow and fill.
const animated = useAnimationLook(() => `n:${props.id}`)
const motion = computed(() => boxLook(animated.look.value, props.data.fill, 'transparent', animated.styles.value, animated.lit.value))
const { editing, edit, commit, end } = useLabelEdit(props.id, input, root)

const size = computed(() => ({ width: `${props.data.width ?? TEXT_WIDTH}px`, minHeight: props.data.height ? `${props.data.height}px` : undefined }))

// The formatting a note on a Diagram can hold: no Mentions or Images, which belong to a Record's notes.
const ONLY: FormatAction[] = ['bold', 'italic', 'code', 'link', 'heading', 'bullet', 'number', 'task']
function change(transform: (s: Edit) => Edit | null) {
  const el = input.value!
  const next = transform({ text: el.value, start: el.selectionStart, end: el.selectionEnd })
  if (next) applyEdit(el, next)
  return !!next
}
const run = (action: FormatAction) => change(FORMAT[action as keyof typeof FORMAT])
function onKey(e: KeyboardEvent) {
  if (formatKey(e, change)) return e.preventDefault()
  // Esc keeps what was written: a note is too long to lose to a stray key, unlike a Node's one line.
  if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
    e.preventDefault()
    e.stopPropagation()
    end(true)
  }
}
</script>

<script lang="ts">
/** The width of a new Text, and the smallest a Text can be made. */
export const TEXT_WIDTH = 240
const MIN_SIZE = { width: 80, height: 32 }
const PLACEHOLDER = '<p class="placeholder">Double-click to write</p>'
</script>

<template>
  <div ref="root" data-testid="diagram-text" class="diagram-text" :class="{ filled: data.fill || motion.filled, editing }" :style="[fillVars(data.fill), size, motion.style]">
    <template v-if="editing">
      <FormatBar :only="ONLY" class="nodrag nopan" @run="run" />
      <!-- nodrag/nopan/nowheel: typing, selecting and scrolling the text must not move the Text or the canvas. -->
      <textarea
        ref="input"
        aria-label="Text"
        rows="4"
        class="nodrag nopan nowheel field-sizing-content w-full resize-none bg-transparent font-mono text-xs outline-none"
        @blur="commit"
        @keydown="onKey"
      />
    </template>
    <!-- data-edit: a double-click here, or Enter on the selected Text, opens it for writing. renderMarkdown sanitizes. -->
    <div v-else data-edit class="markdown diagram-text-body" @dblclick="edit()" v-html="renderMarkdown(data.label) || PLACEHOLDER" />
    <ResizeHandles v-if="selected && !editing" :id="id" :min="MIN_SIZE" />
    <AnimationCallouts :look="animated.look.value" :styles="animated.styles.value" />
  </div>
</template>

<style>
.diagram-text {
  position: relative;
  padding: 0.375rem 0.5rem;
  border: 1px dashed transparent;
  border-radius: 0.375rem;
  color: var(--fill-text, var(--dg-text));
  font-size: 0.75rem;
  line-height: 1.4;
  text-align: left;
}
.diagram-text.filled {
  background: var(--fill-light);
}
.dark .diagram-canvas:not(.export-light) .diagram-text.filled,
.diagram-canvas.export-dark .diagram-text.filled {
  background: var(--fill-dark);
}
/* Where the Text is, while it has no fill: shown on hover, on selection and while writing, never in a picture. */
.diagram-canvas:not(.exporting) .diagram-text:hover,
.diagram-canvas:not(.exporting) .vue-flow__node.selected .diagram-text,
.diagram-text.editing {
  border-color: var(--dg-border);
}
.diagram-text.editing {
  background: var(--dg-node);
}
.diagram-text-body > :first-child {
  margin-top: 0;
}
.diagram-text-body > :last-child {
  margin-bottom: 0;
}
.diagram-text-body .placeholder {
  color: var(--dg-border);
  font-style: italic;
}
</style>
