<script setup lang="ts">
import { BaseEdge, getBezierPath, getSmoothStepPath, getStraightPath, useVueFlow, type GraphNode, type Position } from '@vue-flow/core'
import { computed } from 'vue'
import { arrowHead, arrowLength, edgeColor, EDGE_WIDTHS, edgeEnd, edgeOptions, INTO_SIDE, keepRight } from '@/features/diagram/model/canvas'
import { lineLook, symbolPath } from '@/features/diagram/model/animation-look'
import { useAnimationLook } from '@/features/diagram/composables/animation-player'
import { measurePath } from '@/features/diagram/composables/path-measure'

// Vue Flow's Edge, except that each end picks the side of its Node that faces the other one,
// and that the path, the dashes, the thickness, the color and the arrowheads follow the Edge's options.
// What is not declared here (the grey style among it) goes on to BaseEdge, as in Vue Flow's own Edges.
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  id: string
  source: string
  target: string
  sourceNode: GraphNode
  targetNode: GraphNode
  sourcePosition: Position
  targetPosition: Position
  data?: unknown
}>()

const options = computed(() => edgeOptions(props.data))
// While an Animation plays, its color, thickness, how much of it is drawn and what moves along it come from there.
const animated = useAnimationLook(() => `e:${props.id}`)
const look = computed(() =>
  lineLook(animated.look.value, { color: edgeColor(options.value.color), width: EDGE_WIDTHS[options.value.width] }, animated.styles.value, animated.lit.value),
)
const width = computed(() => look.value.width)
const color = computed(() => look.value.color)
// How long a dash and the gap after it are; a flowing solid Edge gets dashes while it flows.
const dashes = computed(() => (options.value.line === 'dashed' || look.value.flow !== null ? [width.value * 4, width.value * 2.5] : null))
// Inline, as the default grey is: html-to-image loses what CSS gives SVG. `--width` lets the selected look build on it.
const lineStyle = computed(() => {
  const { draw, flow } = look.value
  const style: Record<string, string | number> = { stroke: color.value, strokeWidth: width.value, '--width': `${width.value}px` }
  if (draw < 1) {
    // Drawn on: one dash as long as the line, moved back by what is not drawn yet.
    const length = measurePath(drawn.value.d).length
    Object.assign(style, { strokeDasharray: `${length} ${length + 1}`, strokeDashoffset: length * (1 - draw) })
  } else if (dashes.value) {
    style.strokeDasharray = dashes.value.join(' ')
    // Flowing: the dashes move along the line, four lengths of dash and gap a round.
    if (flow !== null) style.strokeDashoffset = -flow * 4 * (dashes.value[0] + dashes.value[1])
  }
  return style
})
// The tokens travelling along it now: where each is, which way the line runs there, and its symbol.
const tokens = computed(() => {
  if (!look.value.tokens.length) return []
  const path = measurePath(drawn.value.d)
  return look.value.tokens.map(({ p, color, symbol, scale, text }) => {
    const at = path.at(p * path.length)
    const [a, b] = [path.at(Math.max(0, p - 0.01) * path.length), path.at(Math.min(1, p + 0.01) * path.length)]
    const r = (3 + width.value) * scale
    return { ...at, color, symbol, text, r, d: symbolPath(symbol, r), angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI }
  })
})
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
  <g :style="look.opacity < 1 ? { opacity: look.opacity } : undefined">
    <!-- An Edge still drawing itself on shows its label once it is whole. -->
    <BaseEdge
      v-bind="$attrs"
      :id="id"
      :label="look.draw < 1 ? undefined : $attrs.label"
      :path="drawn.d"
      :label-x="drawn.labelX"
      :label-y="drawn.labelY"
      :style="lineStyle"
    />
    <!-- Arrowheads are shapes of their own, colored inline: SVG markers and CSS colors do not survive the PNG export. -->
    <template v-if="look.draw >= 1">
      <polygon v-for="points in drawn.heads" :key="points" class="diagram-arrow" :points="points" :style="{ fill: color, stroke: 'none' }" />
    </template>
    <g v-for="(token, i) in tokens" :key="i" data-testid="edge-token" class="diagram-token" :data-symbol="token.symbol" :transform="`translate(${token.x} ${token.y})`">
      <circle v-if="token.symbol === 'dot'" :r="token.r" :style="{ fill: token.color, stroke: 'var(--dg-bg)', strokeWidth: 1.5 }" />
      <!-- An emoji or a word, with a halo in the background color so it reads over the line. -->
      <template v-else-if="token.symbol === 'text'">
        <text
          text-anchor="middle"
          dominant-baseline="central"
          :font-size="token.r * 2"
          :style="{ fill: 'var(--dg-text)', paintOrder: 'stroke', stroke: 'var(--dg-bg)', strokeWidth: 3, strokeLinejoin: 'round' }"
          >{{ token.text }}</text
        >
      </template>
      <path v-else :d="token.d!" :transform="token.symbol === 'arrow' ? `rotate(${token.angle})` : undefined" :style="{ fill: token.color, stroke: 'var(--dg-bg)', strokeWidth: 1.5, strokeLinejoin: 'round' }" />
    </g>
  </g>
</template>
