<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'
import { useElementSize } from '@vueuse/core'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { openRecord } from '@/app/navigation'
import { recordType } from '@/core/record-types'
import { getRecord } from '@/core/records'
import { borderClass, borderPx } from '@/features/diagram/model/borders'
import type { NodeData } from '@/features/diagram/model/canvas'
import { fillVars } from '@/features/diagram/model/fills'
import { boxLook } from '@/features/diagram/model/animation-look'
import { useAnimationLook } from '@/features/diagram/composables/animation-player'
import AnimationCallouts from './AnimationCallouts.vue'
import { useLabelEdit } from '@/features/diagram/composables/label-edit'
import { linkOf } from '@/features/diagram/model/links'
import ResizeHandles from './ResizeHandles.vue'
import { SHAPES, shapeLayout, shapeOf, type Shape } from '@/features/diagram/model/shapes'

// Vue Flow passes many more props than these; they must not land on the element.
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  id: string
  data: NodeData
  selected?: boolean
  sourcePosition?: Position
  targetPosition?: Position
}>()

const input = useTemplateRef('input')
const root = useTemplateRef('root')
const { editing, edit, commit, end } = useLabelEdit(props.id, input, root)

// A resized Node keeps its width and grows downwards with its text.
const size = computed(() =>
  props.data.width ? { width: `${props.data.width}px`, minHeight: `${props.data.height ?? 0}px`, maxWidth: 'none' } : {},
)
const MIN_SIZE = { width: 48, height: 28 }

// A shape drawn in SVG grows with its text so the text stays inside it (see shapeLayout); a resized one keeps its width.
// The size always comes from the text itself: while editing, from a hidden copy of what is being typed. Measured from
// the text box instead, which fills the Node, each widening of the Node would widen the box and so the Node again.
const text = useTemplateRef('text')
const textSize = useElementSize(text, undefined, { box: 'border-box' })
const typed = ref('')
watch(editing, (on) => on && (typed.value = props.data.label))
const name = computed(() => shapeOf(props.data.shape))
const shape = computed((): Shape => SHAPES[name.value])
// The border's width; the root's style hands it to the CSS border and the shape outline.
const line = computed(() => borderPx(props.data.borderWidth, !!link.value))
const fit = computed(() =>
  shapeLayout(name.value, { width: textSize.width.value, height: textSize.height.value }, props.data.width ? { width: props.data.width, height: props.data.height } : undefined, line.value),
)
const fitStyle = computed(() => {
  if (!fit.value) return {}
  const { padding, width, height } = fit.value
  // Never narrower than any Node: 4rem, the min-width in diagram.css, which this one overrides.
  return { padding: padding.map((p) => `${p}px`).join(' '), minWidth: `${Math.max(width, 64)}px`, minHeight: `${height}px`, maxWidth: 'none' }
})
// The outline is drawn on the Node's real size, half a line in, so the line falls inside the box as a CSS border does.
const box = useElementSize(root, undefined, { box: 'border-box' })
const drawing = computed(() => {
  const [w, h] = [box.width.value, shape.value.below ? fit.value!.figure : box.height.value]
  return fit.value && w > 0 && h > 0 ? shape.value.draw(w - line.value, h - line.value, line.value) : null
})

const link = computed(() => linkOf(props.data))
// While an Animation plays: shown or not, size, glow and fill.
const animated = useAnimationLook(() => `n:${props.id}`)
const motion = computed(() => boxLook(animated.look.value, props.data.fill, 'var(--dg-node)', animated.styles.value, animated.lit.value))
// A linked Node shows its Record's title as it is now; the saved label is only the fallback.
const label = computed(() => (link.value && getRecord(link.value.type, link.value.id)?.title) || props.data.label)

// A linked Node's text is its Record's title: double-clicking opens the Record instead.
const open = () => (link.value ? openRecord(link.value.type, link.value.id) : edit())
</script>

<template>
  <div
    ref="root"
    data-testid="diagram-node"
    data-edit
    class="diagram-node"
    :class="[name, borderClass(data.border), { linked: link, shaped: fit, open: drawing && !drawing.fill.length }]"
    :style="[fillVars(data.fill), size, fitStyle, { '--node-line-width': `${line}px` }, motion.style]"
    @dblclick="open"
  >
    <svg v-if="drawing" class="shape-outline" :width="box.width.value" :height="box.height.value" :style="{ top: `-${line}px`, left: `-${line}px` }" aria-hidden="true">
      <g :transform="`translate(${line / 2} ${line / 2})`">
        <path v-for="(d, i) in drawing.fill" :key="i" class="shape-fill" :d="d" />
        <path v-if="drawing.line" class="shape-line" :d="drawing.line" />
      </g>
    </svg>
    <Handle type="target" :position="targetPosition ?? Position.Top" />
    <!-- nodrag/nopan: typing and selecting text must not move the Node or the canvas. -->
    <!-- Enter ends the edit; Shift+Enter is a line break. -->
    <textarea
      v-if="editing"
      ref="input"
      aria-label="Node text"
      class="node-text-input nodrag nopan bg-transparent outline-none"
      rows="1"
      :style="fit && { minWidth: 0, maxWidth: `${shape.text}px` }"
      @input="typed = ($event.target as HTMLTextAreaElement).value"
      @blur="commit"
      @keydown.enter.exact.prevent="end(true)"
      @keydown.esc.stop="end(false)"
    />
    <!-- While editing, the hidden copy of the text that sizes a shaped Node. -->
    <!-- With the space the shown text below starts with (from its line breaks, after the link icon's place), so both measure the same. -->
    <span v-if="editing && fit" ref="text" aria-hidden="true" class="node-text invisible absolute" :style="{ maxWidth: `${shape.text}px` }">{{ ` ${typed || ' '}` }}</span>
    <span v-if="!editing" ref="text" class="node-text" :style="fit && { maxWidth: `${shape.text}px` }">
      <component :is="recordType(link.type).icon" v-if="link" class="mr-1 inline size-3.5 align-text-bottom" />
      {{ label || ' ' }}
    </span>
    <Handle type="source" :position="sourcePosition ?? Position.Bottom" />
    <ResizeHandles v-if="selected" :id="id" :min="MIN_SIZE" :aspect="shape.aspect" />
    <AnimationCallouts :look="animated.look.value" :styles="animated.styles.value" />
  </div>
</template>

<style>
/* The shapes drawn in SVG: the outline takes the place of the Node's border and background. */
.diagram-node.shaped {
  border-color: transparent;
  background: none;
}
/* One with nothing to fill (a bracket) has the fill, if any, behind its text, as a text note does. */
.diagram-node.open {
  --node-bg: var(--fill-light, transparent);
  background: var(--node-bg);
}
.dark .diagram-canvas:not(.export-light) .diagram-node.open,
.diagram-canvas.export-dark .diagram-node.open {
  --node-bg: var(--fill-dark, transparent);
}
.shape-outline {
  position: absolute;
  z-index: -1;
  overflow: visible;
  pointer-events: none;
}
.shape-fill,
.shape-line {
  fill: var(--node-bg);
  stroke: var(--node-line);
  stroke-width: var(--node-line-width);
  stroke-dasharray: var(--node-dash);
  stroke-linecap: round;
}
.shape-line {
  fill: none;
}
</style>
