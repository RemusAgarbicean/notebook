import { computed, inject, onBeforeUnmount, provide, ref, shallowRef, watch, type InjectionKey, type Ref, type ShallowRef } from 'vue'
import { sample } from '@/features/diagram/model/animation-runtime'
import { stepAt, steps as stepsOf, type Schedule } from '@/features/diagram/model/animation'
import { spotlit, type Look, type Styles } from '@/features/diagram/model/animation-look'

// Plays a Schedule: a clock that moves through it, and the look of every animated Node and Edge at its time.
// The Diagram's components read that look through `useAnimationLook`; while nothing plays it is null and they look as stored.

export type Frame = Record<string, Look>
export type PlayMode = 'continuous' | 'stepping'

type Shown = { frame: ShallowRef<Frame | null>; styles: Readonly<Ref<Styles>> }
const FRAME: InjectionKey<Shown> = Symbol('animation frame')

/** Hands the frame, and the Cues' styles, to the Nodes and Edges drawn inside the calling component. */
export const provideAnimationLook = (frame: ShallowRef<Frame | null>, styles: Readonly<Ref<Styles>>) => provide(FRAME, { frame, styles })

/**
 * How one target ('n:<id>' or 'e:<id>') is animated now: its look (undefined while nothing plays or nothing animates it),
 * the Cues' styles, and how visible the Spotlights on now leave it.
 */
export function useAnimationLook(key: () => string) {
  const { frame, styles } = inject(FRAME, { frame: shallowRef(null), styles: ref({}) })
  return {
    look: computed(() => frame.value?.[key()]),
    styles,
    lit: computed(() => spotlit(frame.value, styles.value, key())),
  }
}

/** The view's look now, for its Captions. */
export function useViewLook() {
  const { frame, styles } = inject(FRAME, { frame: shallowRef(null), styles: ref({}) })
  return { look: computed(() => frame.value?.['v:view']), styles }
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
  /** Waiting at a Pause that loops: the Step before it plays over and over until `next`. */
  const looping = ref(false)
  // The Step that loops, as [start, end].
  let span: [number, number] = [0, 0]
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
    if (playing.value || looping.value) {
      let t = time.value + dt
      if (looping.value) {
        // Round the Step again, from its start, each time it reaches its Pause.
        const [start, end] = span
        if (t >= end) t = end > start ? start + ((t - start) % (end - start)) : end
      } else if (t >= stopAt) {
        if (mode.value === 'continuous' && loop.value && stopAt >= total.value && total.value > 0) t = 0
        else {
          t = stopAt
          playing.value = false
          if (loopsAt(t)) t = startLoop(t)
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

  const pauseIndex = (t: number) => schedule.value.pauses.findIndex((p) => Math.abs(p - t) < 1e-6)
  /** Whether playback, stepping, waits at `t` on a Pause that loops its Step. */
  function loopsAt(t: number) {
    const at = pauseIndex(t)
    return mode.value === 'stepping' && at >= 0 && !!schedule.value.loops?.[at]
  }
  /** Starts the rounds of the Step that ends at the Pause at `t`; gives the time they start from. */
  function startLoop(t: number) {
    span = steps.value[pauseIndex(t)] ?? [t, t]
    looping.value = true
    return span[0]
  }
  const nextPause = (from: number) => (mode.value === 'stepping' ? (schedule.value.pauses.find((p) => p > from + 1e-6) ?? total.value) : total.value)

  function play() {
    if (looping.value) return next()
    if (time.value >= total.value - 1e-6) seek(0)
    active.value = true
    stopAt = nextPause(time.value)
    playing.value = true
    run()
  }
  function pause() {
    playing.value = false
    looping.value = false
  }
  /** Shows the Diagram as it is at `t`, paused. */
  function seek(t: number) {
    time.value = Math.max(0, Math.min(t, total.value))
    idle.value = 0
    playing.value = false
    looping.value = false
    active.value = true
    draw()
    run()
  }
  /**
   * Plays on to the next Pause (or the end), whatever the mode; at the end, stays there.
   * While a Step still plays, it finishes it at once instead, as a click does in a slide show.
   */
  function next() {
    if (playing.value) {
      seek(Math.min(stopAt, total.value))
      // Finished at once, a Step that loops starts its rounds.
      if (loopsAt(time.value)) (time.value = startLoop(time.value)), run()
      return
    }
    if (looping.value) {
      // On from the looping Step's Pause.
      looping.value = false
      time.value = span[1]
    }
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
    looping.value = false
    active.value = false
    time.value = 0
    idle.value = 0
  }
  return { time, playing, looping, active, mode, loop, total, steps, step, frame, play, pause, seek, next, previous, stop, toStart: () => seek(0), toEnd: () => seek(total.value) }
}

export type Player = ReturnType<typeof usePlayer>
