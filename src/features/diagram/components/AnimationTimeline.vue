<script setup lang="ts">
import { ChevronDown, ChevronUp, Keyboard, PanelRightOpen, Pause, Play, Repeat, SkipBack, SkipForward, StepForward, ZoomIn, ZoomOut } from 'lucide-vue-next'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { gestures } from '@/features/diagram/composables/interaction'
import type { Player } from '@/features/diagram/composables/animation-player'
import { addCues, addPause, duplicateCue, EFFECTS, isPause, moveItem, removeItems, resize, retime, VIEW, type Animation, type Cue, type Schedule, type Target } from '@/features/diagram/model/animation'
import { shortcut } from '@/lib/platform'

// The timeline under a Diagram: its Cues as bars on a time ruler, its Pauses as marks, the playhead, and the controls
// to play it. Picking a Cue selects its Node or Edge on the canvas and shows the Cue's settings in the Animate dock.
// With the focus anywhere in it, single keys drive it (see KEYS; ? lists them).

export type TargetType = 'node' | 'frame' | 'text' | 'divider' | 'edge'
const props = defineProps<{
  animation: Animation
  schedule: Schedule
  player: Player
  /** What to call a target in the list. */
  name: (t: Target) => string
  /** Whether the Animate dock is showing. */
  docked: boolean
}>()
const picked = defineModel<string | null>('picked', { required: true })
/** How tall it is, in pixels; its top edge drags it, or the arrow keys on that edge. */
const height = defineModel<number>('height', { default: 224 })
const [MIN_HEIGHT, MAX_HEIGHT] = [120, 640]
const clampHeight = (h: number) => Math.round(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, h)))
function resizeDrag(e: PointerEvent) {
  if (e.button !== 0) return
  e.preventDefault()
  const [y0, h0] = [e.clientY, height.value]
  const to = (m: PointerEvent) => (height.value = clampHeight(h0 + y0 - m.clientY))
  const up = () => (removeEventListener('pointermove', to), removeEventListener('pointerup', up))
  addEventListener('pointermove', to)
  addEventListener('pointerup', up)
}
function resizeKey(e: KeyboardEvent) {
  const by = { ArrowUp: 1, ArrowDown: -1 }[e.key]
  if (!by) return
  e.preventDefault()
  e.stopPropagation()
  height.value = clampHeight(height.value + by * (e.shiftKey ? 80 : 20))
}
const emit = defineEmits<{
  update: [animation: Animation]
  select: [target: Target]
  /** Show the dock, at its Effects (with the focus in their filter) or at the picked Cue's curve. */
  dock: [at: 'effects' | 'curve' | 'show']
}>()

watch(
  () => props.animation,
  (a) => {
    if (picked.value && !a.some((i) => i.id === picked.value)) picked.value = null
  },
)

function pick(id: string) {
  picked.value = id
  const cue = props.animation.find((i) => i.id === id)
  if (cue && !isPause(cue) && cue.target.kind !== 'view') emit('select', cue.target)
}
const label = (cue: Cue) => (cue.target.kind === 'view' ? `“${(cue.text ?? '').slice(0, 40)}”` : props.name(cue.target))

// --- Changing the list

function remove(id: string) {
  const at = props.animation.findIndex((i) => i.id === id)
  emit('update', removeItems(props.animation, [id]))
  // The focus goes on to the row that takes its place.
  const next = props.animation[at + 1] ?? props.animation[at - 1]
  picked.value = next && next.id !== id ? next.id : null
  nextTick(() => (picked.value ? rowEl(picked.value)?.focus() : section.value?.focus()))
}
function move(id: string, by: -1 | 1) {
  emit('update', moveItem(props.animation, id, by))
  nextTick(() => rowEl(id)?.focus())
}
function duplicate(id: string) {
  const { animation, id: copy } = duplicateCue(props.animation, id)
  emit('update', animation)
  picked.value = copy
  nextTick(() => rowEl(copy)?.focus())
}
function addStop() {
  const { animation, id } = addPause(props.animation, picked.value ?? undefined)
  emit('update', animation)
  picked.value = id
}
function addCaption() {
  const { animation, ids } = addCues(props.animation, [VIEW], 'caption', picked.value ?? undefined)
  emit('update', animation)
  picked.value = ids[0]
  emit('dock', 'show')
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
const section = useTemplateRef('section')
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
  } else if (e.key === 'Enter') pick(id)
  else return
  e.preventDefault()
  e.stopPropagation()
}

// --- Keys anywhere in the timeline, when not typing in a field. Each row of KEYS is listed in the help, as it reads.
const typing = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input, textarea, select, [contenteditable="true"]')
const nudge = (by: number) => props.player.seek(props.player.time.value + by)
const firstOrPicked = () => picked.value ?? props.animation[0]?.id
const KEYS: { keys: string[]; does: string; match: (e: KeyboardEvent) => boolean; run: (e: KeyboardEvent) => void }[] = [
  { keys: ['Space', 'K'], does: 'Play or pause', match: (e) => (e.key === ' ' && !(e.target as Element).closest?.('button')) || e.key === 'k', run: () => (props.player.playing.value ? props.player.pause() : props.player.play()) },
  { keys: ['L'], does: 'Next step: play on to the next Pause, or finish the one playing', match: (e) => e.key === 'l', run: () => props.player.next() },
  { keys: ['J'], does: 'Back to the start of this Step, then the one before', match: (e) => e.key === 'j', run: () => props.player.previous() },
  { keys: [',', '.'], does: 'Playhead back or on a tenth of a second; with Shift, a second', match: (e) => [',', '.', '<', '>'].includes(e.key), run: (e) => nudge((e.key === ',' || e.key === '<' ? -1 : 1) * (e.shiftKey ? 1 : 0.1)) },
  { keys: ['Home', 'End'], does: 'To the start or the end', match: (e) => (e.key === 'Home' || e.key === 'End') && !(e.target as Element).closest?.('[role="option"]'), run: (e) => (e.key === 'Home' ? props.player.toStart() : props.player.toEnd()) },
  { keys: ['S'], does: 'Stop at Pauses, or play through them', match: (e) => e.key === 's', run: () => (props.player.mode.value = props.player.mode.value === 'stepping' ? 'continuous' : 'stepping') },
  { keys: ['R'], does: 'Loop: start again at the end', match: (e) => e.key === 'r', run: () => (props.player.loop.value = !props.player.loop.value) },
  { keys: ['A'], does: 'Add an Effect: the dock, with the focus in its filter', match: (e) => e.key === 'a', run: () => emit('dock', 'effects') },
  { keys: ['E'], does: 'Edit the motion curve of the picked Cue', match: (e) => e.key === 'e', run: () => emit('dock', 'curve') },
  { keys: ['P'], does: 'Add a Pause after the picked item', match: (e) => e.key === 'p', run: addStop },
  { keys: ['C'], does: 'Add a Caption after the picked item', match: (e) => e.key === 'c', run: addCaption },
  { keys: [shortcut('D')], does: 'Duplicate the picked Cue', match: (e) => e.key === 'd' && (e.ctrlKey || e.metaKey), run: () => picked.value && duplicate(picked.value) },
  { keys: ['↑', '↓'], does: 'The item before or after; Alt moves it in the list', match: (e) => (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !(e.target as Element).closest?.('[role="option"]'), run: () => firstOrPicked() && rowEl(firstOrPicked()!)?.focus() },
  { keys: ['←', '→'], does: 'On a row: move its Cue in time; Shift by a second, Alt its end', match: () => false, run: () => {} },
  { keys: ['Delete'], does: 'Delete the picked item', match: (e) => (e.key === 'Delete' || e.key === 'Backspace') && !!picked.value, run: () => remove(picked.value!) },
  { keys: ['+', '-'], does: 'Zoom the timeline in or out', match: (e) => ['+', '=', '-', '_'].includes(e.key), run: (e) => zoom(e.key === '-' || e.key === '_' ? 0.75 : 1.333) },
  { keys: ['?'], does: 'Show or hide these keys', match: (e) => e.key === '?', run: () => (help.value = !help.value) },
  { keys: ['Esc'], does: 'Unpick the Cue; close these keys', match: (e) => e.key === 'Escape' && (help.value || !!picked.value), run: () => (help.value ? (help.value = false) : (picked.value = null)) },
]
const help = ref(false)
function onKey(e: KeyboardEvent) {
  if (typing(e.target) || e.altKey || ((e.ctrlKey || e.metaKey) && e.key !== 'd')) return
  const key = KEYS.find((k) => k.match(e))
  if (!key) return
  e.preventDefault()
  e.stopPropagation()
  key.run(e)
}

const seconds = (v: number) => `${(Math.round(v * 10) / 10).toFixed(1)} s`
const tool =
  'flex h-7 min-w-7 items-center justify-center gap-1 rounded-md px-1.5 text-xs hover:bg-accent disabled:opacity-40 aria-pressed:bg-accent [&>svg]:size-3.5'
const kbd = 'rounded border bg-muted px-1 py-0.5 font-sans text-[10px]'
</script>

<template>
  <section ref="section" data-testid="animation-timeline" aria-label="Animation timeline" tabindex="-1" class="relative flex shrink-0 flex-col border-t text-xs outline-none" :style="{ height: `${height}px` }" @keydown="onKey">
    <!-- The top edge: drag it, or use ↑ and ↓ on it, to make the timeline taller or shorter. -->
    <div
      data-testid="timeline-resize"
      role="separator"
      aria-orientation="horizontal"
      aria-label="Timeline height"
      :aria-valuenow="height"
      :aria-valuemin="MIN_HEIGHT"
      :aria-valuemax="MAX_HEIGHT"
      tabindex="0"
      title="Drag to resize the timeline (or ↑ ↓)"
      class="absolute inset-x-0 -top-1 z-30 h-2 cursor-ns-resize outline-none hover:bg-primary/30 focus-visible:bg-primary/40"
      @pointerdown="resizeDrag"
      @keydown="resizeKey"
    />
    <div role="toolbar" aria-label="Playback" class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-2 py-1">
      <div class="flex items-center">
        <button type="button" :class="tool" aria-label="To the start" title="To the start (Home)" @click="player.toStart()"><SkipBack /></button>
        <button
          type="button"
          :class="tool"
          :aria-label="player.playing.value ? 'Pause' : 'Play'"
          :title="player.playing.value ? 'Pause (Space)' : 'Play (Space)'"
          :disabled="!schedule.timings.length"
          @click="player.playing.value ? player.pause() : player.play()"
        >
          <component :is="player.playing.value ? Pause : Play" />
        </button>
        <button type="button" :class="tool" aria-label="Next step" title="Next step: play on to the next Pause (L)" :disabled="!schedule.timings.length" @click="player.next()">
          <StepForward />
        </button>
        <button type="button" :class="tool" aria-label="To the end" title="To the end (End)" @click="player.toEnd()"><SkipForward /></button>
        <button
          type="button"
          :class="tool"
          aria-label="Stop at Pauses"
          title="Stop at Pauses: Play stops at each Pause, as a Presentation does (S)"
          :aria-pressed="player.mode.value === 'stepping'"
          @click="player.mode.value = player.mode.value === 'stepping' ? 'continuous' : 'stepping'"
        >
          Steps
        </button>
        <button type="button" :class="tool" aria-label="Loop" title="Loop: play from the start again at the end (R)" :aria-pressed="player.loop.value" @click="player.loop.value = !player.loop.value">
          <Repeat />
        </button>
      </div>
      <span data-testid="animation-time" class="tabular-nums text-muted-foreground">
        {{ seconds(player.time.value) }} / {{ seconds(schedule.total) }}
        <template v-if="player.steps.value.length > 1"> · Step {{ player.step.value + 1 }} of {{ player.steps.value.length }}</template>
        <template v-if="player.looping.value"> · looping</template>
      </span>
      <span class="flex-1" />
      <button type="button" :class="[tool, 'border']" title="Add a Pause: stepping, playback waits here for the next click (P)" @click="addStop">Add Pause</button>
      <button type="button" data-testid="add-caption" :class="[tool, 'border']" title="Add a Caption: a banner that says what happens (C)" @click="addCaption">Add Caption</button>
      <div class="flex items-center">
        <button type="button" :class="tool" aria-label="Zoom the timeline out" title="Zoom out (-)" @click="zoom(0.75)"><ZoomOut /></button>
        <button type="button" :class="tool" aria-label="Zoom the timeline in" title="Zoom in (+)" @click="zoom(1.333)"><ZoomIn /></button>
        <button type="button" :class="tool" aria-label="Keys" title="Keys for the timeline (?)" :aria-pressed="help" @click="help = !help"><Keyboard /></button>
        <button v-if="!docked" type="button" data-testid="show-dock" :class="tool" aria-label="Show the Animate dock" title="Show the Animate dock (A)" @click="emit('dock', 'show')"><PanelRightOpen /></button>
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
            Select Nodes or Edges on the canvas, then pick an Effect in the Animate dock. Effects run one after another; a Pause makes playback wait for a click. Press ? for the keys.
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
                  <span v-if="item.loop" class="flex items-center gap-0.5 text-muted-foreground" title="The Step before it loops while playback waits here"><Repeat class="size-3" />loops</span>
                </template>
                <template v-else>
                  <span class="min-w-0 flex-1 truncate" :title="`${EFFECTS[item.effect].label}: ${label(item)}`">
                    <span class="text-muted-foreground">{{ EFFECTS[item.effect].label }}</span> {{ label(item) }}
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

    </div>

    <!-- The keys, over the timeline while asked for. -->
    <div v-if="help" data-testid="timeline-keys" role="dialog" aria-label="Keys for the timeline" class="absolute right-2 bottom-2 left-2 z-30 max-h-[calc(100%-1rem)] overflow-auto rounded-md border bg-popover p-2 shadow-lg">
      <p class="mb-1 text-muted-foreground">With the focus in the timeline, and not in a field:</p>
      <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 sm:grid-cols-[auto_1fr_auto_1fr]">
        <template v-for="k in KEYS" :key="k.does">
          <dt class="flex gap-1 whitespace-nowrap"><kbd v-for="key in k.keys" :key="key" :class="kbd">{{ key }}</kbd></dt>
          <dd>{{ k.does }}</dd>
        </template>
      </dl>
    </div>
  </section>
</template>
