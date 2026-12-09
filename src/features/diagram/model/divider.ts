import { edgeData, edgeOptions, type EdgeOptions } from './canvas'

// A Divider's geometry. Its node sits at the top-left of the line's box, with room around it for the end handles;
// its data holds the two ends inside that box. Moving an end moves the box, so the box always fits the line.

export type Point = { x: number; y: number }
/** The ends of the line, inside the Divider's box. */
export type Ends = { x1: number; y1: number; x2: number; y2: number }

/** Room around the line inside the box: the end handles, and a thick line's width, stay in it. */
export const DIVIDER_PAD = 8
/** How long a new Divider is. */
export const DIVIDER_LENGTH = 320

/** The node position and ends for a line between two points of the canvas. */
export function placeDivider(a: Point, b: Point): { position: Point; ends: Ends } {
  const position = { x: Math.min(a.x, b.x) - DIVIDER_PAD, y: Math.min(a.y, b.y) - DIVIDER_PAD }
  return { position, ends: { x1: a.x - position.x, y1: a.y - position.y, x2: b.x - position.x, y2: b.y - position.y } }
}

/** The two ends on the canvas; a Divider with no usable ends is a short flat line at its position. */
export function dividerEnds(position: Point, data: Partial<Ends> | undefined): [Point, Point] {
  const n = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
  const [x1, y1] = [n(data?.x1, DIVIDER_PAD), n(data?.y1, DIVIDER_PAD)]
  const [x2, y2] = [n(data?.x2, DIVIDER_PAD + DIVIDER_LENGTH), n(data?.y2, DIVIDER_PAD)]
  return [
    { x: position.x + x1, y: position.y + y1 },
    { x: position.x + x2, y: position.y + y2 },
  ]
}

/** The size of the box for these ends. */
export const dividerSize = ({ x1, y1, x2, y2 }: Ends) => ({ width: Math.max(x1, x2) + DIVIDER_PAD, height: Math.max(y1, y2) + DIVIDER_PAD })

/** `moved` turned about `fixed` to the nearest multiple of 45°, keeping its distance: Shift while dragging an end. */
export function snapAngle(fixed: Point, moved: Point): Point {
  const [dx, dy] = [moved.x - fixed.x, moved.y - fixed.y]
  const length = Math.hypot(dx, dy)
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
  const round = (v: number) => Math.round(v * 10) / 10
  return { x: round(fixed.x + length * Math.cos(angle)), y: round(fixed.y + length * Math.sin(angle)) }
}

/** The line options a Divider has: an Edge's color, width and dash; it has no arrowheads or path. */
export type LineOptions = Pick<EdgeOptions, 'line' | 'width' | 'color'>
export const lineOptions = (data: unknown): LineOptions => {
  const { line, width, color } = edgeOptions(data)
  return { line, width, color }
}
/** `data` with these line options, stored as an Edge stores them: only what differs from a thin, solid, grey line. */
export function withLine<D extends object>(data: D, options: LineOptions): D {
  const { dash: _d, width: _w, color: _c, ...rest } = data as Record<string, unknown>
  return { ...rest, ...edgeData({ arrow: 'none', path: 'curved', ...options }) } as D
}
