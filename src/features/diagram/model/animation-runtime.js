// How a Diagram looks at one moment of its Animation, from its Schedule (see animation.ts, which makes the Schedule).
// Plain JavaScript that uses nothing from outside this file, because the embed page carries this very text
// (imported with ?raw) as well as the app importing it.

/** A cubic Bézier easing, as CSS's cubic-bezier(x1, y1, x2, y2): the progress at time `x`, 0 to 1. */
export function bezier(x1, y1, x2, y2) {
  const at = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  const slope = (a, b, t) => 3 * a * (1 - t) ** 2 + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t * t
  return (x) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    // Newton's method for the curve's t at this x, then bisection should it wander.
    let t = x
    for (let i = 0; i < 8; i++) {
      const d = slope(x1, x2, t)
      if (Math.abs(d) < 1e-6) break
      t -= (at(x1, x2, t) - x) / d
    }
    if (!(t >= 0 && t <= 1) || Math.abs(at(x1, x2, t) - x) > 1e-4) {
      let [lo, hi] = [0, 1]
      for (let i = 0; i < 40; i++) {
        t = (lo + hi) / 2
        if (at(x1, x2, t) < x) lo = t
        else hi = t
      }
    }
    return at(y1, y2, t)
  }
}

/** The curves by name: how a Cue's progress runs over its time. A Cue may also have its own Bézier as [x1, y1, x2, y2]. */
export const EASINGS = {
  linear: (p) => p,
  in: (p) => p * p * p,
  out: (p) => 1 - (1 - p) ** 3,
  'in-out': (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2),
  overshoot: bezier(0.34, 1.56, 0.64, 1),
  anticipate: bezier(0.36, 0, 0.66, -0.56),
  bounce: (p) => {
    // Falls and bounces three times, smaller each time, to rest at 1.
    const [n, d] = [7.5625, 2.75]
    if (p < 1 / d) return n * p * p
    if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75
    if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375
    return n * (p -= 2.625 / d) * p + 0.984375
  },
  elastic: (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 2 ** (-10 * p) * Math.sin((p * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
}

const curves = new Map()
/** The function of an easing: a name, or a Bézier's four numbers. */
export function easing(name) {
  if (Array.isArray(name)) {
    const key = name.join(',')
    if (!curves.has(key)) curves.set(key, bezier(...name))
    return curves.get(key)
  }
  return EASINGS[name] || EASINGS['in-out']
}
const ease = (name, p) => easing(name)(Math.min(1, Math.max(0, p)))

// The value one segment gives its property at time t (it has started); `loopT` drives what repeats.
function valueOf(seg, t, loopT) {
  const length = seg.end === null ? Infinity : seg.end - seg.start
  const p = length > 0 ? (t - seg.start) / length : 1
  // Rounds of what repeats: how far into them, and how much of the swing is left (it dies away towards the end).
  const rounds = () => ((seg.end === null ? loopT : t) - seg.start) / seg.period
  const fading = () => (seg.end === null ? 1 : 1 - p)
  const over = seg.end !== null && t >= seg.end
  switch (seg.kind) {
    case 'tween':
      return seg.from + (seg.to - seg.from) * ease(seg.ease, p)
    case 'mix':
      // A color or a width that runs from the target's own one (null) or a value to another; the page mixes them.
      return { from: seg.from, to: seg.to, p: ease(seg.ease, p) }
    case 'wave':
      // A pulse: swells there and back, one each `period` seconds.
      return over ? 0 : Math.sin(Math.PI * rounds()) ** 2
    case 'wiggle':
      // A shake: side to side, -1 to 1, dying away.
      return over ? 0 : Math.sin(2 * Math.PI * rounds()) * fading()
    case 'hop':
      // A bounce: up and down again, 0 to 1, each hop lower.
      return over ? 0 : Math.abs(Math.sin(Math.PI * rounds())) * fading()
    case 'blink':
      // Seen, gone, seen again: 1 to 0 and back each round.
      return over ? 1 : Math.cos(Math.PI * rounds()) ** 2
    case 'bump': {
      // A glow, a caption, a callout, a spotlight: in quickly, held, out quickly.
      if (p >= 1) return 0
      // In seconds, so a held one is whole for exactly as long as it should be.
      const fade = Math.max(0.001, Math.min(0.25 * length, 0.3))
      // Rounded, so float error never leaves a held one a hair short of whole.
      return Math.round(Math.min(1, (t - seg.start) / fade, (seg.end - t) / fade) * 1e9) / 1e9
    }
    case 'loop': {
      // Flow and tokens: round after round of `period` seconds. A token's round eases; flow runs evenly.
      if (over) return null
      const phase = ((rounds() % 1) + 1) % 1
      return seg.ease ? ease(seg.ease, phase) : phase
    }
  }
  return null
}

/**
 * The look of every animated Node and Edge at time `t` (seconds), as { key: { property: value } }.
 * `loopT` is the clock for what repeats; it runs on while playback waits at a Pause, so flows keep flowing.
 * Each property takes its value from the segment that started last, or its initial value before any did.
 */
export function sample(schedule, t, loopT = t) {
  const look = {}
  for (const key in schedule.initial) look[key] = { ...schedule.initial[key] }
  // Segments are in order of start; a later one of the same property wins.
  for (const seg of schedule.segments) {
    if (seg.start > t) continue
    const target = (look[seg.key] ||= {})
    target[seg.prop] = valueOf(seg, t, loopT)
  }
  return look
}
