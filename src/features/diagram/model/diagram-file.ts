import { Position } from '@vue-flow/core'
import { RECORD_TYPES, type RecordType } from '@/core/record-types'
import { frameAround, type Box } from './arrange'
import { BORDER_NAMES, BORDER_WIDTHS, storedBorder, storedBorderWidth, type BorderName, type BorderWidth } from './borders'
import { DIVIDER_TYPE, EDGE_COLORS, EDGE_WIDTHS, edgeData, edgeOptions, FRAME_TYPE, NODE_TYPE, serialiseCanvas, TEXT_TYPE, viewportFor, type Canvas, type EdgeOptions, type NodeData } from './canvas'
import { FRAME_SIZE } from '@/features/diagram/components/DiagramFrame.vue'
import { TEXT_WIDTH } from '@/features/diagram/components/DiagramText.vue'
import { dividerEnds, lineOptions, placeDivider, withLine } from './divider'
import { FILL_NAMES, isCustomColor, type CustomColor } from './fills'
import { tidy, type Direction } from './layout'
import {
  CALLOUT_PLACES,
  CAPTION_PLACES,
  DIVIDER_EFFECTS,
  EASING_NAMES,
  EFFECT_NAMES,
  EFFECTS,
  isEasing,
  OPTION_KEYS,
  OPTIONS,
  parseAnimation,
  SIDES,
  storedAnimation,
  SYMBOLS,
  takes as hasOption,
  VARIANTS,
  VIEW,
  type EffectName,
  type OptionKey,
  type Target,
  type TargetKind,
} from './animation'
import { SHAPE_NAMES, shapeLayout, shapeOf, type ShapeName } from './shapes'

// A Diagram file: a whole Diagram as JSON, written by hand or by an agent, imported as a new Diagram.
// The format is described for authors in skills/notebook-diagram/SKILL.md; keep the two in step.

export const DIAGRAM_FORMAT = 'notebook-diagram'
export const DIAGRAM_VERSION = 1

/** A Diagram file read and checked: what a new Diagram Record gets. */
export type ImportedDiagram = {
  title: string
  notes: string
  /** The canvas, as `diagram.canvas` stores it. */
  canvas: string
  counts: { nodes: number; frames: number; texts: number; dividers: number; edges: number; cues: number }
  /** Linked Nodes whose Record isn't in the Notebook: they are plain text instead. */
  unlinked: string[]
}

/** The id of the Record of `type` with this title, if there is one. */
export type FindRecord = (type: RecordType, title: string) => number | undefined

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const list = (names: readonly string[]) => names.map((n) => `"${n}"`).join(', ')

const ARROWS = ['none', 'end', 'both'] as const
const LINES = ['solid', 'dashed'] as const
const PATHS = ['curved', 'straight', 'step'] as const
const TYPES = RECORD_TYPES.map((t) => t.type)

/** Reads a Diagram file. Every problem is reported at once, each with where it is, so an author can fix them in one go. */
export function readDiagramFile(text: string, find: FindRecord): ImportedDiagram | { errors: string[] } {
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch (e) {
    return { errors: [`This isn't JSON: ${e instanceof Error ? e.message : String(e)}`] }
  }
  const errors: string[] = []
  const fail = (at: string, problem: string) => void errors.push(`${at}: ${problem}`)

  // Checks one object's keys; each reader returns the value, or undefined after reporting why not.
  function fields(at: string, value: unknown, allowed: string[]): Obj | undefined {
    if (!isObj(value)) return void fail(at, 'should be an object')
    for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(`${at}.${key}`, `isn't a field here. Fields: ${list(allowed)}`)
    return value
  }
  const str = (at: string, v: unknown, { required = false, nonEmpty = false } = {}): string | undefined => {
    if (v === undefined) return required ? void fail(at, 'is required') : undefined
    if (typeof v !== 'string') return void fail(at, 'should be a string')
    if (nonEmpty && !v.trim()) return void fail(at, "can't be empty")
    return v
  }
  const num = (at: string, v: unknown, { positive = false } = {}): number | undefined => {
    if (v === undefined) return undefined
    if (typeof v !== 'number' || !Number.isFinite(v)) return void fail(at, 'should be a number')
    if (positive && v <= 0) return void fail(at, 'should be more than 0')
    return v
  }
  const oneOf = <T extends string>(at: string, v: unknown, names: readonly T[]): T | undefined => {
    if (v === undefined) return undefined
    if (typeof v !== 'string' || !names.includes(v as T)) return void fail(at, `should be one of ${list(names)}`)
    return v as T
  }
  // A palette name, or any color as #rrggbb.
  const color = <T extends string>(at: string, v: unknown, names: readonly T[]): T | CustomColor | undefined => {
    if (v === undefined || isCustomColor(v)) return v
    if (typeof v !== 'string' || !names.includes(v as T)) return void fail(at, `should be one of ${list(names)}, or a color as "#rrggbb"`)
    return v as T
  }
  const array = (at: string, v: unknown): unknown[] => {
    if (v === undefined) return []
    if (!Array.isArray(v)) return fail(at, 'should be a list'), []
    return v
  }

  const top = fields('The file', file, ['format', 'version', 'title', 'notes', 'layout', 'snap', 'nodes', 'frames', 'texts', 'dividers', 'edges', 'animation'])
  if (!top) return { errors }
  if (top.format !== DIAGRAM_FORMAT) fail('format', `should be "${DIAGRAM_FORMAT}"`)
  if (top.version !== DIAGRAM_VERSION) fail('version', `should be ${DIAGRAM_VERSION}`)
  const title = str('title', top.title, { required: true, nonEmpty: true })
  const notes = str('notes', top.notes) ?? ''
  const direction: Direction = oneOf('layout', top.layout, ['LR', 'TB'] as const) ?? 'LR'
  if (top.snap !== undefined && typeof top.snap !== 'boolean') fail('snap', 'should be true or false')

  // --- Nodes, Frames, Texts, and the Edges and Dividers that have one: one id space. An Edge names Nodes,
  // a Frame names what it contains, a Cue names what it animates.
  type Kind = 'Node' | 'Frame' | 'Text' | 'Divider' | 'Edge'
  const ids = new Map<string, { internal: string; kind: Kind }>()
  let placedCount = 0 // Nodes, Frames and Texts: their canvas ids are 1, 2, 3… in the order they are read
  const claim = (at: string, v: unknown, kind: Kind) => {
    const id = str(at, v, { required: true, nonEmpty: true })
    if (id === undefined) return
    if (ids.has(id)) return void fail(at, `"${id}" is already the id of another ${ids.get(id)!.kind}`)
    // An Edge's or a Divider's canvas id is known once all of them are read.
    ids.set(id, { internal: kind === 'Edge' || kind === 'Divider' ? '' : String(++placedCount), kind })
    return id
  }
  const place = (at: string, n: Obj) => ({ x: num(`${at}.x`, n.x), y: num(`${at}.y`, n.y), width: num(`${at}.width`, n.width, { positive: true }), height: num(`${at}.height`, n.height, { positive: true }) })

  type Read = { id: string; data: Obj; box: ReturnType<typeof place>; contains?: string[] }
  const nodes: Read[] = []
  const unlinked: string[] = []
  array('nodes', top.nodes).forEach((value, i) => {
    const at = `nodes[${i}]`
    const n = fields(at, value, ['id', 'label', 'shape', 'fill', 'border', 'borderWidth', 'link', 'x', 'y', 'width', 'height'])
    if (!n) return
    const id = claim(`${at}.id`, n.id, 'Node')
    let label = str(`${at}.label`, n.label)
    const shape = oneOf<ShapeName>(`${at}.shape`, n.shape, SHAPE_NAMES)
    const fill = color(`${at}.fill`, n.fill, FILL_NAMES)
    const border = oneOf<BorderName>(`${at}.border`, n.border, BORDER_NAMES)
    const borderWidth = oneOf<BorderWidth>(`${at}.borderWidth`, n.borderWidth, Object.keys(BORDER_WIDTHS) as BorderWidth[])
    const data: Obj = {}
    if (n.link !== undefined) {
      const link = fields(`${at}.link`, n.link, ['type', 'title'])
      const type = link && oneOf<RecordType>(`${at}.link.type`, link.type, TYPES)
      const linkTitle = link && str(`${at}.link.title`, link.title, { required: true, nonEmpty: true })
      if (type && linkTitle) {
        const recordId = find(type, linkTitle.trim())
        if (recordId === undefined) unlinked.push(linkTitle)
        else Object.assign(data, { recordType: type, recordId })
        label ??= linkTitle
      }
    }
    if (label === undefined) fail(`${at}.label`, 'is required, unless the Node has a link')
    if (id === undefined) return
    Object.assign(data, { label: label ?? '', fill, border: border && storedBorder(border), borderWidth: borderWidth && storedBorderWidth(borderWidth), shape: shape === 'rectangle' ? undefined : shape })
    nodes.push({ id, data, box: place(at, n) })
  })

  const frames: Read[] = []
  array('frames', top.frames).forEach((value, i) => {
    const at = `frames[${i}]`
    const f = fields(at, value, ['id', 'label', 'fill', 'border', 'borderWidth', 'contains', 'x', 'y', 'width', 'height'])
    if (!f) return
    const id = claim(`${at}.id`, f.id, 'Frame')
    const label = str(`${at}.label`, f.label) ?? ''
    const fill = color(`${at}.fill`, f.fill, FILL_NAMES)
    const border = oneOf<BorderName>(`${at}.border`, f.border, BORDER_NAMES)
    const borderWidth = oneOf<BorderWidth>(`${at}.borderWidth`, f.borderWidth, Object.keys(BORDER_WIDTHS) as BorderWidth[])
    const contains = array(`${at}.contains`, f.contains).flatMap((c, j) => str(`${at}.contains[${j}]`, c, { required: true }) ?? [])
    if (id !== undefined) frames.push({ id, data: { label, fill, border: border && storedBorder(border), borderWidth: borderWidth && storedBorderWidth(borderWidth) }, box: place(at, f), contains })
  })
  const texts: Read[] = []
  array('texts', top.texts).forEach((value, i) => {
    const at = `texts[${i}]`
    const t = fields(at, value, ['id', 'text', 'fill', 'x', 'y', 'width', 'height'])
    if (!t) return
    const id = claim(`${at}.id`, t.id, 'Text')
    const text = str(`${at}.text`, t.text, { required: true })
    const fill = color(`${at}.fill`, t.fill, FILL_NAMES)
    if (id !== undefined && text !== undefined) texts.push({ id, data: { label: text.trim(), fill }, box: place(at, t) })
  })
  // Dividers are lines at points of the canvas; nothing names them, so they have no id.
  const dividers: { a: { x: number; y: number }; b: { x: number; y: number }; data: object; id?: string }[] = []
  array('dividers', top.dividers).forEach((value, i) => {
    const at = `dividers[${i}]`
    const d = fields(at, value, ['id', 'x1', 'y1', 'x2', 'y2', 'line', 'width', 'color'])
    if (!d) return
    // Only a Cue needs to name a Divider.
    const id = d.id === undefined ? undefined : claim(`${at}.id`, d.id, 'Divider')
    const [x1, y1, x2, y2] = (['x1', 'y1', 'x2', 'y2'] as const).map((k) => (d[k] === undefined ? void fail(`${at}.${k}`, 'is required') : num(`${at}.${k}`, d[k])))
    const line = oneOf(`${at}.line`, d.line, LINES) ?? 'solid'
    const width = oneOf(`${at}.width`, d.width, Object.keys(EDGE_WIDTHS) as EdgeOptions['width'][]) ?? 'thin'
    const color_ = color(`${at}.color`, d.color, Object.keys(EDGE_COLORS) as (keyof typeof EDGE_COLORS)[]) ?? 'grey'
    if ([x1, y1, x2, y2].every((v) => v !== undefined)) dividers.push({ a: { x: x1!, y: y1! }, b: { x: x2!, y: y2! }, data: withLine({}, { line, width, color: color_ }), id })
  })
  // Checked once every id is known, so a Frame may name a Node listed after it.
  const inFrame = new Map<string, string>()
  frames.forEach((f, i) =>
    f.contains!.forEach((c, j) => {
      const at = `frames[${i}].contains[${j}]`
      const target = ids.get(c)
      if (!target) fail(at, `"${c}" isn't the id of a Node`)
      else if (target.kind !== 'Node') fail(at, `"${c}" is ${a(target.kind)}; a Frame contains Nodes only`)
      else if (inFrame.has(c)) fail(at, `"${c}" is already in Frame "${inFrame.get(c)}"`)
      else inFrame.set(c, f.id)
    }),
  )

  const edges: { source: string; target: string; label?: string; data: object; id?: string }[] = []
  array('edges', top.edges).forEach((value, i) => {
    const at = `edges[${i}]`
    const e = fields(at, value, ['id', 'from', 'to', 'label', 'arrow', 'line', 'path', 'width', 'color'])
    if (!e) return
    // Only a Cue needs to name an Edge.
    const id = e.id === undefined ? undefined : claim(`${at}.id`, e.id, 'Edge')
    const end = (key: 'from' | 'to') => {
      const id = str(`${at}.${key}`, e[key], { required: true })
      if (id === undefined) return
      const target = ids.get(id)
      if (!target) return void fail(`${at}.${key}`, `"${id}" isn't the id of a Node`)
      if (target.kind !== 'Node') return void fail(`${at}.${key}`, `"${id}" is ${a(target.kind)}; Edges join Nodes`)
      return target.internal
    }
    const [source, target] = [end('from'), end('to')]
    const label = str(`${at}.label`, e.label)
    const options: EdgeOptions = {
      arrow: oneOf(`${at}.arrow`, e.arrow, ARROWS) ?? 'end',
      line: oneOf(`${at}.line`, e.line, LINES) ?? 'solid',
      path: oneOf(`${at}.path`, e.path, PATHS) ?? 'curved',
      width: oneOf(`${at}.width`, e.width, Object.keys(EDGE_WIDTHS) as EdgeOptions['width'][]) ?? 'thin',
      color: color(`${at}.color`, e.color, Object.keys(EDGE_COLORS) as (keyof typeof EDGE_COLORS)[]) ?? 'grey',
    }
    if (source && target) edges.push({ source, target, ...(label?.trim() && { label: label.trim() }), data: edgeData(options), id })
  })
  edges.forEach((e, i) => e.id && (ids.get(e.id)!.internal = String(i + 1)))
  dividers.forEach((d, i) => d.id && (ids.get(d.id)!.internal = String(placedCount + i + 1)))

  // --- The Animation: Cues name what they animate by its id in the file.
  const OPTION_HINTS: Record<OptionKey, string> = {
    variant: '',
    color: '',
    place: '',
    from: `should be one of ${list(SIDES)}`,
    scale: 'should be a number above 0, 1 being its own size',
    width: `should be one of ${list(Object.keys(EDGE_WIDTHS))}`,
    repeat: 'should be "end" or a whole number of times, 1 or more',
    turns: 'should be a number of turns, from -20 to 20',
    dx: 'should be a number of pixels',
    dy: 'should be a number of pixels',
    dim: 'should be a number from 0 (the rest hidden) to 1 (not dimmed)',
    symbol: `should be one of ${list(SYMBOLS)}`,
    text: 'should be text',
    count: 'should be a whole number from 1 to 12',
    reverse: 'should be true or false',
    hold: 'should be true or false',
  }
  const cues: object[] = []
  array('animation', top.animation).forEach((value, i) => {
    const at = `animation[${i}]`
    const id = String(i + 1)
    if (isObj(value) && 'pause' in value) {
      const p = fields(at, value, ['pause', 'loop'])
      if (p && p.pause !== true) fail(`${at}.pause`, 'should be true')
      if (p && p.loop !== undefined && typeof p.loop !== 'boolean') fail(`${at}.loop`, 'should be true or false')
      return void cues.push({ id, pause: true, ...(p?.loop === true && { loop: true }) })
    }
    const c = fields(at, value, ['target', 'effect', 'start', 'delay', 'duration', 'easing', ...OPTION_KEYS])
    if (!c) return
    const effect = c.effect === undefined ? void fail(`${at}.effect`, 'is required') : oneOf<EffectName>(`${at}.effect`, c.effect, EFFECT_NAMES)
    // A Caption is of the view: it names no target. Every other Effect names what it animates.
    const caption = effect === 'caption'
    if (caption && c.target !== undefined) fail(`${at}.target`, 'is not for a Caption, which shows over the whole view')
    const name = caption ? undefined : str(`${at}.target`, c.target, { required: !!effect })
    const target = name === undefined ? undefined : ids.get(name)
    if (name !== undefined && !target) fail(`${at}.target`, `"${name}" isn't the id of a Node, Frame, Text, Divider or Edge`)
    const kind: TargetKind = caption ? 'view' : target?.kind === 'Edge' ? 'edge' : 'node'
    const divider = target?.kind === 'Divider'
    if (effect && target) {
      const fit = (e: EffectName) => (EFFECTS[e].kinds as readonly string[]).includes(kind) && (!divider || DIVIDER_EFFECTS.includes(e))
      if (!fit(effect)) fail(`${at}.effect`, `"${effect}" doesn't apply to ${a(target.kind)}; it can take ${list(EFFECT_NAMES.filter(fit))}`)
    }
    let start: unknown = 'after'
    if (typeof c.start === 'number' && Number.isFinite(c.start) && c.start >= 0) start = { at: c.start }
    else if (c.start === 'with' || c.start === 'after') start = c.start
    else if (c.start !== undefined) fail(`${at}.start`, 'should be "after", "with" or a number of seconds from the start of its Step')
    const delay = num(`${at}.delay`, c.delay)
    if (delay !== undefined && delay < 0) fail(`${at}.delay`, "can't be less than 0")
    const duration = num(`${at}.duration`, c.duration, { positive: true })
    if (c.easing !== undefined && !isEasing(c.easing))
      fail(`${at}.easing`, `should be one of ${list(EASING_NAMES)}, or a curve of your own as [x1, y1, x2, y2] with both x from 0 to 1`)
    // Each option belongs to some Effects only, and takes values of its own.
    const options: Record<string, unknown> = {}
    for (const key of OPTION_KEYS) {
      if (c[key] === undefined || !effect) continue
      if (!hasOption(effect, key)) {
        fail(`${at}.${key}`, `is for ${list(OPTIONS[key].effects as EffectName[])} only`)
        continue
      }
      if (key === 'color') {
        effect === 'color' && kind === 'node' && !divider ? color(`${at}.color`, c.color, FILL_NAMES) : color(`${at}.color`, c.color, Object.keys(EDGE_COLORS))
      } else if (key === 'variant' && target) oneOf(`${at}.variant`, c.variant, VARIANTS[kind])
      else if (key === 'place') oneOf(`${at}.place`, c.place, caption ? CAPTION_PLACES : CALLOUT_PLACES)
      else if (OPTIONS[key].read(c[key], { kind, divider }) === undefined) fail(`${at}.${key}`, OPTION_HINTS[key])
      options[key] = c[key]
    }
    if (effect && (caption || (name && target))) cues.push({ id, target: caption ? VIEW : { kind, id: name }, effect, start, delay, duration, easing: c.easing, ...options })
  })

  // --- Where everything goes: as the file says, or laid out as Tidy would.
  const all = [...nodes, ...frames, ...texts]
  const placed = all.filter((r) => r.box.x !== undefined && r.box.y !== undefined)
  if (placed.length && placed.length < all.length) fail('Positions', 'give x and y to every Node, Frame and Text, or to none of them and let the import lay them out')
  if (dividers.length && all.length && !placed.length) fail('dividers', 'are drawn where x1, y1, x2 and y2 say; give x and y to every Node, Frame and Text too, so the Dividers fall where they should')
  if (placed.length) frames.forEach((f, i) => (f.box.width === undefined || f.box.height === undefined) && fail(`frames[${i}]`, 'needs a width and a height when it has x and y'))
  if (errors.length) return { errors }

  const internal = (id: string) => ids.get(id)!.internal
  let boxes: Record<string, Box>
  if (placed.length) {
    boxes = Object.fromEntries(all.map((r) => [internal(r.id), r.box as Box]))
  } else {
    const sized = [
      ...nodes.map((n) => ({ id: internal(n.id), ...guessSize(n.data as NodeData, n.box) })),
      ...frames.map((f) => ({ id: internal(f.id), width: f.box.width ?? FRAME_SIZE.width, height: f.box.height ?? FRAME_SIZE.height, frame: true })),
    ]
    const parents = Object.fromEntries([...inFrame].map(([node, frame]) => [internal(node), internal(frame)]))
    boxes = tidy(sized, edges, direction, parents)
    // An empty Frame keeps the size the file gave it.
    for (const f of frames) if (!f.contains!.length) boxes[internal(f.id)] = { ...boxes[internal(f.id)], ...sizeOf(f.box) }
    // Texts are notes beside the drawing, as Tidy leaves them: in a column to its right.
    const drawing = Object.values(boxes)
    let [tx, ty] = drawing.length ? [Math.max(...drawing.map((b) => b.x + b.width)) + 80, Math.min(...drawing.map((b) => b.y))] : [0, 0]
    for (const t of texts) {
      const size = { width: t.box.width ?? TEXT_WIDTH, height: t.box.height ?? guessTextHeight(t.data.label as string, t.box.width ?? TEXT_WIDTH) }
      boxes[internal(t.id)] = { x: tx, y: ty, ...size }
      ty += size.height + 40
    }
  }

  const sides = direction === 'LR' ? { targetPosition: Position.Left, sourcePosition: Position.Right } : {}
  const canvasNodes = [
    ...nodes.map((n) => {
      const { x, y } = boxes[internal(n.id)]
      return { id: internal(n.id), type: NODE_TYPE, position: { x, y }, data: { ...n.data, ...sizeOf(n.box) }, ...sides }
    }),
    ...frames.map((f) => {
      const { x, y, width, height } = boxes[internal(f.id)]
      return { id: internal(f.id), type: FRAME_TYPE, position: { x, y }, data: { ...f.data, width, height }, zIndex: -1 }
    }),
    ...texts.map((t) => {
      const { x, y } = boxes[internal(t.id)]
      return { id: internal(t.id), type: TEXT_TYPE, position: { x, y }, data: { ...t.data, width: t.box.width ?? TEXT_WIDTH, ...sizeOf({ height: t.box.height }) } }
    }),
    ...dividers.map((d, i) => {
      const { position, ends } = placeDivider(d.a, d.b)
      return { id: String(placedCount + i + 1), type: DIVIDER_TYPE, position, data: { ...ends, ...d.data } }
    }),
  ]
  const lines = dividers.map(({ a, b }) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) }))
  const bounds = all.length || lines.length ? frameAround([...Object.values(boxes), ...lines]) : { x: 0, y: 0, width: 1, height: 1 }
  const { x, y, zoom } = viewportFor(bounds, SCREEN, 24)
  return {
    title: title!.trim(),
    notes,
    canvas: serialiseCanvas({
      nodes: canvasNodes,
      edges: edges.map(({ id: _, ...e }, i) => ({ id: String(i + 1), type: 'default', ...e })),
      viewport: { x, y, zoom },
      snap: top.snap === true,
      // Each Cue's target by its canvas id now: a Cue was read only when its target was found.
      animation: storedAnimation(
        parseAnimation(
          cues.map((c) => ('target' in c && (c.target as Target).kind !== 'view' ? { ...c, target: { ...(c.target as object), id: internal((c.target as Target).id) } } : c)),
          (id) => Number(id) > placedCount,
        ),
      ),
    }),
    counts: { nodes: nodes.length, frames: frames.length, texts: texts.length, dividers: dividers.length, edges: edges.length, cues: cues.filter((c) => 'target' in c).length },
    unlinked,
  }
}

/** "a Node", "an Edge". */
const a = (kind: string) => `${/^[AEIOU]/.test(kind) ? 'an' : 'a'} ${kind}`

// shortcut: the viewport fits a canvas of about this size; a much smaller window shows part of the Diagram until "Fit" is pressed.
const SCREEN = { width: 900, height: 470 }

const sizeOf = ({ width, height }: { width?: number; height?: number }) => ({ ...(width !== undefined && { width }), ...(height !== undefined && { height }) })

// shortcut: a Node's size before the browser has drawn it, from its text at the canvas's 12px; a label in wide letters may make
// Nodes overlap a little after import, which Tidy then puts right with the real sizes.
export function guessSize(data: NodeData, given: { width?: number; height?: number }): { width: number; height: number } {
  const PER_LINE = 30 // characters across the widest Node, 14rem less its padding
  const lines = data.label.split('\n').flatMap((l) => Array.from({ length: Math.max(1, Math.ceil(l.length / PER_LINE)) }, (_, i) => l.slice(i * PER_LINE, (i + 1) * PER_LINE)))
  const text = { width: Math.max(...lines.map((l) => l.length)) * 6.5, height: lines.length * 16 }
  const fit = shapeLayout(shapeOf(data.shape), text, given.width ? { width: given.width, height: given.height } : undefined, 1)
  const box = fit ?? { width: Math.min(224, Math.max(64, text.width + 26)), height: text.height + 18 }
  return { width: given.width ?? box.width, height: given.height ?? box.height }
}

// shortcut: a Text's height before the browser has drawn it, about one 17px line per 6.5px character across it; Markdown
// headings and lists run a little taller, so a long Text may touch the next one after import.
function guessTextHeight(text: string, width: number): number {
  const perLine = Math.max(1, Math.floor((width - 16) / 6.5))
  const lines = text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0)
  return lines * 17 + 14
}

// --- Writing a Diagram file: the inverse of readDiagramFile, so a Diagram exported and imported again is the same Diagram.

/** The title of the Record a linked Node points at, or undefined when it is gone. */
export type TitleOf = (type: RecordType, id: number) => string | undefined

/**
 * A Diagram as a Diagram file, with every position, so it imports exactly as it is. Ids come from the labels
 * ("approve", "approve-2"); Edges and Dividers get one only when a Cue needs to name them.
 */
export function writeDiagramFile(title: string, notes: string, canvas: Canvas, titleOf: TitleOf): object {
  const taken = new Set<string>()
  const slug = (text: unknown, fallback: string) => {
    const base = String(text ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/, '') || fallback
    let id = base
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
    taken.add(id)
    return id
  }
  const animation = parseAnimation(canvas.animation, (id) => canvas.nodes.some((n) => n.id === id && n.type === DIVIDER_TYPE))
  const animated = new Set(animation.flatMap((i) => ('target' in i ? [`${i.target.kind} ${i.target.id}`] : [])))
  const fileId = new Map<string, string>()
  const at = (n: { position: { x: number; y: number } }) => ({ x: n.position.x, y: n.position.y })
  const size = (d: { width?: number; height?: number }) => ({ ...(d.width !== undefined && { width: d.width }), ...(d.height !== undefined && { height: d.height }) })
  const look = (d: NodeData) => ({ ...(d.fill && { fill: d.fill }), ...(d.border && { border: d.border }), ...(d.borderWidth && { borderWidth: d.borderWidth }) })

  const nodes: object[] = []
  const frames: object[] = []
  const texts: object[] = []
  const dividers: object[] = []
  for (const n of canvas.nodes) {
    const d = (n.data ?? { label: '' }) as NodeData
    if (n.type === FRAME_TYPE) {
      const id = slug(d.label, 'frame')
      fileId.set(`node ${n.id}`, id)
      frames.push({ id, label: d.label, ...look(d), ...at(n), ...size(d) })
    } else if (n.type === TEXT_TYPE) {
      const id = slug(d.label.split('\n')[0].replace(/[#*`_[\]]/g, ''), 'text')
      fileId.set(`node ${n.id}`, id)
      texts.push({ id, text: d.label, ...(d.fill && { fill: d.fill }), ...at(n), ...size(d) })
    } else if (n.type === DIVIDER_TYPE) {
      const [a, b] = dividerEnds(n.position, n.data as object)
      const { line, width, color } = lineOptions(n.data)
      const id = animated.has(`node ${n.id}`) ? slug('', 'divider') : undefined
      if (id) fileId.set(`node ${n.id}`, id)
      dividers.push({ ...(id && { id }), x1: a.x, y1: a.y, x2: b.x, y2: b.y, ...(line !== 'solid' && { line }), ...(width !== 'thin' && { width }), ...(color !== 'grey' && { color }) })
    } else {
      const linked = d.recordType && d.recordId !== undefined ? titleOf(d.recordType as RecordType, d.recordId) : undefined
      const id = slug(linked ?? d.label, 'node')
      fileId.set(`node ${n.id}`, id)
      nodes.push({
        id,
        ...(linked === undefined ? { label: d.label } : { link: { type: d.recordType, title: linked } }),
        ...(d.shape && { shape: d.shape }),
        ...look(d),
        ...at(n),
        ...size(d),
      })
    }
  }
  const edges = canvas.edges.map((e) => {
    const { arrow, line, path, width, color } = edgeOptions(e.data)
    const id = animated.has(`edge ${e.id}`) ? slug(e.label || `${fileId.get(`node ${e.source}`)}-${fileId.get(`node ${e.target}`)}`, 'edge') : undefined
    if (id) fileId.set(`edge ${e.id}`, id)
    return {
      ...(id && { id }),
      from: fileId.get(`node ${e.source}`),
      to: fileId.get(`node ${e.target}`),
      ...(e.label && { label: String(e.label) }),
      // The file's default arrow is "end"; a canvas Edge without one has none.
      ...(arrow !== 'end' && { arrow }),
      ...(line !== 'solid' && { line }),
      ...(path !== 'curved' && { path }),
      ...(width !== 'thin' && { width }),
      ...(color !== 'grey' && { color }),
    }
  })
  const cues = animation.flatMap((item): Record<string, unknown>[] => {
    if (!('target' in item)) return [{ pause: true, ...(item.loop && { loop: true }) }]
    const target = item.target.kind === 'view' ? undefined : fileId.get(`${item.target.kind} ${item.target.id}`)
    if (!target && item.target.kind !== 'view') return []
    const { id: _, target: __, start, ...rest } = (storedAnimation([item]) as Record<string, unknown>[])[0]
    return [{ ...(target && { target }), ...rest, ...(start !== undefined && { start: typeof start === 'object' ? (start as { at: number }).at : start }) }]
  })
  const lr = canvas.nodes.some((n) => n.sourcePosition === Position.Right)
  return {
    format: DIAGRAM_FORMAT,
    version: DIAGRAM_VERSION,
    title,
    ...(notes.trim() && { notes }),
    layout: lr ? 'LR' : 'TB',
    ...(canvas.snap && { snap: true }),
    ...(nodes.length && { nodes }),
    ...(frames.length && { frames }),
    ...(texts.length && { texts }),
    ...(dividers.length && { dividers }),
    ...(edges.length && { edges }),
    ...(cues.some((c) => 'target' in c) && { animation: cues }),
  }
}

