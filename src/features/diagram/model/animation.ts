import { EDGE_COLORS, EDGE_WIDTHS, type EdgeOptions } from './canvas'
import { FILL_NAMES, isCustomColor, type Fill } from './fills'
import { sample, type Easing, type Segment, type Value } from './animation-runtime'

// A Diagram's Animation: Cues, each one Effect on one Node or Edge, and Pauses that split it into Steps.
// It is kept in the canvas JSON under `animation`; a Diagram without one stores nothing.
// `resolve` turns it into a Schedule: when each Cue runs, and the segments animation-runtime.js samples.

export type TargetKind = 'node' | 'edge'
/** A Node, Frame, Text or Divider (all of them Vue Flow nodes), or an Edge, by its id on the canvas. */
export type Target = { kind: TargetKind; id: string }

/** The colors a line, a glow or a token can take: the Edge palette or a color of the user's own. */
export type LineColor = EdgeOptions['color']
export type LineWidth = EdgeOptions['width']
export type Repeat = number | 'end'

/** What each Effect is for, how long it runs and what it can be set to. */
export const EFFECTS = {
  appear: { label: 'Appear', kinds: ['node', 'edge'], duration: 0.5 },
  disappear: { label: 'Disappear', kinds: ['node', 'edge'], duration: 0.5 },
  color: { label: 'Change color', kinds: ['node', 'edge'], duration: 0.5 },
  size: { label: 'Change size', kinds: ['node'], duration: 0.4 },
  pulse: { label: 'Pulse', kinds: ['node'], duration: 1.2 },
  glow: { label: 'Glow', kinds: ['node'], duration: 1.5 },
  thickness: { label: 'Change thickness', kinds: ['edge'], duration: 0.4 },
  flow: { label: 'Flow', kinds: ['edge'], duration: 1 },
  token: { label: 'Token', kinds: ['edge'], duration: 1.2 },
} as const satisfies Record<string, { label: string; kinds: readonly TargetKind[]; duration: number }>
export type EffectName = keyof typeof EFFECTS
export const EFFECT_NAMES = Object.keys(EFFECTS) as EffectName[]

/** How a Node or an Edge comes and goes: a Node fades or grows, an Edge fades or draws itself along its path. */
export const VARIANTS = { node: ['fade', 'grow'], edge: ['draw', 'fade'] } as const
export type Variant = 'fade' | 'grow' | 'draw'
/** Effects that can repeat, and how often they do unless told otherwise. */
export const REPEATS: Partial<Record<EffectName, Repeat>> = { pulse: 2, flow: 'end', token: 1 }
export const EASING_NAMES: Easing[] = ['in-out', 'linear', 'in', 'out']
export const EASING_LABELS: Record<Easing, string> = { 'in-out': 'Smooth', linear: 'Even', in: 'Speed up', out: 'Slow down' }

/** When a Cue starts: when the Cue before it ends, as it starts, or at a time from the start of its Step. */
export type Start = 'after' | 'with' | { at: number }

export type Cue = {
  id: string
  target: Target
  effect: EffectName
  start: Start
  /** Seconds after the moment `start` names. */
  delay: number
  /** Seconds; for an Effect that repeats until the end, the length of one round. */
  duration: number
  easing: Easing
  /** Appear and Disappear: how. */
  variant?: Variant
  /** Change color: a fill for a Node, a line color for an Edge. Glow and Token: their color (a Token without one takes its Edge's). */
  color?: Fill | LineColor
  /** Change size: how big, the Node's own size being 1. */
  scale?: number
  /** Change thickness. */
  width?: LineWidth
  /** Pulse, Flow and Token: how many times, or on until the end. */
  repeat?: Repeat
}
export type Pause = { id: string; pause: true }
export type Item = Cue | Pause
export type Animation = Item[]

export const isPause = (item: Item): item is Pause => 'pause' in item

// --- Reading and writing what the canvas stores

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const seconds = (v: unknown, fallback: number, min = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= min ? v : fallback)
const lineColor = (v: unknown): LineColor | undefined => (isCustomColor(v) || (typeof v === 'string' && Object.hasOwn(EDGE_COLORS, v)) ? (v as LineColor) : undefined)
const fill = (v: unknown): Fill | undefined => (isCustomColor(v) || FILL_NAMES.includes(v as never) ? (v as Fill) : undefined)

/** The defaults a new Cue of `effect` on a target of `kind` gets. */
export function cueDefaults(effect: EffectName, kind: TargetKind): Omit<Cue, 'id' | 'target' | 'effect' | 'start'> {
  return {
    delay: 0,
    duration: EFFECTS[effect].duration,
    easing: 'in-out',
    ...((effect === 'appear' || effect === 'disappear') && { variant: VARIANTS[kind][0] }),
    ...(effect === 'color' && { color: 'blue' as const }),
    ...(effect === 'size' && { scale: 1.25 }),
    ...(effect === 'thickness' && { width: 'thick' as const }),
    ...(effect === 'glow' && { color: 'orange' as const }),
    ...(REPEATS[effect] !== undefined && { repeat: REPEATS[effect] }),
  }
}

/** The Animation stored in a canvas; empty for none, and anything it cannot make sense of is left out. */
export function parseAnimation(stored: unknown): Animation {
  if (!Array.isArray(stored)) return []
  const items: Animation = []
  const ids = new Set<string>()
  for (const raw of stored) {
    if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id || ids.has(raw.id)) continue
    if (raw.pause === true) {
      items.push({ id: raw.id, pause: true })
      ids.add(raw.id)
      continue
    }
    const t = raw.target
    if (!isObj(t) || (t.kind !== 'node' && t.kind !== 'edge') || typeof t.id !== 'string') continue
    const kind = t.kind
    const effect = raw.effect as EffectName
    if (!Object.hasOwn(EFFECTS, effect) || !(EFFECTS[effect].kinds as readonly string[]).includes(kind)) continue
    const d = cueDefaults(effect, kind)
    const start: Start = raw.start === 'with' ? 'with' : isObj(raw.start) ? { at: seconds(raw.start.at, 0) } : 'after'
    const cue: Cue = {
      id: raw.id,
      target: { kind, id: t.id },
      effect,
      start,
      delay: seconds(raw.delay, 0),
      duration: seconds(raw.duration, d.duration, 0.05),
      easing: EASING_NAMES.includes(raw.easing as Easing) ? (raw.easing as Easing) : 'in-out',
    }
    if (d.variant) cue.variant = (VARIANTS[kind] as readonly string[]).includes(raw.variant as string) ? (raw.variant as Variant) : d.variant
    if (effect === 'color') cue.color = (kind === 'node' ? fill(raw.color) : lineColor(raw.color)) ?? d.color
    if (effect === 'glow') cue.color = lineColor(raw.color) ?? d.color
    if (effect === 'token' && lineColor(raw.color)) cue.color = lineColor(raw.color)
    if (effect === 'size') cue.scale = seconds(raw.scale, d.scale!, 0.05)
    if (effect === 'thickness') cue.width = Object.hasOwn(EDGE_WIDTHS, raw.width as string) ? (raw.width as LineWidth) : d.width
    if (d.repeat !== undefined) cue.repeat = raw.repeat === 'end' ? 'end' : typeof raw.repeat === 'number' && Number.isInteger(raw.repeat) && raw.repeat >= 1 ? raw.repeat : d.repeat
    items.push(cue)
    ids.add(raw.id)
  }
  return items
}

/** What the canvas stores for an Animation: each Cue without what is its default. Undefined for none. */
export function storedAnimation(animation: Animation): object[] | undefined {
  if (!animation.some((i) => !isPause(i))) return undefined
  return animation.map((item) => {
    if (isPause(item)) return { id: item.id, pause: true }
    const d = cueDefaults(item.effect, item.target.kind)
    const { id, target, effect, start, delay, duration, easing, variant, color, scale, width, repeat } = item
    return {
      id,
      target: { kind: target.kind, id: target.id },
      effect,
      ...(start !== 'after' && { start }),
      ...(delay && { delay: round(delay) }),
      ...(duration !== d.duration && { duration: round(duration) }),
      ...(easing !== 'in-out' && { easing }),
      ...(variant && variant !== d.variant && { variant }),
      ...(color && (color !== d.color || effect === 'token') && { color }),
      ...(scale !== undefined && scale !== d.scale && { scale }),
      ...(width && width !== d.width && { width }),
      ...(repeat !== undefined && repeat !== d.repeat && { repeat }),
    }
  })
}

const round = (v: number) => Math.round(v * 100) / 100

// --- The Schedule

/** When one Cue runs, in seconds from the start of the Animation. `base` is the moment its `start` names, before the delay. */
export type Timing = { id: string; start: number; end: number; base: number; stepStart: number; step: number }

export type Schedule = {
  /** The Cues that run, in the Animation's order: those whose Node or Edge is gone are left out. */
  timings: Timing[]
  /** The moments playback stops at when stepping: one per Pause. */
  pauses: number[]
  /** When the last Cue ends (or the last Pause, if later). */
  total: number
  initial: Record<string, Record<string, Value>>
  segments: Segment[]
}

/** The key of a target in a Schedule and in what sample() gives. */
export const keyOf = (t: Target) => `${t.kind === 'node' ? 'n' : 'e'}:${t.id}`

/** A property's value with nothing animating it. */
const RESTING: Record<string, number> = { opacity: 1, pop: 1, scale: 1, draw: 1 }

/**
 * The Schedule of an Animation. `exists` says whether a Cue's Node or Edge is still on the canvas.
 * With `reduced` (the viewer prefers less motion) a Pulse is a Glow, growing and drawing are fades, and Flow stays still.
 */
export function resolve(animation: Animation, exists: (t: Target) => boolean = () => true, { reduced = false } = {}): Schedule {
  const timings: Timing[] = []
  const pauses: number[] = []
  let stepStart = 0
  let step = 0
  let prev = { start: 0, end: 0 }
  let last = 0
  const cues: Cue[] = []
  for (const item of animation) {
    if (isPause(item)) {
      stepStart = Math.max(last, stepStart)
      pauses.push(stepStart)
      step++
      prev = { start: stepStart, end: stepStart }
      continue
    }
    if (!exists(item.target)) continue
    const base = item.start === 'after' ? prev.end : item.start === 'with' ? prev.start : stepStart + item.start.at
    const start = base + item.delay
    const end = start + item.duration
    timings.push({ id: item.id, start, end, base, stepStart, step })
    cues.push(item)
    prev = { start, end }
    last = Math.max(last, end)
  }
  const total = Math.max(last, pauses.at(-1) ?? 0)

  // Segments in order of start, each tween starting from where its property is at that moment.
  const order = cues.map((cue, i) => ({ cue, timing: timings[i] })).sort((a, b) => a.timing.start - b.timing.start)
  const segments: Segment[] = []
  const at = (key: string, prop: string, t: number): number => {
    const value = sample({ initial: {}, segments: segments.filter((s) => s.key === key && s.prop === prop) }, t)[key]?.[prop]
    return typeof value === 'number' ? value : RESTING[prop]
  }
  const lastMix = new Map<string, string | number>()
  for (const { cue, timing } of order) {
    const key = keyOf(cue.target)
    const { start, end } = timing
    const ease = cue.easing
    const tween = (prop: string, to: number, from?: number, length = end - start) =>
      segments.push({ key, prop, kind: 'tween', start, end: start + length, from: from ?? at(key, prop, start), to, ease })
    const mix = (prop: string, to: string | number) => {
      segments.push({ key, prop, kind: 'mix', start, end, from: lastMix.get(`${key} ${prop}`) ?? null, to, ease })
      lastMix.set(`${key} ${prop}`, to)
    }
    const node = cue.target.kind === 'node'
    const variant = reduced ? 'fade' : cue.variant
    switch (cue.effect) {
      case 'appear':
        if (variant === 'draw') tween('opacity', 1, undefined, 0), tween('draw', 1, 0)
        else {
          tween('opacity', 1, 0)
          if (node) tween('pop', 1, variant === 'grow' ? 0 : undefined, variant === 'grow' ? undefined : 0)
          else tween('draw', 1, undefined, 0)
        }
        break
      case 'disappear':
        if (variant === 'draw') tween('draw', 0)
        else {
          tween('opacity', 0)
          if (variant === 'grow') tween('pop', 0)
        }
        break
      case 'color':
        mix(node ? 'fill' : 'color', cue.color!)
        break
      case 'size':
        tween('scale', cue.scale!)
        break
      case 'thickness':
        mix('width', EDGE_WIDTHS[cue.width!])
        break
      case 'glow':
        segments.push({ key, prop: `glow:${cue.color}`, kind: 'bump', start, end })
        break
      case 'pulse':
        if (reduced) segments.push({ key, prop: 'glow:orange', kind: 'bump', start, end })
        else segments.push({ key, prop: 'pulse', kind: 'wave', ...rounds(cue, start, end) })
        break
      case 'flow':
        if (reduced) break
        segments.push({ key, prop: 'flow', kind: 'loop', ...rounds(cue, start, end) })
        break
      case 'token':
        segments.push({ key, prop: `token:${cue.id}:${cue.color ?? ''}`, kind: 'loop', ...rounds(cue, start, end), ease: cue.easing })
        break
    }
  }
  // Before its first Cue, a property is where that Cue starts it: hidden, for one that appears.
  const initial: Schedule['initial'] = {}
  const seen = new Set<string>()
  for (const seg of segments) {
    if (seg.kind !== 'tween' || seen.has(`${seg.key} ${seg.prop}`)) continue
    seen.add(`${seg.key} ${seg.prop}`)
    if (seg.from !== RESTING[seg.prop]) (initial[seg.key] ||= {})[seg.prop] = seg.from
  }
  return { timings, pauses, total, initial, segments }
}

// A repeating Effect: `repeat` rounds within the Cue, or rounds of its duration on until the end and past it.
function rounds(cue: Cue, start: number, end: number) {
  const forever = cue.repeat === 'end'
  return { start, end: forever ? null : end, period: forever ? cue.duration : (end - start) / (cue.repeat as number) }
}

/** The Steps of a Schedule as [start, end] pairs: one more than there are Pauses. */
export function steps({ pauses, total }: Pick<Schedule, 'pauses' | 'total'>): [number, number][] {
  const marks = [0, ...pauses, Math.max(total, pauses.at(-1) ?? 0)]
  return marks.slice(0, -1).map((m, i) => [m, marks[i + 1]])
}

/** The Step a moment falls in, counted from 0; a moment on a Pause belongs to the Step it ends. */
export function stepAt(schedule: Pick<Schedule, 'pauses'>, t: number): number {
  return schedule.pauses.filter((p) => p < t).length
}

// --- Editing: each change gives a new Animation, so undo keeps the old one.

/** An id for a new Cue or Pause. */
const nextItemId = (animation: Animation) => String(Math.max(0, ...animation.map((i) => Number(i.id) || 0)) + 1)

/**
 * The Animation with `effect` on each target, after the item `after` (at the end when there is none).
 * The first starts after the Cue before it, the rest with it, so they run together. Gives the new Cues' ids too.
 */
export function addCues(animation: Animation, targets: Target[], effect: EffectName, after?: string): { animation: Animation; ids: string[] } {
  const fit = targets.filter((t) => (EFFECTS[effect].kinds as readonly string[]).includes(t.kind))
  const first = Number(nextItemId(animation))
  const added: Cue[] = fit.map((target, i) => ({ id: String(first + i), target, effect, start: i ? 'with' : 'after', ...cueDefaults(effect, target.kind) }))
  const at = after === undefined ? animation.length : animation.findIndex((i) => i.id === after) + 1 || animation.length
  return { animation: [...animation.slice(0, at), ...added, ...animation.slice(at)], ids: added.map((c) => c.id) }
}

/** The Animation with a Pause after the item `after`, or at the end. */
export function addPause(animation: Animation, after?: string): { animation: Animation; id: string } {
  const id = nextItemId(animation)
  const at = after === undefined ? animation.length : animation.findIndex((i) => i.id === after) + 1 || animation.length
  return { animation: [...animation.slice(0, at), { id, pause: true }, ...animation.slice(at)], id }
}

/** The Animation with one Cue changed. */
export const updateCue = (animation: Animation, id: string, change: Partial<Omit<Cue, 'id'>>): Animation =>
  animation.map((i) => (i.id === id && !isPause(i) ? { ...i, ...change } : i))

export const removeItems = (animation: Animation, ids: string[]): Animation => animation.filter((i) => !ids.includes(i.id))

/** The Animation with an item moved one place earlier (-1) or later (1). */
export function moveItem(animation: Animation, id: string, by: -1 | 1): Animation {
  const from = animation.findIndex((i) => i.id === id)
  const to = from + by
  if (from < 0 || to < 0 || to >= animation.length) return animation
  const next = [...animation]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

/** The Animation with a copy of a Cue right after it, starting when it ends. */
export function duplicateCue(animation: Animation, id: string): { animation: Animation; id: string } {
  const at = animation.findIndex((i) => i.id === id)
  const cue = animation[at]
  if (!cue || isPause(cue)) return { animation, id }
  const copy: Cue = { ...structuredClone(cue), id: nextItemId(animation), start: 'after', delay: 0 }
  return { animation: [...animation.slice(0, at + 1), copy, ...animation.slice(at + 1)], id: copy.id }
}

/** The Animation without the Cues of Nodes and Edges no longer on the canvas; the same one when there are none. */
export function prune(animation: Animation, exists: (t: Target) => boolean): Animation {
  const kept = animation.filter((i) => isPause(i) || exists(i.target))
  return kept.length === animation.length ? animation : kept
}

/**
 * The Animation with a Cue moved to start at `time` (seconds from the start of the Animation), as dragging its bar does.
 * A Cue that starts at a time gets that time; one that follows another gets the delay that puts it there.
 */
export function retime(animation: Animation, schedule: Schedule, id: string, time: number): Animation {
  const timing = schedule.timings.find((t) => t.id === id)
  const cue = animation.find((i) => i.id === id)
  if (!timing || !cue || isPause(cue)) return animation
  const change = typeof cue.start === 'object' ? { start: { at: round(Math.max(0, time - timing.stepStart)) } } : { delay: round(Math.max(0, time - timing.base)) }
  return updateCue(animation, id, change)
}

/** The Animation with a Cue made to end at `time`, as dragging the end of its bar does. */
export function resize(animation: Animation, schedule: Schedule, id: string, time: number): Animation {
  const timing = schedule.timings.find((t) => t.id === id)
  if (!timing) return animation
  return updateCue(animation, id, { duration: round(Math.max(0.1, time - timing.start)) })
}
