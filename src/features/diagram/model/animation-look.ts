import type { Mix, Value } from './animation-runtime'
import { ALL, type CueStyle, type Place, type TokenSymbol } from './animation'
import { edgeColor, type EdgeOptions } from './canvas'
import { fillVars } from './fills'

// What one Node or Edge looks like at a moment of its Animation, as styles: from what sample() gives for it,
// the Cues' styles and its own look. Colors that change are mixed by the browser (color-mix), so a palette fill
// keeps following the light or dark theme while it changes.

/** What sample() gives for one target. */
export type Look = Record<string, Value>
/** What sample() gives for all of them. */
export type Frame = Record<string, Look>
export type Styles = Record<string, CueStyle>

const round = (v: number) => Math.round(v * 1000) / 1000
const isMix = (v: Value | undefined): v is Mix => typeof v === 'object' && v !== null
const num = (v: Value | undefined, fallback: number) => (typeof v === 'number' ? v : fallback)
const lerp = (a: number, b: number, p: number) => a + (b - a) * p

/** `p` of the way from one CSS color to another. */
export const mixColor = (from: string, to: string, p: number) =>
  p >= 1 ? to : p <= 0 ? from : `color-mix(in srgb, ${to} ${round(p * 100)}%, ${from})`

/** A line color by its stored name, as CSS. */
export const lineCss = (color: string) => edgeColor(color as EdgeOptions['color']) ?? color

/** How much a pulse grows a Node at its height; how far a shake swings and a bounce hops, in canvas pixels. */
export const PULSE = 0.12
export const SHAKE = 8
export const HOP = 18

/** The props of a look that belong to Cues of one kind (`glow`, `token`…), with the Cue's id and its value. */
function perCue(look: Look | undefined, kind: string): { id: string; value: Value }[] {
  const found: { id: string; value: Value }[] = []
  for (const prop in look ?? {}) if (prop.startsWith(`${kind}:`)) found.push({ id: prop.slice(kind.length + 1), value: look![prop] })
  return found
}

/**
 * How visible a target stays under the Spotlights now on: 1 when there are none or it is lit by one,
 * else as dim as the strongest one makes everything else.
 */
export function spotlit(frame: Frame | null | undefined, styles: Styles, key: string): number {
  const spots = perCue(frame?.[ALL], 'spot').filter(({ value }) => num(value, 0) > 0)
  if (!spots.length || spots.some(({ id }) => styles[id]?.key === key)) return 1
  return Math.min(...spots.map(({ id, value }) => lerp(1, styles[id]?.dim ?? 0.2, num(value, 0))))
}

/**
 * The style of a Node, Frame or Text: shown or not, where it has moved, its size, turn, glow and fill.
 * `own` is its stored fill, `empty` the background it has with none, `lit` what spotlit() says.
 * `filled` says it shows a fill now, which a Text needs to know.
 */
export function boxLook(look: Look | undefined, own: unknown, empty: string, styles: Styles = {}, lit = 1): { style: Record<string, string>; filled: boolean } {
  const style: Record<string, string> = {}
  const opacity = num(look?.opacity, 1) * num(look?.blink, 1) * lit
  if (opacity !== 1) style.opacity = String(round(opacity))
  if (!look) return { style, filled: false }
  const scale = num(look.pop, 1) * num(look.scale, 1) * (1 + PULSE * num(look.pulse, 0))
  const [x, y] = [num(look.dx, 0) + SHAKE * num(look.shake, 0), num(look.dy, 0) - HOP * num(look.hop, 0)]
  const turn = num(look.rotate, 0)
  const transform = [x || y ? `translate(${round(x)}px, ${round(y)}px)` : '', turn ? `rotate(${round(turn)}deg)` : '', scale !== 1 ? `scale(${round(scale)})` : '']
  if (transform.some(Boolean)) style.transform = transform.filter(Boolean).join(' ')
  const glow = perCue(look, 'glow').reduce<{ color: string; strength: number } | null>(
    (best, { id, value }) => (num(value, 0) > (best?.strength ?? 0) ? { color: styles[id]?.color ?? 'orange', strength: num(value, 0) } : best),
    null,
  )
  if (glow && glow.strength > 0) {
    const c = mixColor('transparent', lineCss(glow.color), glow.strength)
    style.filter = `drop-shadow(0 0 ${round(3 + 9 * glow.strength)}px ${c}) drop-shadow(0 0 ${round(2 * glow.strength)}px ${c})`
  }
  const fill = look.fill
  if (!isMix(fill)) return { style, filled: false }
  const shades = (f: unknown) => {
    const vars = fillVars(f)
    return { light: vars['--fill-light'] ?? empty, dark: vars['--fill-dark'] ?? empty, text: vars['--fill-text'] }
  }
  const [from, to] = [shades(fill.from ?? own), shades(fill.to)]
  style['--fill-light'] = mixColor(from.light, to.light, fill.p)
  style['--fill-dark'] = mixColor(from.dark, to.dark, fill.p)
  style['--fill-text'] = (fill.p < 0.5 ? from.text : to.text) ?? 'var(--dg-text)'
  return { style, filled: true }
}

/** One token on a line: how far along, 0 to 1, and how it looks. */
export type Token = { p: number; color: string; symbol: TokenSymbol; scale: number; text?: string }

/** A line as it is at a moment: an Edge or a Divider. `color` is CSS; `draw` how much of it is drawn, 0 to 1. */
export type LineLook = {
  opacity: number
  color: string
  width: number
  draw: number
  /** How far its dashes have moved, in rounds (less than 0: backwards), while it flows; null when it does not. */
  flow: number | null
  tokens: Token[]
}

/** How far apart the tokens of a train run, as a share of the line. */
export const TRAIN_GAP = 0.08

/** The look of a line whose own color (CSS) and width are these. */
export function lineLook(look: Look | undefined, own: { color: string; width: number }, styles: Styles = {}, lit = 1): LineLook {
  const color = look?.color
  const width = look?.width
  const flow = typeof look?.flow === 'number' ? look.flow : typeof look?.['flow-back'] === 'number' ? -look['flow-back'] : null
  const shown: LineLook = {
    opacity: num(look?.opacity, 1) * num(look?.blink, 1) * lit,
    color: isMix(color) ? mixColor(color.from === null ? own.color : lineCss(String(color.from)), lineCss(String(color.to)), color.p) : own.color,
    width: isMix(width) ? round(lerp(width.from === null ? own.width : Number(width.from), Number(width.to), width.p)) : own.width,
    draw: num(look?.draw, 1),
    flow,
    tokens: [],
  }
  for (const { id, value } of perCue(look, 'token')) {
    if (typeof value !== 'number') continue
    const s = styles[id] ?? {}
    // A train: the first token leads, the others follow at even gaps, each shown once it is on the line.
    for (let i = 0; i < (s.count ?? 1); i++) {
      const along = value - i * TRAIN_GAP
      if (along < 0) continue
      shown.tokens.push({ p: s.reverse ? 1 - along : along, color: s.color ? lineCss(s.color) : shown.color, symbol: s.symbol ?? 'dot', scale: s.scale ?? 1, text: s.text })
    }
  }
  return shown
}

/** The Callouts or Captions showing in a look, with their text and place, and how far in they are (0 to 1). */
export function notes(look: Look | undefined, kind: 'callout' | 'caption', styles: Styles): { id: string; text: string; place: Place; shown: number }[] {
  return perCue(look, kind)
    .filter(({ value }) => num(value, 0) > 0)
    .map(({ id, value }) => ({ id, text: styles[id]?.text ?? '', place: styles[id]?.place ?? (kind === 'caption' ? 'bottom' : 'above'), shown: num(value, 0) }))
}

/** The SVG path of a token's symbol, centred on 0,0, `r` its size; pointing right (an arrow turns with the line). */
export function symbolPath(symbol: TokenSymbol, r: number): string | null {
  const f = (n: number) => round(n * r)
  switch (symbol) {
    case 'square':
      return `M${f(-0.85)} ${f(-0.85)}H${f(0.85)}V${f(0.85)}H${f(-0.85)}Z`
    case 'diamond':
      return `M0 ${f(-1.2)}L${f(1.2)} 0L0 ${f(1.2)}L${f(-1.2)} 0Z`
    case 'arrow':
      return `M${f(-1)} ${f(-1)}L${f(1.3)} 0L${f(-1)} ${f(1)}L${f(-0.4)} 0Z`
    case 'star': {
      const points = Array.from({ length: 10 }, (_, i) => {
        const [a, d] = [(Math.PI / 5) * i - Math.PI / 2, i % 2 ? 0.5 : 1.3]
        return `${f(Math.cos(a) * d)} ${f(Math.sin(a) * d)}`
      })
      return `M${points.join('L')}Z`
    }
    default:
      return null
  }
}
