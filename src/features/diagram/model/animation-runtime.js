// How a Diagram looks at one moment of its Animation, from its Schedule (see animation.ts, which makes the Schedule).
// Plain JavaScript that uses nothing from outside this file, because the embed page carries this very text
// (imported with ?raw) as well as the app importing it.

/** Easings by name: the progress through a Cue, 0 to 1, in and out. */
export const EASINGS = {
  linear: (p) => p,
  in: (p) => p * p * p,
  out: (p) => 1 - (1 - p) ** 3,
  'in-out': (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2),
}

const ease = (name, p) => (EASINGS[name] || EASINGS['in-out'])(Math.min(1, Math.max(0, p)))

// The value one segment gives its property at time t (it has started); `loopT` drives what repeats.
function valueOf(seg, t, loopT) {
  const length = seg.end === null ? Infinity : seg.end - seg.start
  const p = length > 0 ? (t - seg.start) / length : 1
  switch (seg.kind) {
    case 'tween': {
      const q = ease(seg.ease, p)
      return seg.from + (seg.to - seg.from) * q
    }
    case 'mix':
      // A color or a width that runs from the target's own one (null) or a value to another; the page mixes them.
      return { from: seg.from, to: seg.to, p: ease(seg.ease, p) }
    case 'wave': {
      // A pulse: swells there and back, one each `period` seconds, then nothing; on and on with no end.
      if (seg.end !== null && t >= seg.end) return 0
      return Math.sin((Math.PI * ((seg.end === null ? loopT : t) - seg.start)) / seg.period) ** 2
    }
    case 'bump': {
      // A glow: up quickly, held, down quickly.
      if (p >= 1) return 0
      const edge = Math.min(0.25, 0.3 / Math.max(length, 0.01))
      return Math.min(1, p / edge, (1 - p) / edge)
    }
    case 'loop': {
      // Flow and tokens: round after round of `period` seconds. A token's round eases; flow runs evenly.
      if (seg.end !== null && t >= seg.end) return null
      const phase = (((loopT - seg.start) / seg.period) % 1 + 1) % 1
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
