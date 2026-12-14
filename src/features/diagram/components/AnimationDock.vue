<script setup lang="ts">
import {
  ArrowBigUp,
  Baseline,
  Captions,
  CircleDot,
  Copy,
  Eye,
  EyeOff,
  Flashlight,
  HeartPulse,
  MessageSquare,
  Move,
  Palette,
  PanelRightClose,
  Pause as PauseIcon,
  RotateCw,
  Scaling,
  Search,
  Sun,
  Trash2,
  Vibrate,
  Waves,
  Zap,
} from 'lucide-vue-next'
import { computed, nextTick, ref, useTemplateRef, watch, type Component } from 'vue'
import {
  addCues,
  addPause,
  CALLOUT_PLACES,
  CAPTION_PLACES,
  cueDefaults,
  DIVIDER_EFFECTS,
  duplicateCue,
  EFFECT_NAMES,
  EFFECTS,
  GROUP_LABELS,
  isPause,
  removeItems,
  SIDES,
  SYMBOLS,
  takes as hasOption,
  updateCue,
  VARIANTS,
  VIEW,
  type Animation,
  type Cue,
  type EffectGroup,
  type EffectName,
  type Pause,
  type Schedule,
  type Target,
  type TokenSymbol,
} from '@/features/diagram/model/animation'
import { EDGE_COLORS, EDGE_WIDTHS } from '@/features/diagram/model/canvas'
import { lineCss, symbolPath } from '@/features/diagram/model/animation-look'
import type { TargetType } from './AnimationTimeline.vue'
import CurveEditor from './CurveEditor.vue'
import FillPicker from './FillPicker.vue'

// The Animate dock, a card floating at the right of the drawing while the timeline is open; the canvas shows around it. Its Effects tab offers every
// Effect, grouped, for what is selected on the canvas; its Cue tab holds all the settings of the Cue picked in the
// timeline, its curve among them. Adding an Effect picks the new Cue and turns to its settings.

const props = defineProps<{
  animation: Animation
  schedule: Schedule
  selection: Target[]
  name: (t: Target) => string
  type: (t: Target) => TargetType
}>()
const picked = defineModel<string | null>('picked', { required: true })
const emit = defineEmits<{ update: [animation: Animation]; select: [target: Target]; close: [] }>()

const tab = ref<'effects' | 'cue'>('effects')
const pickedItem = computed(() => props.animation.find((i) => i.id === picked.value))
const cue = computed(() => (pickedItem.value && !isPause(pickedItem.value) ? pickedItem.value : undefined))
const pause = computed(() => (pickedItem.value && isPause(pickedItem.value) ? pickedItem.value : undefined))
// Picking something in the timeline turns to its settings; picking nothing, back to the Effects.
watch(picked, (id, was) => id !== was && (tab.value = id ? 'cue' : 'effects'))

// --- The Effects

const ICONS: Record<EffectName, Component> = {
  appear: Eye,
  disappear: EyeOff,
  color: Palette,
  size: Scaling,
  pulse: HeartPulse,
  glow: Sun,
  shake: Vibrate,
  bounce: ArrowBigUp,
  spin: RotateCw,
  blink: Zap,
  spotlight: Flashlight,
  move: Move,
  thickness: Baseline,
  flow: Waves,
  token: CircleDot,
  callout: MessageSquare,
  caption: Captions,
}
const fits = (t: Target, e: EffectName) =>
  (EFFECTS[e].kinds as readonly string[]).includes(t.kind) && (props.type(t) !== 'divider' || DIVIDER_EFFECTS.includes(e))
/** Whether an Effect can be added now: to every selected target, or, a Caption, to the view. */
const offered = (e: EffectName) => (e === 'caption' ? true : props.selection.length > 0 && props.selection.every((t) => fits(t, e)))
const filter = ref('')
const groups = computed(() => {
  const q = filter.value.trim().toLowerCase()
  const shown = EFFECT_NAMES.filter((e) => !q || EFFECTS[e].label.toLowerCase().includes(q) || EFFECTS[e].hint.toLowerCase().includes(q))
  return (Object.keys(GROUP_LABELS) as EffectGroup[])
    .map((g) => ({ group: g, effects: shown.filter((e) => EFFECTS[e].group === g) }))
    .filter((g) => g.effects.length)
})

function add(effect: EffectName) {
  if (!offered(effect)) return
  const targets = effect === 'caption' ? [VIEW] : props.selection
  const { animation, ids } = addCues(props.animation, targets, effect, picked.value ?? undefined)
  emit('update', animation)
  if (ids.length) picked.value = ids.at(-1)!
  tab.value = 'cue'
}
function addStop() {
  const { animation, id } = addPause(props.animation, picked.value ?? undefined)
  emit('update', animation)
  picked.value = id
}
// Enter in the filter adds the first Effect it leaves that can be added.
function addFirst() {
  const first = groups.value.flatMap((g) => g.effects).find(offered)
  if (first) add(first), (filter.value = '')
}

const filterBox = useTemplateRef('filterBox')
const curve = useTemplateRef('curve')
/** For the keyboard: the Effects tab with the focus in its filter, or the picked Cue's curve. */
defineExpose({
  focusEffects() {
    tab.value = 'effects'
    nextTick(() => filterBox.value?.focus())
  },
  focusCurve() {
    if (!cue.value) return
    tab.value = 'cue'
    nextTick(() => curve.value?.querySelector<HTMLElement>('[data-curve], [role="slider"]')?.focus())
  },
})

// --- The picked Cue

const change = (patch: Partial<Omit<Cue, 'id'>>) => cue.value && emit('update', updateCue(props.animation, cue.value.id, patch))
const changePause = (patch: Partial<Pause>) =>
  pause.value && emit('update', props.animation.map((i) => (i.id === pause.value!.id ? { ...i, ...patch } : i)))
// A new Effect starts from its own defaults; when and on what it runs stay.
function changeEffect(effect: EffectName) {
  const c = cue.value
  if (!c || c.effect === effect) return
  const { id, target, start, delay } = c
  emit('update', props.animation.map((i) => (i.id === id ? ({ id, target, effect, start, ...cueDefaults(effect, target.kind), delay } as Cue) : i)))
}
const effectsFor = (t: Target) => EFFECT_NAMES.filter((e) => fits(t, e))
const has = (option: Parameters<typeof hasOption>[1]) => !!cue.value && hasOption(cue.value.effect, option)
const timing = computed(() => props.schedule.timings.find((t) => t.id === picked.value))
const forever = computed(() => cue.value?.repeat === 'end')
const isDivider = computed(() => !!cue.value && props.type(cue.value.target) === 'divider')
function duplicate() {
  if (!cue.value) return
  const { animation, id } = duplicateCue(props.animation, cue.value.id)
  emit('update', animation)
  picked.value = id
}
function remove() {
  if (!picked.value) return
  emit('update', removeItems(props.animation, [picked.value]))
  picked.value = null
}

const number = (e: Event) => Number((e.target as HTMLInputElement).value)
const LINE_COLORS = Object.keys(EDGE_COLORS) as (keyof typeof EDGE_COLORS)[]
const VARIANT_LABELS = {
  appear: { fade: 'Fade in', grow: 'Grow', slide: 'Slide in', draw: 'Draw on' },
  disappear: { fade: 'Fade out', grow: 'Shrink', slide: 'Slide out', draw: 'Erase' },
} as const
const SIDE_LABELS = { bottom: 'Below', top: 'Above', left: 'Left', right: 'Right' } as const
const SYMBOL_LABELS: Record<TokenSymbol, string> = { dot: 'Dot', square: 'Square', diamond: 'Diamond', arrow: 'Arrow', star: 'Star', text: 'Emoji or word' }
const EMOJI = ['📄', '✉️', '💰', '📦', '✅', '⚠️', '🔑', '👤']
const PLACE_LABELS = { above: 'Above', below: 'Below', left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom' } as const

const field = 'h-7 rounded-md border bg-background px-2 text-xs'
const chip = 'h-7 rounded-md border px-2 text-xs hover:bg-accent aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:border-primary'
const row = 'flex items-center justify-between gap-2'
const heading = 'text-[11px] font-semibold uppercase tracking-wide text-muted-foreground'
</script>

<template>
  <aside
    data-testid="animation-dock"
    aria-label="Animate"
    class="absolute top-2 right-2 bottom-2 z-10 flex w-80 flex-col overflow-hidden rounded-lg border bg-popover text-xs text-popover-foreground shadow-lg"
  >
    <div class="flex items-center gap-1 border-b px-2 py-1.5">
      <div role="tablist" aria-label="Animate" class="flex flex-1 gap-1">
        <button type="button" role="tab" data-testid="dock-effects" :aria-selected="tab === 'effects'" :class="[chip, 'border-transparent aria-selected:bg-accent aria-selected:font-medium']" @click="tab = 'effects'">
          Effects
        </button>
        <button
          type="button"
          role="tab"
          data-testid="dock-cue"
          :aria-selected="tab === 'cue'"
          :disabled="!pickedItem"
          :class="[chip, 'border-transparent disabled:opacity-40 aria-selected:bg-accent aria-selected:font-medium']"
          @click="tab = 'cue'"
        >
          {{ pause ? 'Pause' : 'Cue' }}
        </button>
      </div>
      <button type="button" class="flex size-7 items-center justify-center rounded-md hover:bg-accent" aria-label="Hide the Animate dock" title="Hide the dock" @click="emit('close')">
        <PanelRightClose class="size-4" />
      </button>
    </div>

    <!-- The Effects: grouped tiles; those the selection can't take are dimmed, so all of them can be found. -->
    <div v-if="tab === 'effects'" role="tabpanel" class="flex min-h-0 flex-1 flex-col gap-2 overflow-auto p-2 [&>*]:shrink-0">
      <p class="text-muted-foreground" data-testid="dock-selection">
        <template v-if="selection.length === 1">For <span class="font-medium text-foreground">{{ name(selection[0]) }}</span></template>
        <template v-else-if="selection.length">For the {{ selection.length }} selected; they run together</template>
        <template v-else>Select Nodes or Edges on the canvas to animate them. A Caption needs nothing selected.</template>
      </p>
      <label class="relative">
        <span class="sr-only">Find an Effect</span>
        <Search class="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <input ref="filterBox" v-model="filter" data-testid="effect-filter" type="search" placeholder="Find an Effect…  (Enter adds)" :class="[field, 'w-full pl-7']" @keydown.enter.prevent="addFirst" />
      </label>
      <section v-for="g in groups" :key="g.group" class="flex flex-col gap-1">
        <h3 :class="heading">{{ GROUP_LABELS[g.group] }}</h3>
        <div class="grid grid-cols-2 gap-1">
          <button
            v-for="e in g.effects"
            :key="e"
            type="button"
            data-testid="effect-tile"
            :data-effect="e"
            :disabled="!offered(e)"
            :title="EFFECTS[e].hint"
            class="flex min-h-12 items-start gap-2 rounded-md border p-1.5 text-left hover:border-primary hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border disabled:hover:bg-transparent"
            @click="add(e)"
          >
            <component :is="ICONS[e]" class="mt-0.5 size-4 shrink-0 text-primary" />
            <span class="flex min-w-0 flex-col">
              <span class="font-medium">{{ EFFECTS[e].label }}</span>
              <span class="line-clamp-2 text-[10px] leading-tight text-muted-foreground">{{ EFFECTS[e].hint }}</span>
            </span>
          </button>
        </div>
      </section>
      <button type="button" data-testid="dock-add-pause" :class="[chip, 'flex h-8 items-center justify-center gap-1']" title="Stepping, playback waits here for the next click (P)" @click="addStop">
        <PauseIcon class="size-3.5" /> Add Pause
      </button>
    </div>

    <!-- The picked Cue: what, when, how it moves, and its Effect's own settings. -->
    <div v-else-if="cue" ref="curve" role="tabpanel" data-testid="cue-settings" class="flex min-h-0 flex-1 flex-col gap-2 overflow-auto p-2 [&>*]:shrink-0">
      <button type="button" class="flex items-center gap-1 truncate text-left text-sm font-medium hover:underline" title="Select it on the canvas" @click="cue.target.kind !== 'view' && emit('select', cue.target)">
        <component :is="ICONS[cue.effect]" class="size-4 shrink-0 text-primary" />
        {{ cue.target.kind === 'view' ? 'Caption' : name(cue.target) }}
      </button>
      <label v-if="cue.target.kind !== 'view'" :class="row">
        Effect
        <select :value="cue.effect" data-testid="cue-effect" :class="field" @change="changeEffect(($event.target as HTMLSelectElement).value as EffectName)">
          <optgroup v-for="(label, g) in GROUP_LABELS" :key="g" :label="label">
            <option v-for="e in effectsFor(cue.target).filter((e) => EFFECTS[e].group === g)" :key="e" :value="e">{{ EFFECTS[e].label }}</option>
          </optgroup>
        </select>
      </label>

      <h3 :class="heading">When</h3>
      <label :class="row">
        Starts
        <select
          data-testid="cue-start"
          :value="typeof cue.start === 'object' ? 'at' : cue.start"
          :class="field"
          @change="
            (($event.target as HTMLSelectElement).value === 'at'
              ? change({ start: { at: Math.round(((timing?.start ?? 0) - (timing?.stepStart ?? 0)) * 100) / 100 }, delay: 0 })
              : change({ start: ($event.target as HTMLSelectElement).value as 'after' | 'with' }))
          "
        >
          <option value="after">After the one before</option>
          <option value="with">With the one before</option>
          <option value="at">At a time</option>
        </select>
      </label>
      <div class="grid grid-cols-2 gap-2">
        <label v-if="typeof cue.start === 'object'" class="flex flex-col gap-0.5">
          At (s into its Step)
          <input type="number" min="0" step="0.1" :value="cue.start.at" :class="field" @change="change({ start: { at: Math.max(0, number($event)) } })" />
        </label>
        <label v-else class="flex flex-col gap-0.5">
          Delay (s)
          <input data-testid="cue-delay" type="number" min="0" step="0.1" :value="cue.delay" :class="field" @change="change({ delay: Math.max(0, number($event)) })" />
        </label>
        <label class="flex flex-col gap-0.5">
          {{ forever ? 'One round (s)' : 'Duration (s)' }}
          <input data-testid="cue-duration" type="number" min="0.1" step="0.1" :value="cue.duration" :class="field" @change="change({ duration: Math.max(0.1, number($event)) })" />
        </label>
      </div>
      <label v-if="has('hold')" class="flex items-center gap-1.5">
        <input data-testid="cue-hold" type="checkbox" :checked="!!cue.hold" @change="change({ hold: ($event.target as HTMLInputElement).checked })" />
        Stay until its Step ends
      </label>
      <div v-if="has('repeat')" :class="row">
        <label class="flex items-center gap-1.5">
          <input type="checkbox" :checked="forever" @change="change({ repeat: ($event.target as HTMLInputElement).checked ? 'end' : 1 })" />
          Loop until the end
        </label>
        <label v-if="!forever" class="flex items-center gap-1">
          Times
          <input data-testid="cue-repeat" type="number" min="1" step="1" :value="cue.repeat" :class="[field, 'w-14']" @change="change({ repeat: Math.max(1, Math.round(number($event))) })" />
        </label>
      </div>

      <template v-if="has('text')">
        <h3 :class="heading">{{ cue.effect === 'token' ? 'What travels' : 'Says' }}</h3>
        <textarea
          v-if="cue.effect !== 'token'"
          data-testid="cue-text"
          rows="4"
          :value="cue.text"
          class="min-h-24 resize-y rounded-md border bg-background p-2 text-xs leading-snug"
          placeholder="What happens here"
          @change="change({ text: ($event.target as HTMLTextAreaElement).value })"
        />
      </template>
      <template v-if="has('symbol')">
        <div role="group" aria-label="Symbol" class="grid grid-cols-3 gap-1">
          <button
            v-for="s in SYMBOLS"
            :key="s"
            type="button"
            data-testid="token-symbol"
            :data-symbol="s"
            :class="[chip, 'flex h-8 items-center justify-center gap-1']"
            :aria-pressed="cue.symbol === s"
            @click="change({ symbol: s })"
          >
            <svg v-if="s !== 'text'" viewBox="-8 -8 16 16" class="size-3.5" aria-hidden="true">
              <circle v-if="s === 'dot'" r="5" fill="currentColor" />
              <path v-else :d="symbolPath(s, 5)!" fill="currentColor" />
            </svg>
            <span v-else aria-hidden="true">😀</span>
            <span class="truncate">{{ SYMBOL_LABELS[s] }}</span>
          </button>
        </div>
        <div v-if="cue.symbol === 'text'" class="flex flex-col gap-1">
          <input data-testid="token-text" :value="cue.text" maxlength="24" :class="field" placeholder="An emoji or a short word" @change="change({ text: ($event.target as HTMLInputElement).value })" />
          <div class="flex flex-wrap gap-1">
            <button v-for="e in EMOJI" :key="e" type="button" :class="[chip, 'w-8 px-0 text-sm']" :aria-pressed="cue.text === e" @click="change({ text: e })">{{ e }}</button>
          </div>
        </div>
        <label :class="row">
          Size
          <input data-testid="token-size" type="range" min="0.5" max="4" step="0.25" :value="cue.scale" class="flex-1" @change="change({ scale: number($event) })" />
          <span class="w-8 text-right tabular-nums">{{ cue.scale }}×</span>
        </label>
        <label :class="row">
          How many, one after another
          <input data-testid="token-count" type="number" min="1" max="12" step="1" :value="cue.count" :class="[field, 'w-14']" @change="change({ count: Math.min(12, Math.max(1, Math.round(number($event)))) })" />
        </label>
      </template>
      <label v-if="has('reverse')" class="flex items-center gap-1.5">
        <input data-testid="cue-reverse" type="checkbox" :checked="!!cue.reverse" @change="change({ reverse: ($event.target as HTMLInputElement).checked })" />
        Backwards, from where the Edge ends
      </label>

      <template v-if="has('variant')">
        <h3 :class="heading">How</h3>
        <div role="group" aria-label="How" class="flex flex-wrap gap-1">
          <button v-for="v in VARIANTS[cue.target.kind]" :key="v" type="button" :class="chip" :aria-pressed="cue.variant === v" @click="change({ variant: v })">
            {{ VARIANT_LABELS[cue.effect as 'appear' | 'disappear'][v] }}
          </button>
        </div>
        <div v-if="cue.variant === 'slide'" role="group" :aria-label="cue.effect === 'appear' ? 'From' : 'Towards'" class="flex flex-wrap items-center gap-1">
          <span class="mr-1">{{ cue.effect === 'appear' ? 'From' : 'Towards' }}</span>
          <button v-for="s in SIDES" :key="s" type="button" :class="chip" :aria-pressed="cue.from === s" @click="change({ from: s })">{{ SIDE_LABELS[s] }}</button>
        </div>
      </template>
      <template v-if="has('place')">
        <div role="group" aria-label="Where" class="flex flex-wrap items-center gap-1">
          <span class="mr-1">Where</span>
          <button
            v-for="p in cue.effect === 'caption' ? CAPTION_PLACES : CALLOUT_PLACES"
            :key="p"
            type="button"
            :class="chip"
            :aria-pressed="cue.place === p"
            @click="change({ place: p })"
          >
            {{ PLACE_LABELS[p] }}
          </button>
        </div>
      </template>

      <template v-if="has('color')">
        <h3 :class="heading">{{ cue.effect === 'color' ? 'To color' : 'Color' }}</h3>
        <FillPicker v-if="cue.effect === 'color' && cue.target.kind === 'node' && !isDivider" :current="cue.color" @pick="$event && change({ color: $event })" />
        <div v-else class="flex flex-wrap items-center gap-1">
          <button v-if="cue.effect === 'token'" type="button" :class="chip" :aria-pressed="!cue.color" title="The color of its Edge" @click="change({ color: undefined })">Edge's</button>
          <button
            v-for="c in LINE_COLORS"
            :key="c"
            type="button"
            :aria-label="`Color ${c}`"
            :title="c"
            :aria-pressed="cue.color === c"
            class="size-6 rounded-full border aria-pressed:ring-2 aria-pressed:ring-ring"
            :style="{ background: lineCss(c) }"
            @click="change({ color: c })"
          />
          <input
            type="color"
            aria-label="Any color"
            class="size-6 cursor-pointer rounded-full border"
            :value="cue.color && String(cue.color).startsWith('#') ? cue.color : '#3b82f6'"
            @change="change({ color: ($event.target as HTMLInputElement).value as `#${string}` })"
          />
        </div>
      </template>
      <label v-if="cue.effect === 'size'" :class="row">
        Size (× its own)
        <input type="range" min="0.25" max="3" step="0.05" :value="cue.scale" class="flex-1" @change="change({ scale: number($event) })" />
        <input type="number" min="0.1" max="10" step="0.05" :value="cue.scale" :class="[field, 'w-16']" @change="change({ scale: Math.max(0.1, number($event)) })" />
      </label>
      <div v-if="has('width')" role="group" aria-label="Thickness" class="flex gap-1">
        <button v-for="(_, w) in EDGE_WIDTHS" :key="w" type="button" :class="chip" :aria-pressed="cue.width === w" @click="change({ width: w })">{{ w }}</button>
      </div>
      <label v-if="has('turns')" :class="row">
        Turns (less than 0: the other way)
        <input data-testid="cue-turns" type="number" min="-20" max="20" step="0.25" :value="cue.turns" :class="[field, 'w-16']" @change="change({ turns: number($event) })" />
      </label>
      <div v-if="has('dx')" class="grid grid-cols-2 gap-2">
        <label class="flex flex-col gap-0.5">
          Right by (px)
          <input data-testid="cue-dx" type="number" step="10" :value="cue.dx" :class="field" @change="change({ dx: number($event) })" />
        </label>
        <label class="flex flex-col gap-0.5">
          Down by (px)
          <input data-testid="cue-dy" type="number" step="10" :value="cue.dy" :class="field" @change="change({ dy: number($event) })" />
        </label>
      </div>
      <label v-if="has('dim')" :class="row">
        The rest stays
        <input type="range" min="0" max="0.9" step="0.05" :value="cue.dim" class="flex-1" @change="change({ dim: number($event) })" />
        <span class="w-8 text-right tabular-nums">{{ Math.round((cue.dim ?? 0) * 100) }}%</span>
      </label>

      <h3 :class="heading">Motion curve</h3>
      <CurveEditor :model-value="cue.easing" @update:model-value="change({ easing: $event })" />

      <div class="mt-auto flex gap-1 pt-2">
        <button type="button" :class="[chip, 'flex items-center gap-1']" title="Duplicate (Ctrl D)" @click="duplicate"><Copy class="size-3" />Duplicate</button>
        <button type="button" data-testid="cue-delete" :class="[chip, 'flex items-center gap-1 text-destructive']" title="Delete (Delete)" @click="remove"><Trash2 class="size-3" />Delete</button>
      </div>
    </div>

    <div v-else-if="pause" role="tabpanel" data-testid="pause-settings" class="flex flex-1 flex-col gap-2 p-2">
      <p class="text-muted-foreground">Stepping through, playback waits here until the next click, Space or →.</p>
      <label class="flex items-start gap-1.5">
        <input data-testid="pause-loop" type="checkbox" class="mt-0.5" :checked="!!pause.loop" @change="changePause({ loop: ($event.target as HTMLInputElement).checked || undefined })" />
        <span>Loop the Step before it while waiting: it plays over and over until the next click.</span>
      </label>
      <button type="button" :class="[chip, 'mt-auto flex items-center gap-1 self-start text-destructive']" @click="remove"><Trash2 class="size-3" />Delete</button>
    </div>
  </aside>
</template>
