<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'
import { computed } from 'vue'
import { gestures } from '@/features/diagram/composables/interaction'
import { edgeColor, EDGE_WIDTHS, GRID } from '@/features/diagram/model/canvas'
import { boxLook, lineLook } from '@/features/diagram/model/animation-look'
import { useAnimationLook } from '@/features/diagram/composables/animation-player'
import AnimationCallouts from './AnimationCallouts.vue'
import { dividerEnds, dividerSize, lineOptions, placeDivider, snapAngle, type Ends, type Point } from '@/features/diagram/model/divider'

// A Divider: a line on its own, to separate parts of a Diagram. Only the line takes the mouse, so what lies in its box
// stays reachable. Selected, it shows a handle at each end: drag one to change the length and angle (Shift: steps of 45°).
defineOptions({ inheritAttrs: false })
const props = defineProps<{ id: string; data: Partial<Ends>; selected?: boolean }>()
const { findNode, viewport, snapToGrid } = useVueFlow()

const ends = computed((): Ends => {
  const [a, b] = dividerEnds({ x: 0, y: 0 }, props.data)
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y }
})
const size = computed(() => dividerSize(ends.value))
// While an Animation plays: shown or not, size and glow, and its color (a Divider's Change color takes a line color).
const animated = useAnimationLook(() => `n:${props.id}`)
const motion = computed(() => boxLook(animated.look.value, undefined, 'transparent', animated.styles.value, animated.lit.value))
const look = computed(() => {
  const { line, width, color } = lineOptions(props.data)
  const w = EDGE_WIDTHS[width]
  const stroke = lineLook(animated.look.value && { color: animated.look.value.fill }, { color: edgeColor(color), width: w }).color
  // Inline, as an Edge's: html-to-image loses what CSS gives SVG.
  return { stroke, strokeWidth: w, strokeLinecap: 'round' as const, ...(line === 'dashed' && { strokeDasharray: `${w * 4} ${w * 3}` }) }
})

// Dragging an end: the other end stays, the box follows the line. One gesture, so one undo step.
let drag: { which: 1 | 2; x: number; y: number; fixed: Point; start: Point } | null = null
function down(e: PointerEvent, which: 1 | 2) {
  const node = findNode(props.id)!
  const [a, b] = dividerEnds(node.position, props.data)
  drag = { which, x: e.clientX, y: e.clientY, fixed: which === 1 ? b : a, start: which === 1 ? a : b }
  ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
  gestures.value++
}
function move(e: PointerEvent) {
  const node = findNode(props.id)
  if (!drag || !node) return
  const { zoom } = viewport.value
  let to = { x: drag.start.x + (e.clientX - drag.x) / zoom, y: drag.start.y + (e.clientY - drag.y) / zoom }
  if (e.shiftKey) to = snapAngle(drag.fixed, to)
  else if (snapToGrid.value) to = { x: Math.round(to.x / GRID) * GRID, y: Math.round(to.y / GRID) * GRID }
  const { position, ends } = drag.which === 1 ? placeDivider(to, drag.fixed) : placeDivider(drag.fixed, to)
  node.position = position
  node.data = { ...node.data, ...ends }
}
function up() {
  if (drag) gestures.value--
  drag = null
}
</script>

<template>
  <div data-testid="diagram-divider" class="diagram-divider" :style="[{ width: `${size.width}px`, height: `${size.height}px` }, motion.style]">
    <svg :width="size.width" :height="size.height" aria-hidden="true">
      <!-- Wider than the line, and invisible: something to click and drag that a thin line would not give. -->
      <line class="divider-hit" :x1="ends.x1" :y1="ends.y1" :x2="ends.x2" :y2="ends.y2" />
      <line class="divider-line" :x1="ends.x1" :y1="ends.y1" :x2="ends.x2" :y2="ends.y2" :style="look" />
    </svg>
    <template v-if="selected">
      <!-- nodrag/nopan: the drag moves this end, not the Divider or the canvas. -->
      <span
        v-for="which in [1, 2] as const"
        :key="which"
        data-testid="divider-end"
        class="divider-end nodrag nopan"
        :style="{ left: `${which === 1 ? ends.x1 : ends.x2}px`, top: `${which === 1 ? ends.y1 : ends.y2}px` }"
        @pointerdown.stop="down($event, which)"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
      />
    </template>
    <AnimationCallouts :look="animated.look.value" :styles="animated.styles.value" />
  </div>
</template>

<style>
/* Only the line and its end handles take the mouse; the rest of the box lets it through to what lies under it. */
.diagram-canvas .vue-flow__node-divider {
  pointer-events: none !important;
}
.diagram-divider {
  position: relative;
}
.diagram-divider svg {
  overflow: visible;
}
.divider-hit {
  stroke: transparent;
  stroke-width: 12px;
  stroke-linecap: round;
  pointer-events: stroke;
  cursor: grab;
}
.diagram-canvas:not(.exporting) .vue-flow__node-divider.selected .divider-hit,
.diagram-canvas:not(.exporting) .vue-flow__node-divider:focus-visible .divider-hit {
  stroke: color-mix(in srgb, var(--ring) 45%, transparent);
}
.divider-line {
  pointer-events: none;
}
.divider-end {
  position: absolute;
  width: 10px;
  height: 10px;
  margin: -5px 0 0 -5px;
  border: 1px solid var(--dg-text);
  border-radius: 50%;
  background: var(--dg-bg);
  cursor: crosshair;
  pointer-events: auto;
}
.diagram-canvas.exporting .divider-end {
  display: none;
}
</style>
