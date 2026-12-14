<script setup lang="ts">
import { Play } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { easing as easingOf } from '@/features/diagram/model/animation-runtime'
import { EASING_BEZIERS, EASING_LABELS, EASING_NAMES, type Easing } from '@/features/diagram/model/animation'
import { prefersReducedMotion } from '@/features/diagram/composables/animation-player'
import { gestures } from '@/features/diagram/composables/interaction'

// How a Cue's progress runs over its time, drawn as a curve: time along, progress up. Pick a named curve, or drag
// either handle (or move it with the arrow keys) for a Bézier of your own, as CSS's cubic-bezier() makes.
// A dot below runs the curve once each time it changes, to feel it.
const model = defineModel<Easing>({ required: true })

// The plot: x from 0 to 1, y from -0.5 to 1.5, so overshoot and wind-up show.
const [W, H, PAD] = [200, 200, 10]
const [Y0, Y1] = [-0.5, 1.5]
const sx = (x: number) => PAD + x * (W - 2 * PAD)
const sy = (y: number) => PAD + ((Y1 - y) / (Y1 - Y0)) * (H - 2 * PAD)

const custom = computed(() => Array.isArray(model.value))
/** The handles: the Bézier itself, or the one a named curve is closest to. */
const handles = computed<[number, number, number, number]>(() => (Array.isArray(model.value) ? model.value : EASING_BEZIERS[model.value]))
const path = (e: Easing, size = 1, n = 64) => {
  const f = easingOf(e)
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = i / n
    return `${i ? 'L' : 'M'}${(size === 1 ? sx(x) : x * size).toFixed(1)} ${(size === 1 ? sy(f(x)) : size * 0.8 - f(x) * size * 0.6).toFixed(1)}`
  }).join(' ')
}

const round = (v: number) => Math.round(v * 100) / 100
function set(which: 0 | 1, x: number, y: number) {
  const next = [...handles.value] as [number, number, number, number]
  next[which * 2] = round(Math.min(1, Math.max(0, x)))
  next[which * 2 + 1] = round(Math.min(Y1, Math.max(Y0, y)))
  model.value = next
}

// Dragging a handle, one undo step however far it goes; the SVG scales with the dock, so a pointer goes back to curve units through its box.
const svg = ref<SVGSVGElement | null>(null)
function drag(e: PointerEvent, which: 0 | 1) {
  const box = svg.value!.getBoundingClientRect()
  const to = (m: PointerEvent) => {
    const [px, py] = [((m.clientX - box.left) / box.width) * W, ((m.clientY - box.top) / box.height) * H]
    set(which, (px - PAD) / (W - 2 * PAD), Y1 - ((py - PAD) / (H - 2 * PAD)) * (Y1 - Y0))
  }
  ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
  gestures.value++
  const up = () => (gestures.value--, removeEventListener('pointermove', to), removeEventListener('pointerup', up))
  addEventListener('pointermove', to)
  addEventListener('pointerup', up)
  e.preventDefault()
}
function nudge(e: KeyboardEvent, which: 0 | 1) {
  const by = e.shiftKey ? 0.1 : 0.01
  const move = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] }[e.key]
  if (!move) return
  e.preventDefault()
  e.stopPropagation()
  const [x, y] = [handles.value[which * 2], handles.value[which * 2 + 1]]
  set(which, x + move[0], y + move[1])
}
function typed(i: number, e: Event) {
  const v = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(v)) return
  const next = [...handles.value] as [number, number, number, number]
  next[i] = i % 2 ? Math.min(Y1, Math.max(Y0, v)) : Math.min(1, Math.max(0, v))
  model.value = next
}

// The preview: a dot across a track, once, each time the curve changes, and on Play.
const dot = ref<number | null>(null)
let raf = 0
function preview() {
  cancelAnimationFrame(raf)
  const f = easingOf(model.value)
  let t0 = 0
  const tick = (now: number) => {
    t0 ||= now
    const p = Math.min(1, (now - t0) / 1000)
    dot.value = f(p)
    raf = p < 1 ? requestAnimationFrame(tick) : 0
    if (!raf) setTimeout(() => !raf && (dot.value = null), 400)
  }
  raf = requestAnimationFrame(tick)
}
watch(model, () => !prefersReducedMotion() && preview(), { deep: true })
onBeforeUnmount(() => cancelAnimationFrame(raf))

const field = 'h-6 w-full min-w-0 rounded-md border bg-background px-1 text-xs tabular-nums'
</script>

<template>
  <div data-testid="curve-editor" class="flex flex-col gap-1.5">
    <div role="radiogroup" aria-label="Curve" class="grid grid-cols-4 gap-1">
      <button
        v-for="name in EASING_NAMES"
        :key="name"
        type="button"
        role="radio"
        :data-curve="name"
        :aria-checked="model === name"
        :title="EASING_LABELS[name]"
        class="flex flex-col items-center rounded-md border p-0.5 text-[10px] hover:bg-accent aria-checked:border-primary aria-checked:bg-primary/10"
        @click="model = name"
      >
        <svg viewBox="0 0 24 24" class="size-6" aria-hidden="true"><path :d="path(name, 24, 24)" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>
        <span class="w-full truncate text-center">{{ EASING_LABELS[name] }}</span>
      </button>
    </div>
    <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" class="w-full touch-none rounded-md border bg-background select-none" role="group" aria-label="Curve: time along, progress up">
      <!-- Where it starts and ends, and the box it would stay in without overshoot. -->
      <rect :x="sx(0)" :y="sy(1)" :width="sx(1) - sx(0)" :height="sy(0) - sy(1)" class="fill-muted/40 stroke-border" stroke-dasharray="3 3" />
      <line :x1="sx(0)" :y1="sy(0)" :x2="sx(handles[0])" :y2="sy(handles[1])" class="stroke-muted-foreground" stroke-width="1" />
      <line :x1="sx(1)" :y1="sy(1)" :x2="sx(handles[2])" :y2="sy(handles[3])" class="stroke-muted-foreground" stroke-width="1" />
      <path data-testid="curve-path" :d="path(model)" fill="none" class="stroke-primary" stroke-width="2.5" stroke-linecap="round" />
      <circle
        v-for="which in [0, 1] as const"
        :key="which"
        data-testid="curve-handle"
        :cx="sx(handles[which * 2])"
        :cy="sy(handles[which * 2 + 1])"
        r="7"
        tabindex="0"
        role="slider"
        :aria-label="`${which ? 'Second' : 'First'} handle`"
        :aria-valuetext="`time ${handles[which * 2]}, progress ${handles[which * 2 + 1]}`"
        class="cursor-grab fill-background stroke-primary outline-none focus-visible:stroke-[4px]"
        :class="{ 'opacity-50': !custom }"
        stroke-width="2"
        @pointerdown="drag($event, which)"
        @keydown="nudge($event, which)"
      />
    </svg>
    <div class="grid grid-cols-4 gap-1" :title="custom ? 'Your own curve, as cubic-bezier(x1, y1, x2, y2)' : 'Type or drag to make a curve of your own'">
      <input
        v-for="(v, i) in handles"
        :key="i"
        type="number"
        step="0.05"
        :aria-label="['First handle time', 'First handle progress', 'Second handle time', 'Second handle progress'][i]"
        :value="v"
        :class="field"
        @change="typed(i, $event)"
      />
    </div>
    <div class="flex items-center gap-2">
      <button type="button" class="flex size-6 shrink-0 items-center justify-center rounded-md border hover:bg-accent" aria-label="Preview the curve" title="Preview" @click="preview">
        <Play class="size-3" />
      </button>
      <div class="relative h-2 flex-1 rounded-full bg-muted">
        <span v-if="dot !== null" class="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary" :style="{ left: `${dot * 100}%` }" />
      </div>
    </div>
  </div>
</template>
