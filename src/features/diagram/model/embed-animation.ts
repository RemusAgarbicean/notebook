import runtime from './animation-runtime.js?raw'
import { ALL, type Schedule } from './animation'
import { HOP, lineCss, PULSE, SHAKE, symbolPath, TRAIN_GAP } from './animation-look'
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
/** The Schedule as the page plays it; `ink` and `paper` color its Callouts and Captions. */
export type EmbedSchedule = Pick<Schedule, 'initial' | 'segments' | 'pauses' | 'loops' | 'total' | 'styles'> & { ink: string; paper: string }

/**
 * The Schedule as the embed plays it: a Node's fill as the #rrggbb of the theme, a line's, glow's or token's color as CSS,
 * so the page needs no palette; a token's symbol as its path. `isLine` says which Nodes are Dividers, whose Change color
 * takes a line color.
 */
export function embedSchedule(schedule: Schedule, theme: Theme, isLine: (key: string) => boolean = () => false): EmbedSchedule {
  const shade = (f: unknown) => (f === null ? null : (fillVars(f)[`--fill-${theme}`] ?? String(f)))
  const segments = schedule.segments.map((seg): Seg => {
    if (seg.kind === 'mix' && (seg.prop === 'color' || (seg.prop === 'fill' && isLine(seg.key))))
      return { ...seg, prop: 'color', from: seg.from === null ? null : lineCss(String(seg.from)), to: lineCss(String(seg.to)) }
    if (seg.kind === 'mix' && seg.prop === 'fill') return { ...seg, from: shade(seg.from), to: shade(seg.to)! }
    return seg
  })
  const styles = Object.fromEntries(
    Object.entries(schedule.styles).map(([id, s]) => [
      id,
      { ...s, ...(s.color && { color: lineCss(s.color) }), ...(s.symbol && s.symbol !== 'dot' && s.symbol !== 'text' && { d: symbolPath(s.symbol, 1) }) },
    ]),
  )
  const [ink, paper] = theme === 'dark' ? ['#fafafa', '#18181b'] : ['#18181b', '#fafafa']
  return { initial: schedule.initial, segments, pauses: schedule.pauses, loops: schedule.loops, total: schedule.total, styles, ink, paper }
}

/** What the embed page carries: both Schedules (the second for a viewer who wants less motion) and how it plays. */
export type EmbedAnimation = { schedule: EmbedSchedule; reduced: EmbedSchedule } & EmbedPlayback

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
const ST = S.styles || {}
const num = (v, d) => (typeof v === 'number' ? v : d)
const mix = (from, to, p) => (p >= 1 ? to : p <= 0 ? from : 'color-mix(in srgb, ' + to + ' ' + Math.round(p * 1000) / 10 + '%, ' + from + ')')
const NS = 'http://www.w3.org/2000/svg'
const byId = (cls, id) => svg.querySelector('.' + cls + '[data-id="' + CSS.escape(id) + '"]')
// The props of a look for Cues of one kind, as [cue id, value].
const perCue = (look, kind) => Object.keys(look || {}).filter((k) => k.startsWith(kind + ':')).map((k) => [k.slice(kind.length + 1), look[k]])
const SPOT = ${JSON.stringify(ALL)}
// How visible a target stays under the Spotlights on now.
function lit(looks, key) {
  const spots = perCue(looks[SPOT], 'spot').filter(([, v]) => v > 0)
  if (!spots.length || spots.some(([id]) => ST[id] && ST[id].key === key)) return 1
  return Math.min(...spots.map(([id, v]) => 1 + ((ST[id] ? ST[id].dim : 0.2) - 1) * v))
}
// A Callout's bubble, or a Caption's banner, made once and shown as far as it is in. The picture's Nodes carry every
// computed style inline, the text fill among them, so the bubble sets its own.
const bubble = (parent, css) => {
  const d = parent.appendChild(document.createElement('div'))
  d.setAttribute('role', 'note')
  d.style.cssText = 'position:absolute;z-index:10;pointer-events:none;width:max-content;border-radius:8px;white-space:pre-line;box-shadow:0 4px 12px rgba(0,0,0,.25);background:' + S.ink + ';color:' + S.paper + ';-webkit-text-fill-color:' + S.paper + ';' + css
  return d
}
const PLACES = {
  above: 'bottom:100%;left:50%;margin-bottom:12px;transform:translateX(-50%)',
  below: 'top:100%;left:50%;margin-top:12px;transform:translateX(-50%)',
  left: 'right:100%;top:50%;margin-right:12px;transform:translateY(-50%)',
  right: 'left:100%;top:50%;margin-left:12px;transform:translateY(-50%)',
}
function notes(host, look, kind, made, css) {
  for (const [id, v] of perCue(look, kind)) {
    const s = ST[id] || {}
    const el = (made[id] ||= bubble(host, css(s)))
    el.textContent = s.text || ''
    el.style.opacity = v
    el.style.display = v > 0 ? '' : 'none'
  }
  for (const id in made) if (!(look && (kind + ':' + id) in look)) made[id].style.display = 'none'
}

// What each animated Node or Edge looks like now: it keeps its own look to go back to and to mix from.
function nodeTarget(id) {
  const wrap = byId('vue-flow__node', id)
  const box = wrap && wrap.firstElementChild
  if (!box) return null
  const shapes = [...box.querySelectorAll('.shape-fill')]
  const line = box.querySelector('.divider-line')
  const frame = box.classList.contains('diagram-frame')
  const cs = getComputedStyle(box)
  const own = { bg: cs.backgroundColor, fills: shapes.map((p) => getComputedStyle(p).fill), stroke: line && getComputedStyle(line).stroke, transform: box.style.transform, opacity: box.style.opacity }
  const callouts = {}
  return (look, light) => {
    box.style.opacity = num(look.opacity, 1) * num(look.blink, 1) * light
    const s = num(look.pop, 1) * num(look.scale, 1) * (1 + ${PULSE} * num(look.pulse, 0))
    const x = num(look.dx, 0) + ${SHAKE} * num(look.shake, 0), y = num(look.dy, 0) - ${HOP} * num(look.hop, 0), r = num(look.rotate, 0)
    const t = (x || y ? 'translate(' + x + 'px,' + y + 'px) ' : '') + (r ? 'rotate(' + r + 'deg) ' : '') + (s !== 1 ? 'scale(' + s + ')' : '')
    box.style.transform = t || own.transform
    let glow = null
    for (const [cue, v] of perCue(look, 'glow')) if (v > (glow ? glow.g : 0)) glow = { c: (ST[cue] && ST[cue].color) || 'orange', g: v }
    box.style.filter = glow ? 'drop-shadow(0 0 ' + (3 + 9 * glow.g) + 'px ' + mix('transparent', glow.c, glow.g) + ')' : ''
    const f = line ? look.color : look.fill
    if (line) line.style.stroke = f ? mix(f.from ?? own.stroke, f.to, f.p) : own.stroke
    else if (shapes.length) shapes.forEach((p, i) => (p.style.fill = f ? mix(f.from ?? own.fills[i], f.to, f.p) : own.fills[i]))
    else box.style.backgroundColor = f ? mix(f.from ?? own.bg, frame ? 'color-mix(in srgb, ' + f.to + ' 35%, transparent)' : f.to, f.p) : own.bg
    notes(box, look, 'callout', callouts, (st) => 'max-width:224px;padding:6px 10px;font:12px/1.35 system-ui,sans-serif;text-align:left;' + (PLACES[st.place] || PLACES.above))
  }
}
function edgeTarget(id) {
  const g = byId('vue-flow__edge', id)
  const path = g && g.querySelector('.vue-flow__edge-path')
  if (!path) return null
  const heads = [...g.querySelectorAll('.diagram-arrow')]
  const labels = [...g.querySelectorAll('.vue-flow__edge-textwrapper, .vue-flow__edge-textbg, .vue-flow__edge-text')]
  const cs = getComputedStyle(path)
  const own = { stroke: cs.stroke, width: parseFloat(cs.strokeWidth) || 1.5, dashed: cs.strokeDasharray && cs.strokeDasharray !== 'none' }
  const length = path.getTotalLength()
  const at = (p) => path.getPointAtLength(Math.min(1, Math.max(0, p)) * length)
  let tokens = []
  return (look, light) => {
    g.style.opacity = num(look.opacity, 1) * num(look.blink, 1) * light
    const c = look.color ? mix(look.color.from ?? own.stroke, look.color.to, look.color.p) : own.stroke
    const w = look.width ? (look.width.from ?? own.width) + (look.width.to - (look.width.from ?? own.width)) * look.width.p : own.width
    const draw = num(look.draw, 1)
    const flow = typeof look.flow === 'number' ? look.flow : typeof look['flow-back'] === 'number' ? -look['flow-back'] : null
    Object.assign(path.style, { stroke: c, strokeWidth: w + 'px', strokeDasharray: '', strokeDashoffset: '' })
    if (draw < 1) Object.assign(path.style, { strokeDasharray: length + ' ' + (length + 1), strokeDashoffset: length * (1 - draw) })
    else if (own.dashed || flow !== null) Object.assign(path.style, { strokeDasharray: w * 4 + ' ' + w * 2.5, strokeDashoffset: flow === null ? 0 : -flow * 4 * w * 6.5 })
    for (const h of heads) Object.assign(h.style, { fill: c, visibility: draw < 1 ? 'hidden' : '' })
    for (const l of labels) l.style.visibility = draw < 1 ? 'hidden' : ''
    // Tokens are drawn afresh each frame: a train's length changes as it comes onto the line.
    for (const t of tokens) t.remove()
    tokens = []
    for (const [cue, v] of perCue(look, 'token')) {
      if (typeof v !== 'number') continue
      const s = ST[cue] || {}
      for (let i = 0; i < (s.count || 1); i++) {
        const along = v - i * ${TRAIN_GAP}
        if (along < 0) continue
        const p = s.reverse ? 1 - along : along
        const pt = at(p), a = at(p - 0.01), b = at(p + 0.01)
        const r = (3 + w) * (s.scale || 1)
        const t = g.appendChild(document.createElementNS(NS, 'g'))
        t.setAttribute('transform', 'translate(' + pt.x + ' ' + pt.y + ')')
        let el
        if (s.symbol === 'text') {
          el = t.appendChild(document.createElementNS(NS, 'text'))
          el.textContent = s.text || ''
          el.setAttribute('text-anchor', 'middle')
          el.setAttribute('dominant-baseline', 'central')
          el.setAttribute('font-size', r * 2)
          Object.assign(el.style, { fill: S.ink, paintOrder: 'stroke', stroke: S.paper, strokeWidth: 3, strokeLinejoin: 'round' })
        } else {
          el = t.appendChild(document.createElementNS(NS, s.d ? 'path' : 'circle'))
          if (s.d) {
            el.setAttribute('d', s.d)
            el.setAttribute('transform', (s.symbol === 'arrow' ? 'rotate(' + (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + ') ' : '') + 'scale(' + r + ')')
            Object.assign(el.style, { strokeWidth: 1.5 / r, vectorEffect: 'none' })
          } else el.setAttribute('r', r)
          Object.assign(el.style, { fill: s.color || c, stroke: S.paper })
          if (!s.d) el.style.strokeWidth = 1.5
        }
        tokens.push(t)
      }
    }
  }
}
const targets = {}
const add = (key) => key in targets || key === SPOT || key[0] === 'v' || (targets[key] = (key[0] === 'n' ? nodeTarget : edgeTarget)(key.slice(2)))
for (const seg of S.segments) add(seg.key)
for (const key in S.initial) add(key)
// A Spotlight dims everything else: every Node and Edge needs to be at hand.
if (S.segments.some((s) => s.key === SPOT)) {
  for (const n of svg.querySelectorAll('.vue-flow__node[data-id]')) add('n:' + n.getAttribute('data-id'))
  for (const e of svg.querySelectorAll('.vue-flow__edge[data-id]')) add('e:' + e.getAttribute('data-id'))
}
const captions = {}
const captionCss = (s) =>
  'position:fixed;left:50%;transform:translateX(-50%);max-width:min(40rem,90vw);padding:8px 16px;font:14px/1.35 system-ui,sans-serif;text-align:center;' +
  (s.place === 'top' ? 'top:12px' : 'bottom:48px')
const live = document.body.appendChild(document.createElement('div'))
live.setAttribute('aria-live', 'polite')

// The clock: plays, waits at a Pause when stepping, loops a Step whose Pause says so, and lets what repeats go on while it waits.
let t = 0, idle = 0, playing = false, stopAt = S.total, last = 0, looping = null
function draw() {
  const looks = sample(S, t, t + idle)
  for (const key in targets) targets[key] && targets[key](looks[key] || {}, lit(looks, key))
  notes(live, looks['v:view'], 'caption', captions, captionCss)
  playButton.textContent = playing ? '❚❚' : '▶'
  playButton.setAttribute('aria-label', playing ? 'Pause' : 'Play')
}
const stepOf = (i) => [i ? S.pauses[i - 1] : 0, S.pauses[i]]
function tick(now) {
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
  last = now
  if (looping) {
    t += dt
    if (t >= looping[1]) t = looping[1] > looping[0] ? looping[0] + ((t - looping[0]) % (looping[1] - looping[0])) : looping[1]
  } else if (playing) {
    t += dt
    if (t >= stopAt) {
      if (A.loop && stopAt >= S.total && S.total > 0) t = 0
      else (t = stopAt), (playing = false), arrive()
    }
  } else idle += dt
  draw()
  requestAnimationFrame(tick)
}
// At a Pause that loops, stepping: its Step plays over and over.
let stepping = false
function arrive() {
  const i = S.pauses.findIndex((p) => Math.abs(p - t) < 1e-6)
  if (stepping && i >= 0 && S.loops && S.loops[i]) (looping = stepOf(i)), (t = looping[0])
}
function play(step) {
  stepping = step
  if (looping) return void ((t = looping[1]), (looping = null), play(step))
  // Stepping on while a Step plays finishes it at once.
  if (step && playing) return void ((t = Math.min(stopAt, S.total)), (idle = 0), (playing = false), arrive())
  if (t >= S.total - 1e-6) (t = 0), (idle = 0)
  stopAt = step ? (S.pauses.find((p) => p > t + 1e-6) ?? S.total) : S.total
  playing = true
}
function back() {
  const marks = [0, ...S.pauses]
  const before = marks.filter((m) => m < t - 0.05)
  t = before.length ? before.at(-1) : 0
  idle = 0
  playing = false
  looping = null
}
const tools = document.getElementById('tools')
const button = (label, title, text, onClick) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', title, textContent: text, onclick: onClick })
  b.setAttribute('aria-label', label)
  tools.prepend(b)
  return b
}
if (S.pauses.length) button('Next step', 'Next step (Space or →)', '⏭', () => play(true))
const playButton = button('Play', 'Play / pause', '▶', () => (playing || looping ? ((playing = false), (looping = null)) : play(false)))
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
