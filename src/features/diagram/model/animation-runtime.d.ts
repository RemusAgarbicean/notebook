// The types of animation-runtime.js, which stays plain JavaScript so the embed page can carry its text.

export type EasingName = 'linear' | 'in' | 'out' | 'in-out' | 'overshoot' | 'anticipate' | 'bounce' | 'elastic'
/** A named curve, or a Bézier of its own as CSS writes cubic-bezier(x1, y1, x2, y2). */
export type Easing = EasingName | [number, number, number, number]

type Base = { key: string; prop: string; start: number }
/** A run of one property of one target: from `start` to `end` seconds; `end` null for one that never ends. */
export type Segment =
  | (Base & { kind: 'tween'; end: number; from: number; to: number; ease: Easing })
  | (Base & { kind: 'mix'; end: number; from: string | number | null; to: string | number; ease: Easing })
  | (Base & { kind: 'wave' | 'wiggle' | 'hop' | 'blink'; end: number | null; period: number })
  | (Base & { kind: 'bump'; end: number })
  | (Base & { kind: 'loop'; end: number | null; period: number; ease?: Easing })

/** What a mixed property is at one moment: `p` of the way from `from` (null: the target's own) to `to`. */
export type Mix = { from: string | number | null; to: string | number; p: number }
export type Value = number | Mix | null

/** What a Schedule must have for sample(). */
export type Sampled = { initial: Record<string, Record<string, Value>>; segments: Segment[] }

export const EASINGS: Record<EasingName, (p: number) => number>
export function bezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number
export function easing(name: Easing): (p: number) => number
export function sample(schedule: Sampled, t: number, loopT?: number): Record<string, Record<string, Value>>
