<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { borderClass, borderPx } from '@/features/diagram/model/borders'
import type { NodeData } from '@/features/diagram/model/canvas'
import { fillVars } from '@/features/diagram/model/fills'
import { boxLook } from '@/features/diagram/model/animation-look'
import { useAnimationLook } from '@/features/diagram/composables/animation-player'
import AnimationCallouts from './AnimationCallouts.vue'
import { useLabelEdit } from '@/features/diagram/composables/label-edit'
import ResizeHandles from './ResizeHandles.vue'

// A Frame: a titled rectangle behind the Nodes, for a swimlane or a group. It is moved by its title;
// the rest of it lets the mouse through to the canvas, so Nodes can be added, dragged and boxed inside it.
defineOptions({ inheritAttrs: false })
const props = defineProps<{ id: string; data: NodeData; selected?: boolean }>()

const input = useTemplateRef('input')
const root = useTemplateRef('root')
// While an Animation plays: shown or not, size, glow and fill.
const animated = useAnimationLook(() => `n:${props.id}`)
const motion = computed(() => boxLook(animated.look.value, props.data.fill, 'transparent', animated.styles.value, animated.lit.value))
const { editing, edit, commit, end } = useLabelEdit(props.id, input, root)

const size = computed(() => ({ width: `${props.data.width ?? FRAME_SIZE.width}px`, height: `${props.data.height ?? FRAME_SIZE.height}px` }))
</script>

<script lang="ts">
/** The size of a Frame added to an empty spot, and the smallest it can be made. */
export const FRAME_SIZE = { width: 320, height: 200 }
const MIN_SIZE = { width: 96, height: 64 }
</script>

<template>
  <div ref="root" data-testid="diagram-frame" class="diagram-frame" :class="[borderClass(data.border), { filled: data.fill || motion.filled }]" :style="[fillVars(data.fill), size, { borderWidth: `${borderPx(data.borderWidth)}px` }, motion.style]">
    <div data-edit class="diagram-frame-title" @dblclick="edit()">
      <input
        v-if="editing"
        ref="input"
        aria-label="Frame title"
        class="nodrag nopan w-full bg-transparent outline-none"
        @blur="commit"
        @keydown.enter.prevent="end(true)"
        @keydown.esc.stop="end(false)"
      />
      <template v-else>{{ data.label || 'Frame' }}</template>
    </div>
    <ResizeHandles v-if="selected" :id="id" :min="MIN_SIZE" />
    <AnimationCallouts :look="animated.look.value" :styles="animated.styles.value" />
  </div>
</template>

<style>
/* Behind the Edges and the Nodes, also while selected. Only its title and handles take the mouse. */
.diagram-canvas .vue-flow__node-frame {
  z-index: -1 !important;
  pointer-events: none !important;
}
.diagram-frame {
  position: relative;
  border: 1px solid var(--dg-border);
  border-radius: 0.5rem;
  background: color-mix(in srgb, var(--fill-light, transparent) 35%, transparent);
  color: var(--dg-text);
  font-size: 0.75rem;
}
.dark .diagram-canvas:not(.export-light) .diagram-frame,
.diagram-canvas.export-dark .diagram-frame {
  background: color-mix(in srgb, var(--fill-dark, transparent) 30%, transparent);
}
.diagram-frame.border-dashed-line {
  border-style: dashed;
}
.diagram-frame.border-dotted-line {
  border-style: dotted;
}
.diagram-frame.border-none-line {
  border-color: transparent;
}
.diagram-frame-title {
  height: 1.75rem;
  padding: 0.375rem 0.625rem;
  overflow: hidden;
  border-radius: 0.5rem 0.5rem 0 0;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: grab;
  pointer-events: auto;
}
.diagram-canvas:not(.exporting) .vue-flow__node-frame.selected .diagram-frame {
  box-shadow: 0 0 0 2px var(--ring);
}
.diagram-canvas:not(.exporting) .vue-flow__node-frame:focus-visible .diagram-frame {
  outline: 2px solid var(--ring);
  outline-offset: 3px;
}
</style>
