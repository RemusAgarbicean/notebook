<script setup lang="ts">
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '../diagram.css'
import { VueFlow, type Edge, type Node } from '@vue-flow/core'
import { useEventListener, useIdle } from '@vueuse/core'
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { resolve, type Animation } from '@/features/diagram/model/animation'
import { MAX_ZOOM, MIN_ZOOM } from '@/features/diagram/model/canvas'
import { prefersReducedMotion, provideAnimationLook, usePlayer } from '@/features/diagram/composables/animation-player'
import { edgeTypes, nodeTypes } from './flow-types'
import AnimationCaptions from './AnimationCaptions.vue'

// Presentation: the Diagram full screen and read-only, at the start of its Animation, stepped through with a click,
// Space or the arrow keys. Pan and zoom still work, to point at detail. Esc leaves.
const props = defineProps<{ title: string; canvas: { nodes: Node[]; edges: Edge[]; animation: Animation } }>()
const emit = defineEmits<{ close: [] }>()

const ids = { node: new Set(props.canvas.nodes.map((n) => n.id)), edge: new Set(props.canvas.edges.map((e) => e.id)) }
const schedule = computed(() => resolve(props.canvas.animation, (t) => ids[t.kind as 'node' | 'edge'].has(t.id), { reduced: prefersReducedMotion() }))
const player = usePlayer(schedule)
provideAnimationLook(player.frame, computed(() => schedule.value.styles))
player.mode.value = 'stepping'
const animated = computed(() => schedule.value.timings.length > 0)
// How many Steps have played: none at the start.
const stepText = computed(() => {
  const count = player.steps.value.length
  if (count < 2) return ''
  return player.time.value > 0 ? `Step ${player.step.value + 1} of ${count}` : `${count} steps`
})
const atEnd = computed(() => player.time.value >= schedule.value.total - 1e-6 && player.active.value)

const root = useTemplateRef('root')
let wentFullScreen = false
onMounted(async () => {
  if (animated.value) player.seek(0)
  root.value?.focus()
  try {
    if (root.value?.requestFullscreen && !document.fullscreenElement) {
      await root.value.requestFullscreen()
      wentFullScreen = true
    }
  } catch {
    // Not allowed here (a test, or a browser that refuses): it still covers the window.
  }
})
function close() {
  player.stop()
  emit('close')
}
onBeforeUnmount(() => {
  if (wentFullScreen && document.fullscreenElement) void document.exitFullscreen?.()
})
// The browser leaves full screen on Esc by itself; the Presentation goes with it.
useEventListener(document, 'fullscreenchange', () => wentFullScreen && !document.fullscreenElement && close())

function onKey(e: KeyboardEvent) {
  const action = {
    ' ': player.next,
    ArrowRight: player.next,
    PageDown: player.next,
    Enter: player.next,
    ArrowLeft: player.previous,
    PageUp: player.previous,
    Home: player.toStart,
    End: player.toEnd,
    Escape: close,
  }[e.key]
  if (!action || e.ctrlKey || e.metaKey || e.altKey) return
  e.preventDefault()
  e.stopPropagation()
  action()
}
// A click on the Diagram goes on; a drag pans, so only a click that did not move counts.
let down: { x: number; y: number } | null = null
const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY })
function onUp(e: PointerEvent) {
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4 && e.button === 0) player.next()
  down = null
}

// The controls fade away while nothing moves, and come back with the mouse.
const { idle } = useIdle(2500)
const tool = 'flex size-8 items-center justify-center rounded-md hover:bg-accent disabled:opacity-40 [&>svg]:size-4'
const flowId = `presentation-${Math.random().toString(36).slice(2)}`
</script>

<template>
  <Teleport to="body">
    <div
      ref="root"
      data-testid="diagram-presentation"
      role="dialog"
      aria-modal="true"
      :aria-label="`Presentation: ${title}`"
      tabindex="-1"
      class="diagram-canvas fixed inset-0 z-50 bg-background outline-none"
      @keydown="onKey"
    >
      <VueFlow
        :id="flowId"
        :nodes="canvas.nodes"
        :edges="canvas.edges"
        :node-types="nodeTypes"
        :edge-types="edgeTypes"
        :nodes-draggable="false"
        :nodes-connectable="false"
        :elements-selectable="false"
        :zoom-on-double-click="false"
        :min-zoom="MIN_ZOOM"
        :max-zoom="MAX_ZOOM"
        fit-view-on-init
        class="h-full"
        @pointerdown.capture="onDown"
        @pointerup.capture="onUp"
      />
      <AnimationCaptions lift />
      <p class="sr-only" aria-live="polite">{{ stepText }}</p>
      <div
        role="toolbar"
        aria-label="Presentation"
        class="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-lg border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md transition-opacity duration-500"
        :class="{ 'opacity-0 hover:opacity-100 focus-within:opacity-100': idle }"
      >
        <template v-if="animated">
          <button type="button" :class="tool" aria-label="Previous step" title="Previous step (←)" @click="player.previous()"><ChevronLeft /></button>
          <button
            type="button"
            :class="tool"
            :aria-label="player.playing.value ? 'Pause' : 'Play to the end'"
            :title="player.playing.value ? 'Pause' : 'Play to the end, without stopping at Pauses'"
            @click="player.playing.value ? player.pause() : ((player.mode.value = 'continuous'), player.play(), (player.mode.value = 'stepping'))"
          >
            <component :is="player.playing.value ? Pause : Play" />
          </button>
          <button type="button" :class="tool" aria-label="Next step" title="Next step (Space, →, click)" :disabled="atEnd" @click="player.next()"><ChevronRight /></button>
          <span data-testid="presentation-step" class="min-w-20 px-1 text-center tabular-nums text-muted-foreground">{{ stepText || (atEnd ? 'End' : '') }}</span>
        </template>
        <span class="max-w-64 truncate px-1 font-medium">{{ title }}</span>
        <button type="button" :class="tool" aria-label="Leave the Presentation" title="Leave (Esc)" @click="close"><X /></button>
      </div>
    </div>
  </Teleport>
</template>
