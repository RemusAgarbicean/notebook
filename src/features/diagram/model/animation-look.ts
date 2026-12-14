import type { Mix, Value } from './animation-runtime'
import { edgeColor, type EdgeOptions } from './canvas'
import { fillVars } from './fills'

// What one Node or Edge looks like at a moment of its Animation, as styles: from what sample() gives for it
// and its own look. Colors that change are mixed by the browser (color-mix), so a palette fill keeps
// following the light or dark theme while it changes.

/** What sample() gives for one target. */
export type Look = Record<string, Value>

const round = (v: number) => Math.round(v * 1000) / 1000
const isMix = (v: Value | undefined): v is Mix => typeof v === 'object' && v !== null
const num = (v: Value | undefined, fallback: number) => (typeof v === 'number' ? v : fallback)
const lerp = (a: number, b: number, p: number) => a + (b - a) * p

/** `p` of the way from one CSS color to another. */
export const mixColor = (from: string, to: string, p: number) =>
  p >= 1 ? to : p <= 0 ? from : `color-mix(in srgb, ${to} ${round(p * 100)}%, ${from})`

/** A line color by its stored name, as CSS. */
export const lineCss = (color: string) => edgeColor(color as EdgeOptions['color']) ?? color

/** How much a pulse grows a Node at its height. */
export const PULSE = 0.12

// The glow at its strongest: its color by name and how strong, 0 to 1; none when nothing glows.
function glowOf(look: Look): { color: string; strength: number } | null {
  let best: { color: string; strength: number } | null = null
  for (const prop in look)
    if (prop.startsWith('glow:') && num(look[prop], 0) > (best?.strength ?? 0)) best = { color: prop.slice(5), strength: num(look[prop], 0) }
  return best
}

/**
 * The style of a Node, Frame or Text: shown or not, its size, its glow and its fill. `own` is its stored fill,
 * `empty` the background it has with none. `filled` says it shows a fill now, which a Text needs to know.
 */
export function boxLook(look: Look | undefined, own: unknown, empty: string): { style: Record<string, string>; filled: boolean } {
  const style: Record<string, string> = {}
  if (!look) return { style, filled: false }
  const opacity = num(look.opacity, 1)
  if (opacity !== 1) style.opacity = String(round(opacity))
  const scale = num(look.pop, 1) * num(look.scale, 1) * (1 + PULSE * num(look.pulse, 0))
  if (scale !== 1) style.transform = `scale(${round(scale)})`
  const glow = glowOf(look)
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

/** A line as it is at a moment: an Edge or a Divider. `color` is CSS; `draw` how much of it is drawn, 0 to 1. */
export type LineLook = {
  opacity: number
  color: string
  width: number
  draw: number
  /** How far its dashes have moved, in rounds, while it flows; null when it does not. */
  flow: number | null
  /** The tokens on it: how far along, 0 to 1, and their color. */
  tokens: { p: number; color: string }[]
}

/** The look of a line whose own color (CSS) and width are these. */
export function lineLook(look: Look | undefined, own: { color: string; width: number }): LineLook {
  const color = look?.color
  const width = look?.width
  const shown: LineLook = {
    opacity: num(look?.opacity, 1),
    color: isMix(color) ? mixColor(color.from === null ? own.color : lineCss(String(color.from)), lineCss(String(color.to)), color.p) : own.color,
    width: isMix(width) ? round(lerp(width.from === null ? own.width : Number(width.from), Number(width.to), width.p)) : own.width,
    draw: num(look?.draw, 1),
    flow: typeof look?.flow === 'number' ? look.flow : null,
    tokens: [],
  }
  for (const prop in look ?? {}) {
    const p = look![prop]
    if (!prop.startsWith('token:') || typeof p !== 'number') continue
    const tokenColor = prop.split(':')[2]
    shown.tokens.push({ p, color: tokenColor ? lineCss(tokenColor) : shown.color })
  }
  return shown
}
