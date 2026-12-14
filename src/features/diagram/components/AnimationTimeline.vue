<script setup lang="ts">
import { ChevronDown, ChevronUp, Copy, Pause, Play, Repeat, SkipBack, SkipForward, StepForward, Trash2, ZoomIn, ZoomOut } from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'
import { gestures } from '@/features/diagram/composables/interaction'
import type { Player } from '@/features/diagram/composables/animation-player'
import {
  addCues,
  addPause,
  cueDefaults,
  duplicateCue,
  EASING_LABELS,
  EASING_NAMES,
  EFFECTS,
  isPause,
  moveItem,
  removeItems,
  resize,
  retime,
  updateCue,
  VARIANTS,
  type Animation,
  type Cue,
  type EffectName,
  type Schedule,
  type Target,
} from '@/features/diagram/model/animation'
import { EDGE_COLORS, EDGE_WIDTHS } from '@/features/diagram/model/canvas'
import { lineCss } from '@/features/diagram/model/animation-look'
import FillPicker from './FillPicker.vue'

// The timeline under a Diagram: its Cues as bars on a time ruler, its Pauses as marks, the playhead, and the controls
// to play it. Selecting a Cue selects its Node or Edge on the canvas and shows the Cue's settings beside the bars.

export type TargetType = 'node' | 'frame' | 'text' | 'divider' | 'edge'
const props = defineProps<{
  animation: Animation
  schedule: Schedule
  player: Player
  /** The Nodes and Edges selected on the canvas, which Add Effect animates. */
  selection: Target[]
  /** What to call a target in the list. */
  name: (t: Target) => string
  type: (t: Target) => TargetType
}>()
const emit = defineEmits<{ update: [animation: Animation]; select: [target: Target] }>()

const picked = ref<string | null>(null)
const pickedCue = computed(() => props.animation.find((i): i is Cue => i.id === picked.value && !isPause(i)))
const pickedPause = computed(() => props.animation.some((i) => i.id === picked.value && isPause(i)))
watch(
  () => props.animation,
  (a) => {
    if (picked.value && !a.some((i) => i.id === picked.value)) picked.value = null
  },
)

function pick(id: string) {
  picked.value = id
  const cue = props.animation.find((i) => i.id === id)
  if (cue && !isPause(cue)) emit('select', cue.target)
}

// --- Adding

/** The Effects a target can take; a Divider only comes, goes and changes color. */
const DIVIDER_EFFECTS: EffectName[] = ['appear', 'disappear', 'color']
const takes = (t: Target, e: EffectName) => (EFFECTS[e].kinds as readonly string[]).includes(t.kind) && (props.type(t) !== 'divider' || DIVIDER_EFFECTS.includes(e))
const effectsFor = (t: Target) => (Object.keys(EFFECTS) as EffectName[]).filter((e) => takes(t, e))
/** The Effects every selected target can take. */
const offered = computed(() => (Object.keys(EFFECTS) as EffectName[]).filter((e) => props.selection.length && props.selection.every((t) => takes(t, e))))
function addEffect(effect: EffectName) {
  const { animation, ids } = addCues(props.animation, props.selection, effect, picked.value ?? undefined)
  emit('update', animation)
  if (ids.length) picked.value = ids.at(-1)!
}
function addStop() {
  const { animation, id } = addPause(props.animation, picked.value ?? undefined)
  emit('update', animation)
  picked.value = id
}
const change = (patch: Partial<Omit<Cue, 'id'>>) => pickedCue.value && emit('update', updateCue(props.animation, pickedCue.value.id, patch))
// A new Effect starts from its own defaults; when and on what it runs stay.
function changeEffect(effect: EffectName) {
  const cue = pickedCue.value
  if (!cue || cue.effect === effect) return
  const { id, target, start, delay } = cue
  const next: Cue = { id, target, effect, start, ...cueDefaults(effect, target.kind), delay }
  emit('update', props.animation.map((i) => (i.id === id ? next : i)))
}
function remove(id: string) {
  emit('update', removeItems(props.animation, [id]))
}
function move(id: string, by: -1 | 1) {
  emit('update', moveItem(props.animation, id, by))
  nextTick(() => rowEl(id)?.focus())
}
function duplicate(id: string) {
  const { animation, id: copy } = duplicateCue(props.animation, id)
  emit('update', animation)
  picked.value = copy
}

// --- The ruler: seconds to pixels

const perSecond = ref(80)
const zoom = (f: number) => (perSecond.value = Math.min(400, Math.max(20, perSecond.value * f)))
const width = computed(() => Math.max(props.schedule.total + 2, 6) * perSecond.value)
const ticks = computed(() => {
  const every = perSecond.value >= 60 ? 1 : perSecond.value >= 30 ? 2 : 5
  return Array.from({ length: Math.floor(width.value / perSecond.value / every) + 1 }, (_, i) => i * every)
})
const px = (s: number) => `${s * perSecond.value}px`
const timing = (id: string) => props.schedule.timings.find((t) => t.id === id)
const pauseAt = (id: string) => props.schedule.pauses[props.animation.filter(isPause).findIndex((p) => p.id === id)]
const forever = (cue: Cue) => cue.repeat === 'end'

// --- Dragging: the playhead on the ruler, a bar to move its Cue, the end of a bar to change how long it runs

const track = ref<HTMLElement | null>(null)
const secondsAt = (e: PointerEvent) => Math.max(0, (e.clientX - track.value!.getBoundingClientRect().left) / perSecond.value)
const snap = (s: number) => Math.round(s * 20) / 20

function scrub(e: PointerEvent) {
  ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
  props.player.seek(secondsAt(e))
  const moveTo = (m: PointerEvent) => props.player.seek(secondsAt(m))
  const up = () => (removeEventListener('pointermove', moveTo), removeEventListener('pointerup', up))
  addEventListener('pointermove', moveTo)
  addEventListener('pointerup', up)
}

/** A drag of a bar, or of its end: one undo step, however far it goes. */
function drag(e: PointerEvent, id: string, what: 'move' | 'end') {
  if (e.button !== 0) return
  e.stopPropagation()
  pick(id)
  const start = timing(id)
  if (!start) return
  const [x0, schedule, animation] = [e.clientX, props.schedule, props.animation]
  gestures.value++
  const moveTo = (m: PointerEvent) => {
    const by = (m.clientX - x0) / perSecond.value
    emit('update', what === 'move' ? retime(animation, schedule, id, snap(start.start + by)) : resize(animation, schedule, id, snap(start.end + by)))
  }
  const up = () => {
    gestures.value--
    removeEventListener('pointermove', moveTo)
    removeEventListener('pointerup', up)
  }
  addEventListener('pointermove', moveTo)
  addEventListener('pointerup', up)
}

// --- Keys on a row: arrows move the Cue in time (Shift: a second; with Alt, its end), Alt+Up/Down in the list, Delete removes.
const rows = ref<HTMLElement | null>(null)
const rowEl = (id: string) => rows.value?.querySelector<HTMLElement>(`[data-item="${CSS.escape(id)}"]`)
function onRowKey(e: KeyboardEvent, id: string) {
  const t = timing(id)
  const step = e.shiftKey ? 1 : 0.1
  if (e.key === 'Delete' || e.key === 'Backspace') remove(id)
  else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) move(id, e.key === 'ArrowUp' ? -1 : 1)
  else if (!e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    const items = props.animation
    const at = items.findIndex((i) => i.id === id) + (e.key === 'ArrowUp' ? -1 : 1)
    if (items[at]) {
      pick(items[at].id)
      rowEl(items[at].id)?.focus()
    }
  } else if (t && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const by = e.key === 'ArrowLeft' ? -step : step
    emit('update', e.altKey ? resize(props.animation, props.schedule, id, t.end + by) : retime(props.animation, props.schedule, id, t.start + by))
  } else if (e.key === 'Enter' || e.key === ' ') pick(id)
  else return
  e.preventDefault()
  e.stopPropagation()
}

const seconds = (v: number) => `${(Math.round(v * 10) / 10).toFixed(1)} s`
const number = (e: Event) => Number((e.target as HTMLInputElement).value)
const LINE_COLORS = Object.keys(EDGE_COLORS) as (keyof typeof EDGE_COLORS)[]
const VARIANT_LABELS = {
  appear: { fade: 'Fade in', grow: 'Grow', draw: 'Draw on' },
  disappear: { fade: 'Fade out', grow: 'Shrink', draw: 'Erase' },
} as const
const tool =
  'flex h-7 min-w-7 items-center justify-center gap-1 rounded-md px-1.5 text-xs hover:bg-accent disabled:opacity-40 aria-pressed:bg-accent [&>svg]:size-3.5'
const field = 'h-6 rounded-md border bg-background px-1.5 text-xs'
const chip = 'h-6 rounded-md border px-2 text-xs hover:bg-accent aria-pressed:bg-primary aria-pressed:text-primary-foreground'
</script>

<template>
  <section data-testid="animation-timeline" aria-label="Animation" class="flex h-56 shrink-0 flex-col border-t text-xs">
    <div role="toolbar" aria-label="Playback" class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-2 py-1">
      <div class="flex items-center">
        <button type="button" :class="tool" aria-label="To the start" title="To the start" @click="player.toStart()"><SkipBack /></button>
        <button
          type="button"
          :class="tool"
          :aria-label="player.playing.value ? 'Pause' : 'Play'"
          :title="player.playing.value ? 'Pause' : 'Play'"
          :disabled="!schedule.timings.length"
          @click="player.playing.value ? player.pause() : player.play()"
        >
          <component :is="player.playing.value ? Pause : Play" />
        </button>
        <button type="button" :class="tool" aria-label="Next step" title="Next step: play on to the next Pause" :disabled="!schedule.timings.length" @click="player.next()">
          <StepForward />
        </button>
        <button type="button" :class="tool" aria-label="To the end" title="To the end" @click="player.toEnd()"><SkipForward /></button>
        <button
          type="button"
          :class="tool"
          aria-label="Stop at Pauses"
          title="Stop at Pauses: Play stops at each Pause, as a Presentation does"
          :aria-pressed="player.mode.value === 'stepping'"
          @click="player.mode.value = player.mode.value === 'stepping' ? 'continuous' : 'stepping'"
        >
          Steps
        </button>
        <button type="button" :class="tool" aria-label="Loop" title="Loop: play from the start again at the end" :aria-pressed="player.loop.value" @click="player.loop.value = !player.loop.value">
          <Repeat />
        </button>
      </div>
      <span data-testid="animation-time" class="tabular-nums text-muted-foreground">
        {{ seconds(player.time.value) }} / {{ seconds(schedule.total) }}
        <template v-if="player.steps.value.length > 1"> · Step {{ player.step.value + 1 }} of {{ player.steps.value.length }}</template>
      </span>
      <span class="flex-1" />
      <label class="flex items-center gap-1">
        <span class="sr-only">Add Effect</span>
        <!-- A select that acts and resets: each pick adds one Effect to the selection. -->
        <select
          data-testid="add-effect"
          :class="field"
          :disabled="!offered.length"
          :title="selection.length ? 'Add an Effect to the selected Nodes and Edges' : 'Select Nodes or Edges on the canvas to animate them'"
          @change="addEffect(($event.target as HTMLSelectElement).value as EffectName), (($event.target as HTMLSelectElement).value = '')"
        >
          <option value="">Add Effect…</option>
          <option v-for="e in offered" :key="e" :value="e">{{ EFFECTS[e].label }}</option>
        </select>
      </label>
      <button type="button" :class="[tool, 'border']" title="Add a Pause: stepping, playback waits here for the next click" @click="addStop">Add Pause</button>
      <div class="flex items-center">
        <button type="button" :class="tool" aria-label="Zoom the timeline out" title="Zoom out" @click="zoom(0.75)"><ZoomOut /></button>
        <button type="button" :class="tool" aria-label="Zoom the timeline in" title="Zoom in" @click="zoom(1.333)"><ZoomIn /></button>
      </div>
    </div>

    <div class="flex min-h-0 flex-1">
      <div class="min-w-0 flex-1 overflow-auto">
        <div class="relative" :style="{ width: `calc(12rem + ${px(0)} + ${width}px)` }">
          <!-- The ruler: click or drag it to move the playhead. -->
          <div class="sticky top-0 z-10 flex h-5 border-b bg-background">
            <div class="sticky left-0 z-10 w-48 shrink-0 border-r bg-background" />
            <div ref="track" data-testid="animation-ruler" class="relative flex-1 cursor-ew-resize" @pointerdown="scrub">
              <span v-for="s in ticks" :key="s" class="absolute top-0 h-full border-l pl-0.5 text-[10px] text-muted-foreground" :style="{ left: px(s) }">{{ s }}s</span>
            </div>
          </div>
          <p v-if="!animation.length" class="p-3 text-muted-foreground">
            Select Nodes or Edges on the canvas, then Add Effect. Effects run one after another; a Pause makes playback wait for a click.
          </p>
          <div ref="rows" role="listbox" aria-label="Cues and Pauses">
            <div
              v-for="(item, i) in animation"
              :key="item.id"
              :data-item="item.id"
              role="option"
              tabindex="0"
              :aria-selected="picked === item.id"
              class="group flex h-6 items-stretch outline-none aria-selected:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              @click="pick(item.id)"
              @keydown="onRowKey($event, item.id)"
            >
              <div class="sticky left-0 z-[5] flex w-48 shrink-0 items-center gap-1 border-r bg-background px-1 group-aria-selected:bg-accent">
                <template v-if="'pause' in item">
                  <span class="font-medium">Pause</span>
                </template>
                <template v-else>
                  <span class="min-w-0 flex-1 truncate" :title="`${EFFECTS[item.effect].label}: ${name(item.target)}`">
                    <span class="text-muted-foreground">{{ EFFECTS[item.effect].label }}</span> {{ name(item.target) }}
                  </span>
                </template>
                <span class="ml-auto hidden items-center group-hover:flex group-aria-selected:flex">
                  <button type="button" class="rounded hover:bg-background" :disabled="i === 0" aria-label="Earlier in the list" title="Earlier in the list (Alt ↑)" @click.stop="move(item.id, -1)">
                    <ChevronUp class="size-3" />
                  </button>
                  <button
                    type="button"
                    class="rounded hover:bg-background"
                    :disabled="i === animation.length - 1"
                    aria-label="Later in the list"
                    title="Later in the list (Alt ↓)"
                    @click.stop="move(item.id, 1)"
                  >
                    <ChevronDown class="size-3" />
                  </button>
                </span>
              </div>
              <div class="relative flex-1">
                <div v-if="'pause' in item" class="absolute inset-y-0 w-0.5 bg-foreground/60" :style="{ left: px(pauseAt(item.id) ?? 0) }" />
                <template v-else-if="timing(item.id)">
                  <div
                    data-testid="cue-bar"
                    class="absolute inset-y-1 cursor-grab rounded-sm border border-primary/60 bg-primary/25 active:cursor-grabbing"
                    :class="{ 'bg-primary/50': picked === item.id }"
                    :style="{ left: px(timing(item.id)!.start), width: px(timing(item.id)!.end - timing(item.id)!.start) }"
                    :title="`${seconds(timing(item.id)!.start)} – ${seconds(timing(item.id)!.end)}`"
                    @pointerdown="drag($event, item.id, 'move')"
                  >
                    <span class="absolute inset-y-0 -right-1 w-2 cursor-ew-resize" title="Drag to change how long it runs" @pointerdown="drag($event, item.id, 'end')" />
                  </div>
                  <!-- On until the end: a fading tail after its first round. -->
                  <div
                    v-if="forever(item)"
                    class="pointer-events-none absolute inset-y-2 bg-gradient-to-r from-primary/25 to-transparent"
                    :style="{ left: px(timing(item.id)!.end), width: px(2) }"
                  />
                </template>
              </div>
            </div>
          </div>
          <!-- The playhead, across the ruler and the rows. -->
          <div
            v-if="player.active.value"
            data-testid="playhead"
            class="pointer-events-none absolute inset-y-0 z-20 w-px bg-red-500"
            :style="{ left: `calc(12rem + ${px(player.time.value)})` }"
          />
        </div>
      </div>

      <!-- The settings of the selected Cue. -->
      <div v-if="pickedCue" data-testid="cue-settings" class="flex w-64 shrink-0 flex-col gap-1.5 overflow-auto border-l p-2">
        <button type="button" class="truncate text-left font-medium hover:underline" title="Select it on the canvas" @click="emit('select', pickedCue.target)">
          {{ name(pickedCue.target) }}
        </button>
        <label class="flex items-center justify-between gap-2">
          Effect
          <select :value="pickedCue.effect" data-testid="cue-effect" :class="field" @change="changeEffect(($event.target as HTMLSelectElement).value as EffectName)">
            <option v-for="e in effectsFor(pickedCue.target)" :key="e" :value="e">{{ EFFECTS[e].label }}</option>
          </select>
        </label>
        <label class="flex items-center justify-between gap-2">
          Starts
          <select
            data-testid="cue-start"
            :value="typeof pickedCue.start === 'object' ? 'at' : pickedCue.start"
            :class="field"
            @change="
              (($event.target as HTMLSelectElement).value === 'at'
                ? change({ start: { at: Math.round(((timing(pickedCue.id)?.start ?? 0) - (timing(pickedCue.id)?.stepStart ?? 0)) * 100) / 100 }, delay: 0 })
                : change({ start: ($event.target as HTMLSelectElement).value as 'after' | 'with' }))
            "
          >
            <option value="after">After the one before</option>
            <option value="with">With the one before</option>
            <option value="at">At a time</option>
          </select>
        </label>
        <label v-if="typeof pickedCue.start === 'object'" class="flex items-center justify-between gap-2">
          At (s into its Step)
          <input type="number" min="0" step="0.1" :value="pickedCue.start.at" :class="[field, 'w-16']" @change="change({ start: { at: Math.max(0, number($event)) } })" />
        </label>
        <label v-else class="flex items-center justify-between gap-2">
          Delay (s)
          <input data-testid="cue-delay" type="number" min="0" step="0.1" :value="pickedCue.delay" :class="[field, 'w-16']" @change="change({ delay: Math.max(0, number($event)) })" />
        </label>
        <label class="flex items-center justify-between gap-2">
          {{ forever(pickedCue) ? 'One round (s)' : 'Duration (s)' }}
          <input
            data-testid="cue-duration"
            type="number"
            min="0.1"
            step="0.1"
            :value="pickedCue.duration"
            :class="[field, 'w-16']"
            @change="change({ duration: Math.max(0.1, number($event)) })"
          />
        </label>
        <label class="flex items-center justify-between gap-2">
          Motion
          <select :value="pickedCue.easing" :class="field" @change="change({ easing: ($event.target as HTMLSelectElement).value as Cue['easing'] })">
            <option v-for="e in EASING_NAMES" :key="e" :value="e">{{ EASING_LABELS[e] }}</option>
          </select>
        </label>
        <div v-if="pickedCue.variant && (pickedCue.effect === 'appear' || pickedCue.effect === 'disappear')" role="group" aria-label="How" class="flex gap-1">
          <button
            v-for="v in VARIANTS[pickedCue.target.kind]"
            :key="v"
            type="button"
            :class="chip"
            :aria-pressed="pickedCue.variant === v"
            @click="change({ variant: v })"
          >
            {{ VARIANT_LABELS[pickedCue.effect][v] }}
          </button>
        </div>
        <template v-if="pickedCue.effect === 'color' && pickedCue.target.kind === 'node' && type(pickedCue.target) !== 'divider'">
          <span>To fill</span>
          <FillPicker :current="pickedCue.color" @pick="$event && change({ color: $event })" />
        </template>
        <template v-else-if="pickedCue.effect === 'color' || pickedCue.effect === 'glow' || pickedCue.effect === 'token'">
          <span>{{ pickedCue.effect === 'color' ? 'To color' : 'Color' }}</span>
          <div class="flex items-center gap-1">
            <button
              v-if="pickedCue.effect === 'token'"
              type="button"
              :class="chip"
              :aria-pressed="!pickedCue.color"
              title="The color of its Edge"
              @click="change({ color: undefined })"
            >
              Edge's
            </button>
            <button
              v-for="c in LINE_COLORS"
              :key="c"
              type="button"
              :aria-label="`Color ${c}`"
              :title="c"
              :aria-pressed="pickedCue.color === c"
              class="size-5 rounded-full border aria-pressed:ring-2 aria-pressed:ring-ring"
              :style="{ background: lineCss(c) }"
              @click="change({ color: c })"
            />
            <input
              type="color"
              aria-label="Any color"
              class="size-5 cursor-pointer rounded-full border"
              :value="pickedCue.color && pickedCue.color.startsWith('#') ? pickedCue.color : '#3b82f6'"
              @change="change({ color: ($event.target as HTMLInputElement).value as `#${string}` })"
            />
          </div>
        </template>
        <label v-if="pickedCue.effect === 'size'" class="flex items-center justify-between gap-2">
          Size (× its own)
          <input type="number" min="0.1" max="5" step="0.05" :value="pickedCue.scale" :class="[field, 'w-16']" @change="change({ scale: Math.max(0.1, number($event)) })" />
        </label>
        <div v-if="pickedCue.effect === 'thickness'" role="group" aria-label="Thickness" class="flex gap-1">
          <button v-for="(_, w) in EDGE_WIDTHS" :key="w" type="button" :class="chip" :aria-pressed="pickedCue.width === w" @click="change({ width: w })">{{ w }}</button>
        </div>
        <div v-if="pickedCue.repeat !== undefined" class="flex items-center justify-between gap-2">
          <label class="flex items-center gap-1">
            <input type="checkbox" :checked="forever(pickedCue)" @change="change({ repeat: ($event.target as HTMLInputElement).checked ? 'end' : 1 })" />
            Until the end
          </label>
          <label v-if="!forever(pickedCue)" class="flex items-center gap-1">
            Times
            <input
              data-testid="cue-repeat"
              type="number"
              min="1"
              step="1"
              :value="pickedCue.repeat"
              :class="[field, 'w-12']"
              @change="change({ repeat: Math.max(1, Math.round(number($event))) })"
            />
          </label>
        </div>
        <div class="mt-auto flex gap-1 pt-1">
          <button type="button" :class="[chip, 'flex items-center gap-1']" @click="duplicate(pickedCue.id)"><Copy class="size-3" />Duplicate</button>
          <button type="button" data-testid="cue-delete" :class="[chip, 'flex items-center gap-1 text-destructive']" @click="remove(pickedCue.id)">
            <Trash2 class="size-3" />Delete
          </button>
        </div>
      </div>
      <div v-else-if="pickedPause" class="flex w-64 shrink-0 flex-col gap-1.5 border-l p-2">
        <span class="font-medium">Pause</span>
        <p class="text-muted-foreground">Stepping through, playback waits here until the next click, Space or →.</p>
        <button type="button" :class="[chip, 'mt-auto flex items-center gap-1 self-start text-destructive']" @click="remove(picked!)"><Trash2 class="size-3" />Delete</button>
      </div>
    </div>
  </section>
</template>
