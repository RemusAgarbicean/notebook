import { Position, type Edge, type Node, type ViewportTransform } from '@vue-flow/core'
import type { StoredBorder } from './borders'
import { isCustomColor, type CustomColor, type Fill } from './fills'
import type { ShapeName } from './shapes'

/**
 * What a Node carries. `fill` is a palette name, absent for no fill. A linked
 * Node also has its Record's type and id, and `label` is then the title snapshot.
 * Everything but the label is optional, so a Diagram saved before a field existed reads as it did.
 */
export type NodeData = {
  label: string
  fill?: Fill
  recordType?: string
  recordId?: number
  /** The border style; absent for a solid line. */
  border?: StoredBorder
  /** Thin, the default, is not stored. */
  borderWidth?: 'medium' | 'thick'
  /** A shape name; absent for the rectangle. */
  shape?: ShapeName
  /** The size a resize gave it, in canvas pixels; absent while its text decides. */
  width?: number
  height?: number
}

/** The grid the canvas shows, and snaps to when asked. */
export const GRID = 16

/** The JSON kept in `diagram.canvas`. `animation` is the Animation as stored (see animation.ts), there only when it has Cues. */
export type Canvas = { nodes: Node<NodeData>[]; edges: Edge[]; viewport: ViewportTransform; snap?: boolean; animation?: object[] }

/** The node type of a Node; the name is stored in every saved Node. */
export const NODE_TYPE = 'node'
/** The node type of a Frame: a titled rectangle behind the Nodes. Its data has a label, a size and maybe a fill. */
export const FRAME_TYPE = 'frame'
/**
 * The node type of a Text: a note written in Markdown, shown formatted. It has no handles, so no Edges.
 * Its data has the Markdown as its label, a width and maybe a height and a fill.
 */
export const TEXT_TYPE = 'text'
/**
 * The node type of a Divider: a straight line on its own, to separate parts of a Diagram. Nothing connects to it.
 * Its data has the ends of the line inside its box (see divider.ts) and an Edge's line options: color, width, dash.
 */
export const DIVIDER_TYPE = 'divider'

/** The default color of an Edge and its arrowheads, in both themes and in the export. */
export const EDGE_GREY = '#a1a1aa'
/** The colors an Edge can take: shades that show on the light and the dark canvas alike. Named as the Node fills are. */
export const EDGE_COLORS = { grey: EDGE_GREY, red: '#ef4444', orange: '#f97316', green: '#22c55e', blue: '#3b82f6', purple: '#a855f7' } as const
/** The color an Edge is drawn in, from its `color` option. */
export const edgeColor = (color: EdgeOptions['color']) => (isCustomColor(color) ? color : EDGE_COLORS[color])
/** How thick an Edge's line is, in pixels. */
export const EDGE_WIDTHS = { thin: 1.5, medium: 3, thick: 5 } as const

// Inline, because html-to-image fills edge paths black without an inline `fill: none`.
const EDGE_STYLE = { fill: 'none', stroke: EDGE_GREY, strokeWidth: 1.5 }

/** How an Edge is drawn. Every choice has a default that is not stored, so an Edge saved before these existed looks as it did. */
export type EdgeOptions = {
  arrow: 'none' | 'end' | 'both'
  line: 'solid' | 'dashed'
  path: 'curved' | 'straight' | 'step'
  width: keyof typeof EDGE_WIDTHS
  /** A palette name, or a color of the user's own. */
  color: keyof typeof EDGE_COLORS | CustomColor
}
/** What an Edge stores of its options: only what differs from no arrowhead, a solid, thin, grey line and a curved path. */
export type EdgeData = {
  arrow?: 'end' | 'both'
  dash?: true
  path?: 'straight' | 'step'
  width?: Exclude<EdgeOptions['width'], 'thin'>
  color?: Exclude<EdgeOptions['color'], 'grey'>
}

const known = <T extends object>(table: T, value: unknown, fallback: keyof T): keyof T =>
  typeof value === 'string' && Object.hasOwn(table, value) ? (value as keyof T) : fallback

/** The options of an Edge from its stored data; the default for anything absent or unknown. */
export function edgeOptions(data: unknown): EdgeOptions {
  const { arrow, dash, path, width, color } = (data ?? {}) as Record<string, unknown>
  return {
    arrow: arrow === 'end' || arrow === 'both' ? arrow : 'none',
    line: dash === true ? 'dashed' : 'solid',
    path: path === 'straight' || path === 'step' ? path : 'curved',
    width: known(EDGE_WIDTHS, width, 'thin'),
    color: isCustomColor(color) ? color : known(EDGE_COLORS, color, 'grey'),
  }
}

/** The data to store for these options. */
export function edgeData({ arrow, line, path, width, color }: EdgeOptions): EdgeData {
  return {
    ...(arrow !== 'none' && { arrow }),
    ...(line === 'dashed' && { dash: true as const }),
    ...(path !== 'curved' && { path }),
    ...(width !== 'thin' && { width }),
    ...(color !== 'grey' && { color }),
  }
}

/** The data of an Edge drawn now: it points at its target. */
export const NEW_EDGE_DATA: EdgeData = { arrow: 'end' }

/** The direction (in radians, 0 pointing right, clockwise on screen) in which an Edge runs into the side of a Node. */
export const INTO_SIDE: Record<Position, number> = {
  [Position.Left]: 0,
  [Position.Top]: Math.PI / 2,
  [Position.Right]: Math.PI,
  [Position.Bottom]: -Math.PI / 2,
}

/** How long an arrowhead is on a thin Edge; the line stops this far short of the tip so it does not blunt it. */
export const ARROW_LENGTH = 9
/** How long the arrowhead of an Edge `width` pixels thick is: it grows with the line, so it still shows past it. */
export const arrowLength = (width: number) => ARROW_LENGTH + (width - EDGE_WIDTHS.thin) * 2

const round = (v: number) => Math.round(v * 10) / 10

/** The corners of an arrowhead whose tip is at (x, y) and which points along `angle`, as SVG polygon points. */
export function arrowHead(x: number, y: number, angle: number, length = ARROW_LENGTH): string {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const [bx, by, half] = [x - length * cos, y - length * sin, length * 0.4]
  return [
    [x, y],
    [bx - half * sin, by + half * cos],
    [bx + half * sin, by - half * cos],
  ]
    .map(([px, py]) => `${round(px)},${round(py)}`)
    .join(' ')
}

// The tabindex: Vue Flow writes `tabIndex` on the SVG group, which SVG does not know, so Tab would skip every Edge.
const EDGE_ATTRS = { tabindex: 0 }

/** An Edge with the one look every Edge has, reachable with Tab. */
export const greyEdge = <E extends object>(edge: E) => ({ ...edge, style: EDGE_STYLE, domAttributes: EDGE_ATTRS })

/** Vue Flow's `toObject()` result as the text to store. */
export function serialiseCanvas({ nodes, edges, viewport, snap, animation }: { nodes: object[]; edges: object[]; viewport: object; snap?: boolean; animation?: object[] }): string {
  // Dropped: what Vue Flow works out again while drawing, and what `greyEdge` adds for the keyboard. Saving it would rewrite a Diagram just for being opened.
  return JSON.stringify({
    nodes: (nodes as Record<string, unknown>[]).map(({ initialized: _, ...node }: Record<string, unknown>) => node),
    edges: (edges as Record<string, unknown>[]).map(({ sourceX: _a, sourceY: _b, targetX: _c, targetY: _d, domAttributes: _e, ...edge }: Record<string, unknown>) => edge),
    viewport,
    // Snap to grid is a choice per Diagram; only "on" is written.
    ...(snap === true && { snap }),
    // Only a Diagram that has an Animation stores one, so the others are written as before.
    ...(animation?.length && { animation }),
  })
}

/** The stored text as a canvas; empty when there is none or it cannot be read. */
export function parseCanvas(json: string | null | undefined): Canvas {
  let saved: Partial<Canvas> = {}
  try {
    saved = JSON.parse(json || '{}') ?? {}
  } catch {
    // An unreadable canvas opens empty rather than breaking the page.
  }
  const { x, y, zoom } = saved.viewport ?? {}
  return {
    nodes: Array.isArray(saved.nodes) ? saved.nodes : [],
    edges: Array.isArray(saved.edges) ? saved.edges.map(greyEdge) : [],
    viewport: { x: Number(x) || 0, y: Number(y) || 0, zoom: Number(zoom) || 1 },
    ...(saved.snap === true && { snap: true }),
    ...(Array.isArray(saved.animation) && saved.animation.length && { animation: saved.animation }),
  }
}

/** How far the canvas zooms out and in; a large Diagram must still fit in its export. */
export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 2

type Box = { x: number; y: number; width: number; height: number }
/**
 * Where an Edge meets `node`: the middle of the side that faces the `other` Node, by the longer
 * way (across or down) between their centres. The stored `handle` side only decides when the two
 * centres coincide. An Edge between stacked Nodes with left and right handles used to curl around them.
 */
export function edgeEnd(node: Box, handle: Position, other: Box): { x: number; y: number; position: Position } {
  const dx = other.x + other.width / 2 - (node.x + node.width / 2)
  const dy = other.y + other.height / 2 - (node.y + node.height / 2)
  const position =
    !dx && !dy
      ? handle
      : Math.abs(dx) >= Math.abs(dy)
        ? dx > 0
          ? Position.Right
          : Position.Left
        : dy > 0
          ? Position.Bottom
          : Position.Top
  return {
    position,
    x: node.x + (position === Position.Left ? 0 : position === Position.Right ? node.width : node.width / 2),
    y: node.y + (position === Position.Top ? 0 : position === Position.Bottom ? node.height : node.height / 2),
  }
}

type End = { x: number; y: number; position: Position }
/**
 * The ends of one Edge of a two-way pair (one from a to b, one from b to a), moved along their sides of the
 * Nodes to the right of the way the Edge runs, so the two run side by side, each with its own arrowhead.
 */
export function keepRight(source: End, target: End, from: Box, to: Box): [End, End] {
  const dx = to.x + to.width / 2 - (from.x + from.width / 2)
  const dy = to.y + to.height / 2 - (from.y + from.height / 2)
  const across = source.position === Position.Top || source.position === Position.Bottom
  // On screen, y grows downwards: right of travel along (dx, dy) is (-dy, dx).
  const side = Math.sign(across ? -dy : dx)
  const gap = side * Math.min(PAIR_GAP, (across ? Math.min(from.width, to.width) : Math.min(from.height, to.height)) / 4)
  const move = (end: End) => (across ? { ...end, x: end.x + gap } : { ...end, y: end.y + gap })
  return [move(source), move(target)]
}
/** How far each Edge of a two-way pair runs from the middle of the sides, at most. */
export const PAIR_GAP = 12

/** The viewport that shows all of `bounds` (in canvas coordinates) centred in `size`, with `margin` pixels around it. */
export function viewportFor(bounds: Box, size: { width: number; height: number }, margin: number): ViewportTransform {
  const fit = Math.min((size.width - 2 * margin) / bounds.width, (size.height - 2 * margin) / bounds.height)
  const zoom = Math.max(MIN_ZOOM, Math.min(fit, MAX_ZOOM))
  return {
    zoom,
    x: (size.width - bounds.width * zoom) / 2 - bounds.x * zoom,
    y: (size.height - bounds.height * zoom) / 2 - bounds.y * zoom,
  }
}

/** An id for a new Node or Edge: one more than the highest numeric id in use. */
export function nextId(items: { id: string }[]): string {
  return String(Math.max(0, ...items.map((i) => Number(i.id) || 0)) + 1)
}
