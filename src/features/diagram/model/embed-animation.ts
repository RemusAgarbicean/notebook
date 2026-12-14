import runtime from './animation-runtime.js?raw'
import type { Schedule } from './animation'
import { lineCss, PULSE } from './animation-look'
import { fillVars } from './fills'

// The Animation in an embed page: its Schedule with every color resolved for the page's theme, and a script that
// plays it on the picture, with its own controls. The script uses the very sampler the app does (animation-runtime.js).

export type EmbedPlayback = {
  /** Plays by itself when the page opens; otherwise it waits at the start for Play or a click. */
  autoplay: boolean
  /** Starts again at the end. */
  loop: boolean
}

type Theme = 'light' | 'dark'
type Seg = Schedule['segments'][number]

/**
 * The Schedule as the embed plays it: a Node's fill as the #rrggbb of the theme, a line's color as CSS, so the page
 * needs no palette. `isLine` says which Nodes are Dividers, whose Change color takes a line color.
 */
export function embedSchedule(schedule: Schedule, theme: Theme, isLine: (key: string) => boolean = () => false): Pick<Schedule, 'initial' | 'segments' | 'pauses' | 'total'> {
  const shade = (f: unknown) => (f === null ? null : (fillVars(f)[`--fill-${theme}`] ?? String(f)))
  const segments = schedule.segments.map((seg): Seg => {
    if (seg.kind === 'mix' && (seg.prop === 'color' || (seg.prop === 'fill' && isLine(seg.key))))
      return { ...seg, prop: 'color', from: seg.from === null ? null : lineCss(String(seg.from)), to: lineCss(String(seg.to)) }
    if (seg.kind === 'mix' && seg.prop === 'fill') return { ...seg, from: shade(seg.from), to: shade(seg.to)! }
    if (seg.prop.startsWith('glow:')) return { ...seg, prop: `glow:${lineCss(seg.prop.slice(5))}` }
    if (seg.prop.startsWith('token:')) {
      const [, id, color] = seg.prop.split(':')
      return { ...seg, prop: `token:${id}:${color ? lineCss(color) : ''}` }
    }
    return seg
  })
  return { initial: schedule.initial, segments, pauses: schedule.pauses, total: schedule.total }
}

/** What the embed page carries: both Schedules (the second for a viewer who wants less motion) and how it plays. */
export type EmbedAnimation = { schedule: ReturnType<typeof embedSchedule>; reduced: ReturnType<typeof embedSchedule> } & EmbedPlayback

// JSON inside a <script>: nothing in it may close the element.
const safeJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c')

/** The markup and script that animate the picture; they go after the page's own script, which defines `svg` and `tools`. */
export function animationScript(animation: EmbedAnimation): string {
  return `<script type="application/json" id="animation">${safeJson(animation)}</script>
<script>
(() => {
${runtime.replace(/^export /gm, '')}
const A = JSON.parse(document.getElementById('animation').textContent)
const S = matchMedia('(prefers-reduced-motion: reduce)').matches ? A.reduced : A.schedule
const num = (v, d) => (typeof v === 'number' ? v : d)
const mix = (from, to, p) => (p >= 1 ? to : p <= 0 ? from : 'color-mix(in srgb, ' + to + ' ' + Math.round(p * 1000) / 10 + '%, ' + from + ')')
const NS = 'http://www.w3.org/2000/svg'
const byId = (cls, id) => svg.querySelector('.' + cls + '[data-id="' + CSS.escape(id) + '"]')

// What each animated Node or Edge looks like now: it keeps its own look to go back to and to mix from.
function nodeTarget(id) {
  const box = byId('vue-flow__node', id)?.firstElementChild
  if (!box) return null
  const shapes = [...box.querySelectorAll('.shape-fill')]
  const line = box.querySelector('.divider-line')
  const frame = box.classList.contains('diagram-frame')
  const cs = getComputedStyle(box)
  const own = { bg: cs.backgroundColor, fills: shapes.map((p) => getComputedStyle(p).fill), stroke: line && getComputedStyle(line).stroke, transform: box.style.transform }
  return (look) => {
    box.style.opacity = num(look.opacity, 1)
    const s = num(look.pop, 1) * num(look.scale, 1) * (1 + ${PULSE} * num(look.pulse, 0))
    box.style.transform = s === 1 ? own.transform : 'scale(' + s + ')'
    let glow = null
    for (const k in look) if (k.startsWith('glow:') && num(look[k], 0) > (glow ? glow.g : 0)) glow = { c: k.slice(5), g: look[k] }
    box.style.filter = glow ? 'drop-shadow(0 0 ' + (3 + 9 * glow.g) + 'px ' + mix('transparent', glow.c, glow.g) + ')' : ''
    const f = line ? look.color : look.fill
    if (line) line.style.stroke = f ? mix(f.from ?? own.stroke, f.to, f.p) : own.stroke
    else if (shapes.length) shapes.forEach((p, i) => (p.style.fill = f ? mix(f.from ?? own.fills[i], f.to, f.p) : own.fills[i]))
    else box.style.backgroundColor = f ? mix(f.from ?? own.bg, frame ? 'color-mix(in srgb, ' + f.to + ' 35%, transparent)' : f.to, f.p) : own.bg
  }
}
function edgeTarget(id) {
  const g = byId('vue-flow__edge', id)
  const path = g?.querySelector('.vue-flow__edge-path')
  if (!path) return null
  const heads = [...g.querySelectorAll('.diagram-arrow')]
  const labels = [...g.querySelectorAll('.vue-flow__edge-textwrapper, .vue-flow__edge-textbg, .vue-flow__edge-text')]
  const cs = getComputedStyle(path)
  const own = { stroke: cs.stroke, width: parseFloat(cs.strokeWidth) || 1.5, dashed: cs.strokeDasharray && cs.strokeDasharray !== 'none' }
  const length = path.getTotalLength()
  const tokens = {}
  return (look) => {
    g.style.opacity = num(look.opacity, 1)
    const c = look.color ? mix(look.color.from ?? own.stroke, look.color.to, look.color.p) : own.stroke
    const w = look.width ? (look.width.from ?? own.width) + (look.width.to - (look.width.from ?? own.width)) * look.width.p : own.width
    const draw = num(look.draw, 1)
    const flow = typeof look.flow === 'number' ? look.flow : null
    Object.assign(path.style, { stroke: c, strokeWidth: w + 'px', strokeDasharray: '', strokeDashoffset: '' })
    if (draw < 1) Object.assign(path.style, { strokeDasharray: length + ' ' + (length + 1), strokeDashoffset: length * (1 - draw) })
    else if (own.dashed || flow !== null) Object.assign(path.style, { strokeDasharray: w * 4 + ' ' + w * 2.5, strokeDashoffset: flow === null ? 0 : -flow * 4 * w * 6.5 })
    for (const h of heads) Object.assign(h.style, { fill: c, visibility: draw < 1 ? 'hidden' : '' })
    for (const l of labels) l.style.visibility = draw < 1 ? 'hidden' : ''
    for (const k in tokens) if (typeof look[k] !== 'number') tokens[k].remove(), delete tokens[k]
    for (const k in look) {
      if (!k.startsWith('token:') || typeof look[k] !== 'number') continue
      const dot = (tokens[k] ||= g.appendChild(document.createElementNS(NS, 'circle')))
      const at = path.getPointAtLength(look[k] * length)
      dot.setAttribute('cx', at.x)
      dot.setAttribute('cy', at.y)
      dot.setAttribute('r', 3 + w)
      dot.style.fill = k.split(':')[2] || c
    }
  }
}
const targets = {}
for (const seg of S.segments) if (!(seg.key in targets)) targets[seg.key] = (seg.key[0] === 'n' ? nodeTarget : edgeTarget)(seg.key.slice(2))
for (const key in S.initial) if (!(key in targets)) targets[key] = (key[0] === 'n' ? nodeTarget : edgeTarget)(key.slice(2))

// The clock: plays, waits at a Pause when stepping, and lets what repeats go on while it waits.
let t = 0, idle = 0, playing = false, stopAt = S.total, last = 0
function draw() {
  const looks = sample(S, t, t + idle)
  for (const key in targets) targets[key] && targets[key](looks[key] || {})
  playButton.textContent = playing ? '❚❚' : '▶'
  playButton.setAttribute('aria-label', playing ? 'Pause' : 'Play')
}
function tick(now) {
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
  last = now
  if (playing) {
    t += dt
    if (t >= stopAt) {
      if (A.loop && stopAt >= S.total && S.total > 0) t = 0
      else (t = stopAt), (playing = false)
    }
  } else idle += dt
  draw()
  requestAnimationFrame(tick)
}
function play(stepping) {
  // Stepping on while a Step plays finishes it at once.
  if (stepping && playing) return void ((t = Math.min(stopAt, S.total)), (idle = 0), (playing = false))
  if (t >= S.total - 1e-6) (t = 0), (idle = 0)
  stopAt = stepping ? (S.pauses.find((p) => p > t + 1e-6) ?? S.total) : S.total
  playing = true
}
function back() {
  const marks = [0, ...S.pauses]
  const before = marks.filter((m) => m < t - 0.05)
  t = before.length ? before.at(-1) : 0
  idle = 0
  playing = false
}
const tools = document.getElementById('tools')
const button = (label, title, text, onClick) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', title, textContent: text, onclick: onClick })
  b.setAttribute('aria-label', label)
  tools.prepend(b)
  return b
}
if (S.pauses.length) button('Next step', 'Next step (Space or →)', '⏭', () => play(true))
const playButton = button('Play', 'Play / pause', '▶', () => (playing ? (playing = false) : play(false)))
if (S.pauses.length) button('Previous step', 'Previous step (←)', '⏮', back)
addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'ArrowRight') play(!!S.pauses.length), e.preventDefault()
  else if (e.key === 'ArrowLeft') back()
})
if (A.autoplay) play(false)
requestAnimationFrame(tick)
})()
</script>`
}
