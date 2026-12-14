// The types of animation-runtime.js, which stays plain JavaScript so the embed page can carry its text.

export type Easing = 'linear' | 'in' | 'out' | 'in-out'

/** A run of one property of one target: from `start` to `end` seconds; `end` null for one that never ends. */
export type Segment =
  | { key: string; prop: string; kind: 'tween'; start: number; end: number; from: number; to: number; ease: Easing }
  | { key: string; prop: string; kind: 'mix'; start: number; end: number; from: string | number | null; to: string | number; ease: Easing }
  | { key: string; prop: string; kind: 'wave'; start: number; end: number | null; period: number }
  | { key: string; prop: string; kind: 'bump'; start: number; end: number }
  | { key: string; prop: string; kind: 'loop'; start: number; end: number | null; period: number; ease?: Easing }

/** What a mixed property is at one moment: `p` of the way from `from` (null: the target's own) to `to`. */
export type Mix = { from: string | number | null; to: string | number; p: number }
export type Value = number | Mix | null

/** What a Schedule must have for sample(). */
export type Sampled = { initial: Record<string, Record<string, Value>>; segments: Segment[] }

export const EASINGS: Record<Easing, (p: number) => number>
export function sample(schedule: Sampled, t: number, loopT?: number): Record<string, Record<string, Value>>
