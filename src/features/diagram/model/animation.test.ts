import { expect, test } from 'vitest'
import { sample } from './animation-runtime'
import {
  addCues,
  addPause,
  duplicateCue,
  moveItem,
  parseAnimation,
  prune,
  removeItems,
  resize,
  resolve,
  retime,
  stepAt,
  steps,
  storedAnimation,
  updateCue,
  type Animation,
  type Cue,
  type Target,
} from './animation'

const node = (id: string): Target => ({ kind: 'node', id })
const edge = (id: string): Target => ({ kind: 'edge', id })
/** A Cue with the defaults filled in, as parseAnimation gives them. */
const cue = (stored: object) => parseAnimation([{ id: '1', target: node('1'), effect: 'appear', ...stored }])[0] as Cue
const look = (animation: Animation, t: number, key: string, loopT?: number) => sample(resolve(animation), t, loopT)[key] ?? {}
const close = (v: unknown) => Math.round((v as number) * 1000) / 1000

test('Cues run after the one before, with it, or at a time from the start of their Step, each after its delay', () => {
  const animation = parseAnimation([
    { id: '1', target: node('1'), effect: 'appear', duration: 1 },
    { id: '2', target: node('2'), effect: 'appear', duration: 2, delay: 0.5 },
    { id: '3', target: node('3'), effect: 'appear', start: 'with', duration: 1 },
    { id: '4', target: node('4'), effect: 'glow', start: { at: 0.25 } },
  ])
  const { timings, total } = resolve(animation)
  expect(timings.map(({ id, start, end }) => [id, start, end])).toEqual([
    ['1', 0, 1],
    ['2', 1.5, 3.5],
    ['3', 1.5, 2.5],
    ['4', 0.25, 1.75],
  ])
  expect(total).toBe(3.5)
})

test('a Pause waits for everything before it; the Cues after it start from there', () => {
  const animation = parseAnimation([
    { id: '1', target: node('1'), effect: 'appear', duration: 2 },
    { id: '2', target: node('2'), effect: 'appear', start: 'with', duration: 1 },
    { id: '3', pause: true },
    { id: '4', target: node('3'), effect: 'appear', start: 'with', duration: 1 },
    { id: '5', target: node('4'), effect: 'appear', start: { at: 0.5 }, duration: 1 },
  ])
  const schedule = resolve(animation)
  expect(schedule.pauses).toEqual([2])
  expect(schedule.timings.find((t) => t.id === '4')!.start).toBe(2)
  expect(schedule.timings.find((t) => t.id === '5')!.start).toBe(2.5)
  expect(steps(schedule)).toEqual([[0, 2], [2, 3.5]])
  expect([stepAt(schedule, 0), stepAt(schedule, 2), stepAt(schedule, 2.1)]).toEqual([0, 0, 1])
})

test('retiming a Cue moves the ones that follow it', () => {
  let animation = parseAnimation([
    { id: '1', target: node('1'), effect: 'appear', duration: 1 },
    { id: '2', target: node('2'), effect: 'appear', duration: 1 },
  ])
  animation = updateCue(animation, '1', { duration: 3 })
  expect(resolve(animation).timings[1].start).toBe(3)
})

test('dragging a bar sets the delay of a following Cue, or the time of one that starts at a time', () => {
  const animation = parseAnimation([
    { id: '1', target: node('1'), effect: 'appear', duration: 1 },
    { id: '2', target: node('2'), effect: 'appear', duration: 1 },
    { id: '3', pause: true },
    { id: '4', target: node('3'), effect: 'appear', start: { at: 0 }, duration: 1 },
  ])
  const schedule = resolve(animation)
  const moved = retime(retime(animation, schedule, '2', 1.75), schedule, '4', 3.5)
  expect(moved[1]).toMatchObject({ delay: 0.75 })
  expect(moved[3]).toMatchObject({ start: { at: 1.5 } })
  // Not before the moment it follows.
  expect(retime(animation, schedule, '2', 0)[1]).toMatchObject({ delay: 0 })
  expect(resize(animation, schedule, '2', 2.5)[1]).toMatchObject({ duration: 1.5 })
})

test('a Node that appears is hidden until its Cue, then fades in', () => {
  const animation = [cue({ duration: 1, delay: 1 })]
  expect(look(animation, 0, 'n:1').opacity).toBe(0)
  expect(close(look(animation, 1.5, 'n:1').opacity)).toBe(0.5)
  expect(look(animation, 2, 'n:1').opacity).toBe(1)
})

test('a Node that grows in starts at no size', () => {
  const animation = [cue({ variant: 'grow', duration: 1 })]
  expect(look(animation, 0, 'n:1')).toMatchObject({ opacity: 0, pop: 0 })
  expect(look(animation, 1, 'n:1')).toMatchObject({ opacity: 1, pop: 1 })
})

test('a Node that disappears is there until its Cue and gone after it; one that comes back is hidden only in between', () => {
  const animation = parseAnimation([
    { id: '1', target: node('1'), effect: 'disappear', delay: 1, duration: 1 },
    { id: '2', target: node('1'), effect: 'appear', duration: 1 },
  ])
  expect(look(animation, 0, 'n:1').opacity ?? 1).toBe(1)
  expect(look(animation, 2, 'n:1').opacity).toBe(0)
  expect(look(animation, 3, 'n:1').opacity).toBe(1)
})

test('a color change runs from the Node own fill to the new one, and the next one from there', () => {
  const animation = parseAnimation([
    { id: '1', target: node('1'), effect: 'color', color: 'red', duration: 1 },
    { id: '2', target: node('1'), effect: 'color', color: '#00ff00', duration: 1 },
  ])
  expect(look(animation, 0, 'n:1').fill).toEqual({ from: null, to: 'red', p: 0 })
  expect(look(animation, 1.5, 'n:1').fill).toEqual({ from: 'red', to: '#00ff00', p: 0.5 })
  expect(look(animation, 9, 'n:1').fill).toEqual({ from: 'red', to: '#00ff00', p: 1 })
})

test('a size change holds; a pulse swells and settles; a glow comes and goes', () => {
  const animation = parseAnimation([
    { id: '1', target: node('1'), effect: 'size', scale: 1.5, duration: 1, easing: 'linear' },
    { id: '2', target: node('2'), effect: 'pulse', repeat: 2, duration: 2 },
    { id: '3', target: node('3'), effect: 'glow', color: 'red', start: 'with', duration: 2 },
  ])
  expect(look(animation, 0.5, 'n:1').scale).toBe(1.25)
  expect(look(animation, 9, 'n:1').scale).toBe(1.5)
  expect(close(look(animation, 1.5, 'n:2').pulse)).toBe(1)
  expect(close(look(animation, 2, 'n:2').pulse)).toBe(0)
  expect(look(animation, 9, 'n:2').pulse).toBe(0)
  expect(look(animation, 2, 'n:3')['glow:red']).toBe(1)
  expect(look(animation, 9, 'n:3')['glow:red']).toBe(0)
})

test('an Edge draws itself on, from nothing', () => {
  const animation = parseAnimation([{ id: '1', target: edge('4'), effect: 'appear', duration: 1, easing: 'linear' }])
  expect(look(animation, 0, 'e:4')).toMatchObject({ draw: 0 })
  expect(look(animation, 0.25, 'e:4')).toMatchObject({ draw: 0.25, opacity: 1 })
})

test('flow runs on until the end and on while playback waits; a token passes along its Edge the times it is told to', () => {
  const animation = parseAnimation([
    { id: '1', target: edge('1'), effect: 'flow', duration: 1 },
    { id: '2', target: edge('2'), effect: 'token', repeat: 2, duration: 2, easing: 'linear', color: 'red' },
  ])
  expect(look(animation, 0.25, 'e:1').flow).toBe(0.25)
  expect(look(animation, 30.5, 'e:1').flow).toBe(0.5)
  // Waiting: the timeline stands at 3, the clock for what repeats goes on.
  expect(look(animation, 3, 'e:1', 3.75).flow).toBe(0.75)
  expect(look(animation, 1.5, 'e:2')['token:2:red']).toBe(0.5)
  expect(look(animation, 2.5, 'e:2')['token:2:red']).toBe(0.5)
  expect(look(animation, 9, 'e:2')['token:2:red']).toBeNull()
})

test('a Cue whose Node is gone is left out of the Schedule, and pruning drops it', () => {
  const animation = parseAnimation([
    { id: '1', target: node('1'), effect: 'appear' },
    { id: '2', target: edge('1'), effect: 'flow' },
    { id: '3', pause: true },
  ])
  const exists = (t: Target) => t.kind === 'edge'
  expect(resolve(animation, exists).timings.map((t) => t.id)).toEqual(['2'])
  expect(prune(animation, exists).map((i) => i.id)).toEqual(['2', '3'])
  expect(prune(animation, () => true)).toBe(animation)
})

test('with less motion, a pulse is a glow, growing is fading and flow stays still', () => {
  const animation = parseAnimation([
    { id: '1', target: node('1'), effect: 'appear', variant: 'grow' },
    { id: '2', target: node('1'), effect: 'pulse' },
    { id: '3', target: edge('1'), effect: 'flow' },
  ])
  const props = resolve(animation, undefined, { reduced: true }).segments.map((s) => s.prop)
  expect(props).not.toContain('flow')
  expect(props).not.toContain('pulse')
  expect(props).toContain('glow:orange')
  expect(resolve(animation, undefined, { reduced: true }).initial['n:1']).toEqual({ opacity: 0 })
})

test('stored: only what differs from the defaults; read back the same; nothing for an Animation without Cues', () => {
  const animation = parseAnimation([
    { id: '1', target: node('1'), effect: 'appear' },
    { id: '2', target: edge('3'), effect: 'token', start: 'with', delay: 0.5, repeat: 'end', color: '#123456' },
    { id: '3', pause: true },
  ])
  const stored = storedAnimation(animation)
  expect(stored).toEqual([
    { id: '1', target: { kind: 'node', id: '1' }, effect: 'appear' },
    { id: '2', target: { kind: 'edge', id: '3' }, effect: 'token', start: 'with', delay: 0.5, color: '#123456', repeat: 'end' },
    { id: '3', pause: true },
  ])
  expect(parseAnimation(JSON.parse(JSON.stringify(stored)))).toEqual(animation)
  expect(storedAnimation([{ id: '1', pause: true }])).toBeUndefined()
  expect(storedAnimation([])).toBeUndefined()
})

test('what cannot be read is left out: unknown Effects, an Effect the target cannot take, broken values', () => {
  const animation = parseAnimation([
    { id: '1', target: node('1'), effect: 'explode' },
    { id: '2', target: node('1'), effect: 'flow' },
    { id: '3', target: { kind: 'node' }, effect: 'appear' },
    'nonsense',
    { id: '4', target: node('1'), effect: 'size', scale: 'big', duration: -1, easing: 'wobbly', delay: NaN },
    { id: '4', target: node('2'), effect: 'appear' },
  ])
  expect(animation).toEqual([{ id: '4', target: node('1'), effect: 'size', start: 'after', delay: 0, duration: 0.4, easing: 'in-out', scale: 1.25 }])
  expect(parseAnimation({ cues: [] })).toEqual([])
})

test('adding an Effect to several targets: the first after the Cue before, the rest with it; only targets that can take it', () => {
  const start = parseAnimation([{ id: '1', target: node('9'), effect: 'appear' }, { id: '2', pause: true }])
  const { animation, ids } = addCues(start, [node('1'), edge('1'), node('2')], 'pulse', '1')
  expect(ids).toEqual(['3', '4'])
  expect(animation.map((i) => i.id)).toEqual(['1', '3', '4', '2'])
  expect(animation.slice(1, 3).map((c) => (c as Cue).start)).toEqual(['after', 'with'])
})

test('Pauses, moving, duplicating and removing', () => {
  let animation = parseAnimation([
    { id: '1', target: node('1'), effect: 'appear' },
    { id: '2', target: node('2'), effect: 'appear', start: 'with', delay: 1 },
  ])
  animation = addPause(animation, '1').animation
  expect(animation.map((i) => i.id)).toEqual(['1', '3', '2'])
  animation = moveItem(animation, '2', -1)
  expect(animation.map((i) => i.id)).toEqual(['1', '2', '3'])
  expect(moveItem(animation, '1', -1)).toBe(animation)
  const dup = duplicateCue(animation, '2')
  expect(dup.animation[2]).toMatchObject({ id: '4', target: node('2'), start: 'after', delay: 0 })
  expect(removeItems(dup.animation, ['1', '3']).map((i) => i.id)).toEqual(['2', '4'])
})
