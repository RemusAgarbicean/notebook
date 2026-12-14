import { computed, inject, onBeforeUnmount, provide, ref, shallowRef, watch, type InjectionKey, type Ref, type ShallowRef } from 'vue'
import { sample } from '@/features/diagram/model/animation-runtime'
import { stepAt, steps as stepsOf, type Schedule } from '@/features/diagram/model/animation'
import type { Look } from '@/features/diagram/model/animation-look'

// Plays a Schedule: a clock that moves through it, and the look of every animated Node and Edge at its time.
// The Diagram's components read that look through `useAnimationLook`; while nothing plays it is null and they look as stored.

export type Frame = Record<string, Look>
export type PlayMode = 'continuous' | 'stepping'

const FRAME: InjectionKey<ShallowRef<Frame | null>> = Symbol('animation frame')

/** Hands the frame to the Nodes and Edges drawn inside the calling component. */
export const provideAnimationLook = (frame: ShallowRef<Frame | null>) => provide(FRAME, frame)

/** The look of one target ('n:<id>' or 'e:<id>') now; undefined while nothing plays or nothing animates it. */
export function useAnimationLook(key: () => string) {
  const frame = inject(FRAME, shallowRef(null))
  return computed(() => frame.value?.[key()])
}

/** Whether the viewer asked for less motion. */
export const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A player for `schedule`. `active` is false until it is played or moved, and again after `stop`: the Diagram
 * then shows as stored. Stepping, playback stops at each Pause; `next` goes on to the next one.
 * While it waits (at a Pause or the end) what repeats until the end goes on moving.
 */
export function usePlayer(schedule: Readonly<Ref<Schedule>>) {
  const time = ref(0)
  const playing = ref(false)
  const active = ref(false)
  const mode = ref<PlayMode>('continuous')
  const loop = ref(false)
  // Seconds spent waiting since the time last jumped: the clock for what repeats runs that much ahead.
  const idle = ref(0)
  const frame = shallowRef<Frame | null>(null)

  const total = computed(() => schedule.value.total)
  const steps = computed(() => stepsOf(schedule.value))
  /** The Step the time is in, from 0. */
  const step = computed(() => stepAt(schedule.value, time.value))

  function draw() {
    frame.value = active.value ? (sample(schedule.value, time.value, time.value + idle.value) as Frame) : null
  }
  watch([schedule, active], draw)

  let raf = 0
  let last = 0
  // Where playback stops next: the next Pause when stepping, else the end.
  let stopAt = Infinity
  function tick(now: number) {
    raf = 0
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
    last = now
    if (playing.value) {
      let t = time.value + dt
      if (t >= stopAt) {
        if (mode.value === 'continuous' && loop.value && stopAt >= total.value && total.value > 0) t = 0
        else {
          t = stopAt
          playing.value = false
        }
      }
      time.value = t
    } else idle.value += dt
    draw()
    if (active.value) raf = requestAnimationFrame(tick)
  }
  function run() {
    if (!raf) {
      last = 0
      raf = requestAnimationFrame(tick)
    }
  }
  onBeforeUnmount(() => cancelAnimationFrame(raf))

  const nextPause = (from: number) => (mode.value === 'stepping' ? (schedule.value.pauses.find((p) => p > from + 1e-6) ?? total.value) : total.value)

  function play() {
    if (time.value >= total.value - 1e-6) seek(0)
    active.value = true
    stopAt = nextPause(time.value)
    playing.value = true
    run()
  }
  function pause() {
    playing.value = false
  }
  /** Shows the Diagram as it is at `t`, paused. */
  function seek(t: number) {
    time.value = Math.max(0, Math.min(t, total.value))
    idle.value = 0
    playing.value = false
    active.value = true
    draw()
    run()
  }
  /**
   * Plays on to the next Pause (or the end), whatever the mode; at the end, stays there.
   * While a Step still plays, it finishes it at once instead, as a click does in a slide show.
   */
  function next() {
    if (playing.value) return seek(Math.min(stopAt, total.value))
    if (time.value >= total.value - 1e-6) return
    active.value = true
    stopAt = schedule.value.pauses.find((p) => p > time.value + 1e-6) ?? total.value
    playing.value = true
    run()
  }
  /** Back to the start of this Step; when already there, to the start of the one before. */
  function previous() {
    const [start] = steps.value[step.value] ?? [0]
    seek(time.value - start > 0.05 ? start : (steps.value[step.value - 1]?.[0] ?? 0))
  }
  /** The Diagram as stored again. */
  function stop() {
    playing.value = false
    active.value = false
    time.value = 0
    idle.value = 0
  }
  return { time, playing, active, mode, loop, total, steps, step, frame, play, pause, seek, next, previous, stop, toStart: () => seek(0), toEnd: () => seek(total.value) }
}

export type Player = ReturnType<typeof usePlayer>
