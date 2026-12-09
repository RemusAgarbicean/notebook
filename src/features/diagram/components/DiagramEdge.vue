<script setup lang="ts">
import { BaseEdge, getBezierPath, getSmoothStepPath, getStraightPath, useVueFlow, type GraphNode, type Position } from '@vue-flow/core'
import { computed } from 'vue'
import { arrowHead, arrowLength, EDGE_COLORS, EDGE_WIDTHS, edgeEnd, edgeOptions, INTO_SIDE, keepRight } from '@/features/diagram/model/canvas'

// Vue Flow's Edge, except that each end picks the side of its Node that faces the other one,
// and that the path, the dashes, the thickness, the color and the arrowheads follow the Edge's options.
// What is not declared here (the grey style among it) goes on to BaseEdge, as in Vue Flow's own Edges.
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  source: string
  target: string
  sourceNode: GraphNode
  targetNode: GraphNode
  sourcePosition: Position
  targetPosition: Position
  data?: unknown
}>()

const options = computed(() => edgeOptions(props.data))
const width = computed(() => EDGE_WIDTHS[options.value.width])
const color = computed(() => EDGE_COLORS[options.value.color])
// Inline, as the default grey is: html-to-image loses what CSS gives SVG. `--width` lets the selected look build on it.
const lineStyle = computed(() => ({
  stroke: color.value,
  strokeWidth: width.value,
  '--width': `${width.value}px`,
  ...(options.value.line === 'dashed' && { strokeDasharray: `${width.value * 4} ${width.value * 2.5}` }),
}))
const box = (n: GraphNode) => ({ ...n.computedPosition, ...n.dimensions })
// Half of a two-way pair: another Edge runs the other way between the same Nodes.
const { edges } = useVueFlow()
const paired = computed(() => props.source !== props.target && edges.value.some((e) => e.source === props.target && e.target === props.source))

const drawn = computed(() => {
  const [from, to] = [box(props.sourceNode), box(props.targetNode)]
  let source = edgeEnd(from, props.sourcePosition, to)
  let target = edgeEnd(to, props.targetPosition, from)
  if (paired.value) [source, target] = keepRight(source, target, from, to)
  const { arrow, path } = options.value
  const length = arrowLength(width.value)
  // The direction in which the line arrives at each end.
  const along = Math.atan2(target.y - source.y, target.x - source.x)
  const [intoTarget, intoSource] = path === 'straight' ? [along, along + Math.PI] : [INTO_SIDE[target.position], INTO_SIDE[source.position]]
  const heads = [...(arrow === 'none' ? [] : [{ ...target, angle: intoTarget }]), ...(arrow === 'both' ? [{ ...source, angle: intoSource }] : [])]
  // The line stops at the back of an arrowhead, so its square end does not show at the tip.
  const back = (end: { x: number; y: number }, angle: number, has: boolean) =>
    has ? { x: end.x - length * Math.cos(angle), y: end.y - length * Math.sin(angle) } : end
  const [s, t] = [back(source, intoSource, arrow === 'both'), back(target, intoTarget, arrow !== 'none')]
  const ends = { sourceX: s.x, sourceY: s.y, sourcePosition: source.position, targetX: t.x, targetY: t.y, targetPosition: target.position }
  const [d, labelX, labelY] = path === 'straight' ? getStraightPath(ends) : path === 'step' ? getSmoothStepPath(ends) : getBezierPath(ends)
  return { d, labelX, labelY, heads: heads.map((h) => arrowHead(h.x, h.y, h.angle, length)) }
})
</script>

<template>
  <BaseEdge
    v-bind="$attrs"
    :path="drawn.d"
    :label-x="drawn.labelX"
    :label-y="drawn.labelY"
    :style="lineStyle"
  />
  <!-- Arrowheads are shapes of their own, colored inline: SVG markers and CSS colors do not survive the PNG export. -->
  <polygon v-for="points in drawn.heads" :key="points" class="diagram-arrow" :points="points" :style="{ fill: color, stroke: 'none' }" />
</template>
