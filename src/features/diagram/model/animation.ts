import { EDGE_COLORS, EDGE_WIDTHS, type EdgeOptions } from './canvas'
import { FILL_NAMES, isCustomColor, type Fill } from './fills'
import { sample, type Easing, type EasingName, type Segment, type Value } from './animation-runtime'

export type { Easing } from './animation-runtime'

// A Diagram's Animation: Cues, each one Effect on one Node or Edge (or, for a Caption, on the view), and Pauses
// that split it into Steps. It is kept in the canvas JSON under `animation`; a Diagram without one stores nothing.
// `resolve` turns it into a Schedule: when each Cue runs, and the segments animation-runtime.js samples.

export type TargetKind = 'node' | 'edge' | 'view'
/** A Node, Frame, Text or Divider (all of them Vue Flow nodes), an Edge, by its id on the canvas; or the view, for a Caption. */
export type Target = { kind: TargetKind; id: string }
/** The view a Caption shows over. */
export const VIEW: Target = { kind: 'view', id: 'view' }

/** The colors a line, a glow or a token can take: the Edge palette or a color of the user's own. */
export type LineColor = EdgeOptions['color']
export type LineWidth = EdgeOptions['width']
export type Repeat = number | 'end'

/** Where an Effect belongs in the Animate panel. */
export type EffectGroup = 'enter' | 'exit' | 'emphasis' | 'motion' | 'line' | 'explain'
export const GROUP_LABELS: Record<EffectGroup, string> = {
  enter: 'Enter',
  exit: 'Exit',
  emphasis: 'Emphasis',
  motion: 'Motion',
  line: 'Lines',
  explain: 'Explain',
}

/** What each Effect is for, what it can animate and how long it runs unless told otherwise. */
export const EFFECTS = {
  appear: { label: 'Appear', group: 'enter', kinds: ['node', 'edge'], duration: 0.5, hint: 'Hidden until it comes in: fades, grows, slides, or an Edge draws itself on' },
  disappear: { label: 'Disappear', group: 'exit', kinds: ['node', 'edge'], duration: 0.5, hint: 'Goes away: fades, shrinks, slides out, or an Edge erases itself' },
  color: { label: 'Change color', group: 'emphasis', kinds: ['node', 'edge'], duration: 0.5, hint: 'Takes another fill or line color, and keeps it' },
  size: { label: 'Change size', group: 'emphasis', kinds: ['node'], duration: 0.4, hint: 'Grows or shrinks, and keeps that size' },
  pulse: { label: 'Pulse', group: 'emphasis', kinds: ['node'], duration: 1.2, hint: 'Swells and settles, a few times or until the end' },
  glow: { label: 'Glow', group: 'emphasis', kinds: ['node'], duration: 1.5, hint: 'A colored glow around it while the Cue runs' },
  shake: { label: 'Shake', group: 'emphasis', kinds: ['node'], duration: 0.6, hint: 'Shakes side to side: a problem, a rejection' },
  bounce: { label: 'Bounce', group: 'emphasis', kinds: ['node'], duration: 0.8, hint: 'Hops up and lands, each hop lower' },
  spin: { label: 'Spin', group: 'emphasis', kinds: ['node'], duration: 0.8, hint: 'Turns round: a cycle, a refresh' },
  blink: { label: 'Blink', group: 'emphasis', kinds: ['node', 'edge'], duration: 1, hint: 'Flashes off and on' },
  spotlight: { label: 'Spotlight', group: 'emphasis', kinds: ['node', 'edge'], duration: 2, hint: 'Dims everything else while it runs' },
  move: { label: 'Move', group: 'motion', kinds: ['node'], duration: 0.8, hint: 'Moves by some distance, and stays there' },
  thickness: { label: 'Change thickness', group: 'line', kinds: ['edge'], duration: 0.4, hint: 'A thicker or thinner line, kept' },
  flow: { label: 'Flow', group: 'line', kinds: ['edge'], duration: 1, hint: 'Dashes stream along it' },
  token: { label: 'Token', group: 'line', kinds: ['edge'], duration: 1.2, hint: 'Something travels along it: a dot, a shape, an emoji or a word' },
  callout: { label: 'Callout', group: 'explain', kinds: ['node'], duration: 3, hint: 'A speech bubble beside it that says what happens' },
  caption: { label: 'Caption', group: 'explain', kinds: ['view'], duration: 3, hint: 'A banner at the top or bottom of the view that says what happens' },
} as const satisfies Record<string, { label: string; group: EffectGroup; kinds: readonly TargetKind[]; duration: number; hint: string }>
export type EffectName = keyof typeof EFFECTS
export const EFFECT_NAMES = Object.keys(EFFECTS) as EffectName[]
/** The Effects a Divider takes: it is a line on its own, with no fill or text to animate. */
export const DIVIDER_EFFECTS: EffectName[] = ['appear', 'disappear', 'color', 'blink', 'spotlight', 'move', 'shake']

/** How a Node or an Edge comes and goes: a Node fades, grows or slides; an Edge draws itself along its path or fades. */
export const VARIANTS = { node: ['fade', 'grow', 'slide'], edge: ['draw', 'fade'], view: [] } as const
export type Variant = 'fade' | 'grow' | 'slide' | 'draw'
export type Side = 'left' | 'right' | 'top' | 'bottom'
export const SIDES: Side[] = ['bottom', 'top', 'left', 'right']
/** What travels along an Edge. `text` is an emoji or a short word of the Cue's own. */
export const SYMBOLS = ['dot', 'square', 'diamond', 'arrow', 'star', 'text'] as const
export type TokenSymbol = (typeof SYMBOLS)[number]
/** Where a Callout sits by its Node, and a Caption in the view. */
export const CALLOUT_PLACES = ['above', 'below', 'left', 'right'] as const
export const CAPTION_PLACES = ['bottom', 'top'] as const
export type Place = (typeof CALLOUT_PLACES)[number] | (typeof CAPTION_PLACES)[number]

/** The named curves; a Cue may also have a Bézier of its own. */
export const EASING_NAMES: EasingName[] = ['in-out', 'linear', 'in', 'out', 'overshoot', 'anticipate', 'bounce', 'elastic']
export const EASING_LABELS: Record<EasingName, string> = {
  'in-out': 'Smooth',
  linear: 'Even',
  in: 'Speed up',
  out: 'Slow down',
  overshoot: 'Overshoot',
  anticipate: 'Wind up',
  bounce: 'Bounce',
  elastic: 'Elastic',
}
/** The Bézier a named curve is, or is closest to: where the curve editor's handles start. */
export const EASING_BEZIERS: Record<EasingName, [number, number, number, number]> = {
  'in-out': [0.65, 0, 0.35, 1],
  linear: [0, 0, 1, 1],
  in: [0.32, 0, 0.67, 0],
  out: [0.33, 1, 0.68, 1],
  overshoot: [0.34, 1.56, 0.64, 1],
  anticipate: [0.36, 0, 0.66, -0.56],
  bounce: [0.33, 1, 0.68, 1],
  elastic: [0.33, 1, 0.68, 1],
}
const isBezier = (v: unknown): v is [number, number, number, number] =>
  Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === 'number' && Number.isFinite(n)) && v[0] >= 0 && v[0] <= 1 && v[2] >= 0 && v[2] <= 1
export const isEasing = (v: unknown): v is Easing => EASING_NAMES.includes(v as EasingName) || isBezier(v)

/** When a Cue starts: when the Cue before it ends, as it starts, or at a time from the start of its Step. */
export type Start = 'after' | 'with' | { at: number }

/** What every Cue has. */
type CueBase = {
  id: string
  target: Target
  effect: EffectName
  start: Start
  /** Seconds after the moment `start` names. */
  delay: number
  /** Seconds; for an Effect that repeats until the end, the length of one round. */
  duration: number
  easing: Easing
}
/** An Effect's own settings; each Effect takes only some (see OPTIONS). */
export type CueOptions = {
  /** Appear and Disappear: how. */
  variant?: Variant
  /** Appear and Disappear that slide: from (or to) which side. */
  from?: Side
  /** Change color: a fill for a Node, a line color for an Edge. Glow and Token: their color (a Token without one takes its Edge's). */
  color?: Fill | LineColor
  /** Change size: how big, the Node's own size being 1. Token: how big, 1 being its usual size. */
  scale?: number
  /** Change thickness. */
  width?: LineWidth
  /** Effects that repeat: how many times, or on until the end. */
  repeat?: Repeat
  /** Spin: how many times round; less than 0 turns the other way. */
  turns?: number
  /** Move: how far, in canvas pixels, right and down. */
  dx?: number
  dy?: number
  /** Spotlight: how visible everything else stays, 0 to 1. */
  dim?: number
  /** Token: what travels. */
  symbol?: TokenSymbol
  /** Token with the text symbol, Callout and Caption: what it says. */
  text?: string
  /** Token: how many, one after the other. */
  count?: number
  /** Token and Flow: from the Edge's target back to its source. */
  reverse?: boolean
  /** Callout: beside its Node; Caption: top or bottom of the view. */
  place?: Place
  /** Callout and Caption: stays until the end of its Step, not only for its duration. */
  hold?: boolean
}
export type Cue = CueBase & CueOptions
/** A Pause; one that loops plays the Step before it over and over, stepping through, until the next click. */
export type Pause = { id: string; pause: true; loop?: boolean }
export type Item = Cue | Pause
export type Animation = Item[]

export const isPause = (item: Item): item is Pause => 'pause' in item

// --- The options, and which Effects take them

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const number = (v: unknown, { min = -Infinity, max = Infinity } = {}) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : undefined)
const seconds = (v: unknown, fallback: number, min = 0) => number(v, { min }) ?? fallback
const lineColor = (v: unknown): LineColor | undefined => (isCustomColor(v) || (typeof v === 'string' && Object.hasOwn(EDGE_COLORS, v)) ? (v as LineColor) : undefined)
const fill = (v: unknown): Fill | undefined => (isCustomColor(v) || FILL_NAMES.includes(v as never) ? (v as Fill) : undefined)
const oneOf = <T extends string>(names: readonly T[]) => (v: unknown) => (names.includes(v as T) ? (v as T) : undefined)
const repeat = (v: unknown): Repeat | undefined => (v === 'end' ? 'end' : Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 100 ? (v as number) : undefined)

export type OptionKey = keyof CueOptions
/**
 * Each option: the Effects that take it, and how to read a stored value (undefined: not one it can be).
 * `kind` and `divider` say what the Cue animates, for the options whose values depend on it.
 */
export const OPTIONS: { [K in OptionKey]-?: { effects: readonly EffectName[]; read: (v: unknown, on: { kind: TargetKind; divider?: boolean }) => CueOptions[K] | undefined } } = {
  variant: { effects: ['appear', 'disappear'], read: (v, { kind }) => oneOf<Variant>(VARIANTS[kind])(v) },
  from: { effects: ['appear', 'disappear'], read: oneOf(SIDES) },
  color: { effects: ['color', 'glow', 'token'], read: (v, { kind, divider }) => (kind === 'node' && !divider ? (fill(v) ?? undefined) : lineColor(v)) },
  scale: { effects: ['size', 'token'], read: (v) => number(v, { min: 0.05, max: 20 }) },
  width: { effects: ['thickness'], read: oneOf(Object.keys(EDGE_WIDTHS) as LineWidth[]) },
  repeat: { effects: ['pulse', 'shake', 'bounce', 'blink', 'flow', 'token'], read: repeat },
  turns: { effects: ['spin'], read: (v) => number(v, { min: -20, max: 20 }) },
  dx: { effects: ['move'], read: (v) => number(v) },
  dy: { effects: ['move'], read: (v) => number(v) },
  dim: { effects: ['spotlight'], read: (v) => number(v, { min: 0, max: 1 }) },
  symbol: { effects: ['token'], read: oneOf(SYMBOLS) },
  text: { effects: ['token', 'callout', 'caption'], read: (v) => (typeof v === 'string' ? v.slice(0, 500) : undefined) },
  count: { effects: ['token'], read: (v) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 12 ? (v as number) : undefined) },
  reverse: { effects: ['token', 'flow'], read: (v) => (typeof v === 'boolean' ? v : undefined) },
  place: { effects: ['callout', 'caption'], read: (v) => oneOf<Place>([...CALLOUT_PLACES, ...CAPTION_PLACES])(v) },
  hold: { effects: ['callout', 'caption'], read: (v) => (typeof v === 'boolean' ? v : undefined) },
}
export const OPTION_KEYS = Object.keys(OPTIONS) as OptionKey[]
/** Whether an Effect takes an option. */
export const takes = (effect: EffectName, option: OptionKey) => (OPTIONS[option].effects as readonly string[]).includes(effect)

/** The defaults a new Cue of `effect` on a target of `kind` gets. Options without a default (a Token's color) are left out. */
export function cueDefaults(effect: EffectName, kind: TargetKind): Omit<Cue, 'id' | 'target' | 'effect' | 'start'> {
  const all: CueOptions = {
    variant: VARIANTS[kind][0],
    from: 'bottom',
    color: effect === 'glow' ? 'orange' : 'blue',
    scale: effect === 'token' ? 1 : 1.25,
    width: 'thick',
    repeat: { pulse: 2, shake: 4, bounce: 2, blink: 3, flow: 'end' as const, token: 1 }[effect as string] ?? 1,
    turns: 1,
    dx: 80,
    dy: 0,
    dim: 0.2,
    symbol: 'dot',
    text: effect === 'token' ? '📄' : effect === 'callout' ? 'What happens here' : 'What happens now',
    count: 1,
    reverse: false,
    place: effect === 'caption' ? 'bottom' : 'above',
    hold: false,
  }
  const options = Object.fromEntries(OPTION_KEYS.filter((k) => takes(effect, k) && !(effect === 'token' && k === 'color')).map((k) => [k, all[k]]))
  return { delay: 0, duration: EFFECTS[effect].duration, easing: 'in-out', ...options }
}

// --- Reading and writing what the canvas stores

/** The Animation stored in a canvas; empty for none, and anything it cannot make sense of is left out. `isDivider` names the Dividers. */
export function parseAnimation(stored: unknown, isDivider: (id: string) => boolean = () => false): Animation {
  if (!Array.isArray(stored)) return []
  const items: Animation = []
  const ids = new Set<string>()
  for (const raw of stored) {
    if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id || ids.has(raw.id)) continue
    if (raw.pause === true) {
      items.push({ id: raw.id, pause: true, ...(raw.loop === true && { loop: true }) })
      ids.add(raw.id)
      continue
    }
    const t = raw.target
    if (!isObj(t) || !['node', 'edge', 'view'].includes(t.kind as string) || typeof t.id !== 'string') continue
    const kind = t.kind as TargetKind
    const effect = raw.effect as EffectName
    if (!Object.hasOwn(EFFECTS, effect) || !(EFFECTS[effect].kinds as readonly string[]).includes(kind)) continue
    const d = cueDefaults(effect, kind)
    const start: Start = raw.start === 'with' ? 'with' : isObj(raw.start) ? { at: seconds(raw.start.at, 0) } : 'after'
    const cue: Cue = {
      id: raw.id,
      target: kind === 'view' ? VIEW : { kind, id: t.id },
      effect,
      start,
      delay: seconds(raw.delay, 0),
      duration: seconds(raw.duration, d.duration, 0.05),
      easing: isEasing(raw.easing) ? (Array.isArray(raw.easing) ? ([...raw.easing] as Easing) : raw.easing) : 'in-out',
    }
    const on = { kind, divider: kind === 'node' && isDivider(t.id) }
    for (const key of OPTION_KEYS) {
      if (!takes(effect, key)) continue
      const value = OPTIONS[key].read(raw[key], on) ?? (d as CueOptions)[key]
      if (value !== undefined) (cue as Record<string, unknown>)[key] = value
    }
    items.push(cue)
    ids.add(raw.id)
  }
  return items
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** What the canvas stores for an Animation: each Cue without what is its default. Undefined for none. */
export function storedAnimation(animation: Animation): object[] | undefined {
  if (!animation.some((i) => !isPause(i))) return undefined
  return animation.map((item) => {
    if (isPause(item)) return { id: item.id, pause: true, ...(item.loop && { loop: true }) }
    const d = cueDefaults(item.effect, item.target.kind) as CueOptions & { duration: number }
    const { id, target, effect, start, delay, duration, easing } = item
    const options = Object.fromEntries(OPTION_KEYS.filter((k) => takes(effect, k) && item[k] !== undefined && !same(item[k], d[k])).map((k) => [k, item[k]]))
    return {
      id,
      target: { kind: target.kind, id: target.id },
      effect,
      ...(start !== 'after' && { start }),
      ...(delay && { delay: round(delay) }),
      ...(duration !== d.duration && { duration: round(duration) }),
      ...(easing !== 'in-out' && { easing: Array.isArray(easing) ? easing.map((n) => round(n)) : easing }),
      ...options,
    }
  })
}

const round = (v: number) => Math.round(v * 100) / 100

// --- The Schedule

/** When one Cue runs, in seconds from the start of the Animation. `base` is the moment its `start` names, before the delay. */
export type Timing = { id: string; start: number; end: number; base: number; stepStart: number; step: number }

/** What the page needs to draw a Cue beyond its numbers: a glow's or token's look, a Caption's text, a Spotlight's target. */
export type CueStyle = {
  color?: string
  symbol?: TokenSymbol
  scale?: number
  text?: string
  count?: number
  reverse?: boolean
  place?: Place
  dim?: number
  /** A Spotlight's target, by its key: what stays lit. */
  key?: string
}

export type Schedule = {
  /** The Cues that run, in the Animation's order: those whose Node or Edge is gone are left out. */
  timings: Timing[]
  /** The moments playback stops at when stepping: one per Pause. */
  pauses: number[]
  /** For each Pause, whether the Step before it loops while playback waits there. */
  loops: boolean[]
  /** When the last Cue ends (or the last Pause, if later). */
  total: number
  initial: Record<string, Record<string, Value>>
  segments: Segment[]
  /** By Cue id. */
  styles: Record<string, CueStyle>
}

/** The key of a target in a Schedule and in what sample() gives. */
export const keyOf = (t: Target) => `${t.kind === 'node' ? 'n' : t.kind === 'edge' ? 'e' : 'v'}:${t.id}`
/** The key under which Spotlights are sampled: they act on everything. */
export const ALL = '*'

/** A property's value with nothing animating it. */
const RESTING: Record<string, number> = { opacity: 1, pop: 1, scale: 1, draw: 1, dx: 0, dy: 0, rotate: 0 }
/** How long a held Callout or Caption takes to fade once the next Step starts, in seconds. */
export const HOLD_FADE = 0.3
/** How far a slide comes from, in canvas pixels. */
export const SLIDE = 40
const SLIDE_FROM: Record<Side, [number, number]> = { left: [-SLIDE, 0], right: [SLIDE, 0], top: [0, -SLIDE], bottom: [0, SLIDE] }

/**
 * The Schedule of an Animation. `exists` says whether a Cue's Node or Edge is still on the canvas.
 * With `reduced` (the viewer prefers less motion) what moves becomes a glow or a fade, and Flow stays still.
 */
export function resolve(animation: Animation, exists: (t: Target) => boolean = () => true, { reduced = false } = {}): Schedule {
  const timings: Timing[] = []
  const pauses: number[] = []
  const loops: boolean[] = []
  let stepStart = 0
  let step = 0
  let prev = { start: 0, end: 0 }
  let last = 0
  const cues: Cue[] = []
  for (const item of animation) {
    if (isPause(item)) {
      stepStart = Math.max(last, stepStart)
      pauses.push(stepStart)
      loops.push(!!item.loop)
      step++
      prev = { start: stepStart, end: stepStart }
      continue
    }
    if (item.target.kind !== 'view' && !exists(item.target)) continue
    const base = item.start === 'after' ? prev.end : item.start === 'with' ? prev.start : stepStart + item.start.at
    const start = base + item.delay
    const end = start + item.duration
    timings.push({ id: item.id, start, end, base, stepStart, step })
    cues.push(item)
    prev = { start, end }
    last = Math.max(last, end)
  }
  const total = Math.max(last, pauses.at(-1) ?? 0)
  // A Callout or Caption that holds stays while playback waits at the end of its Step, and fades as the next one starts.
  const stepEnd = (step: number) => pauses[step] ?? total
  cues.forEach((cue, i) => cue.hold && (timings[i] = { ...timings[i], end: Math.max(timings[i].end, stepEnd(timings[i].step) + HOLD_FADE) }))

  // Segments in order of start, each tween starting from where its property is at that moment.
  const order = cues.map((cue, i) => ({ cue, timing: timings[i] })).sort((a, b) => a.timing.start - b.timing.start)
  const segments: Segment[] = []
  const styles: Schedule['styles'] = {}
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
    const repeating = (prop: string, kind: 'wave' | 'wiggle' | 'hop' | 'blink' | 'loop', more: object = {}) =>
      segments.push({ key, prop, kind, ...rounds(cue, start, end), ...more } as Segment)
    const bump = (prop: string, k = key) => segments.push({ key: k, prop, kind: 'bump', start, end: timing.end })
    const glow = (color: string) => {
      styles[cue.id] = { color }
      bump(`glow:${cue.id}`)
    }
    const node = cue.target.kind === 'node'
    const variant = reduced && cue.variant !== 'fade' ? 'fade' : cue.variant
    // Sliding in, the target starts `SLIDE` pixels away on its side; sliding out, it ends there.
    const [sx, sy] = SLIDE_FROM[cue.from ?? 'bottom']
    switch (cue.effect) {
      case 'appear':
        if (variant === 'draw') tween('opacity', 1, undefined, 0), tween('draw', 1, 0)
        else {
          tween('opacity', 1, 0)
          if (!node) tween('draw', 1, undefined, 0)
          else if (variant === 'grow') tween('pop', 1, 0)
          else {
            tween('pop', 1, undefined, 0)
            if (variant === 'slide') tween('dx', at(key, 'dx', start), at(key, 'dx', start) + sx), tween('dy', at(key, 'dy', start), at(key, 'dy', start) + sy)
          }
        }
        break
      case 'disappear':
        if (variant === 'draw') tween('draw', 0)
        else {
          tween('opacity', 0)
          if (variant === 'grow') tween('pop', 0)
          if (variant === 'slide') tween('dx', at(key, 'dx', start) + sx), tween('dy', at(key, 'dy', start) + sy)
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
        glow(String(cue.color))
        break
      case 'pulse':
        if (reduced) glow('orange')
        else repeating('pulse', 'wave')
        break
      case 'shake':
        if (reduced) glow('red')
        else repeating('shake', 'wiggle')
        break
      case 'bounce':
        if (reduced) glow('orange')
        else repeating('hop', 'hop')
        break
      case 'blink':
        repeating('blink', 'blink')
        break
      case 'spin':
        if (reduced) glow('orange')
        else tween('rotate', at(key, 'rotate', start) + 360 * cue.turns!)
        break
      case 'move':
        tween('dx', at(key, 'dx', start) + cue.dx!)
        tween('dy', at(key, 'dy', start) + cue.dy!)
        break
      case 'spotlight':
        styles[cue.id] = { key, dim: cue.dim }
        bump(`spot:${cue.id}`, ALL)
        break
      case 'flow':
        if (reduced) break
        repeating(cue.reverse ? 'flow-back' : 'flow', 'loop')
        break
      case 'token':
        styles[cue.id] = { ...(cue.color && { color: String(cue.color) }), symbol: cue.symbol, scale: cue.scale, text: cue.text, count: cue.count, reverse: cue.reverse }
        repeating(`token:${cue.id}`, 'loop', { ease: cue.easing })
        break
      case 'callout':
      case 'caption':
        styles[cue.id] = { text: cue.text, place: cue.place }
        bump(`${cue.effect}:${cue.id}`)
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
  return { timings, pauses, loops, total, initial, segments, styles }
}

// A repeating Effect: `repeat` rounds within the Cue, or rounds of its duration on until the end and past it.
function rounds(cue: Cue, start: number, end: number) {
  const forever = cue.repeat === 'end'
  return { start, end: forever ? null : end, period: forever ? cue.duration : (end - start) / ((cue.repeat as number) || 1) }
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

/** The Animation without the Cues of Nodes and Edges no longer on the canvas (Captions stay); the same one when there are none. */
export function prune(animation: Animation, exists: (t: Target) => boolean): Animation {
  const kept = animation.filter((i) => isPause(i) || i.target.kind === 'view' || exists(i.target))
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
