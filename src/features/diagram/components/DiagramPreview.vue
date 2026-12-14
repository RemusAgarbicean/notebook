<script setup lang="ts">
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '../diagram.css'
import { VueFlow } from '@vue-flow/core'
import { Pause, Play, StepForward } from 'lucide-vue-next'
import { computed } from 'vue'
import { getRecord } from '@/core/records'
import { parseAnimation, resolve } from '@/features/diagram/model/animation'
import { DIVIDER_TYPE, parseCanvas } from '@/features/diagram/model/canvas'
import { prefersReducedMotion, provideAnimationLook, usePlayer } from '@/features/diagram/composables/animation-player'
import { edgeTypes, nodeTypes } from './flow-types'
import AnimationCaptions from './AnimationCaptions.vue'

// A Diagram drawn as a picture on another Record's page: fitted to its box, nothing to select, drag or edit.
// One with an Animation shows as stored until Play; then it plays, and stays at the end.
// The look comes from diagram.css, through the `diagram-canvas` class.
const props = defineProps<{ id: number; /** Unique on the page, so two previews never share a Vue Flow store. */ flowId: string }>()

const canvas = computed(() => parseCanvas(getRecord('diagram', props.id)?.canvas as string | null))
const schedule = computed(() => {
  const { nodes, edges, animation } = canvas.value
  const ids = { node: new Set(nodes.map((n) => n.id)), edge: new Set(edges.map((e) => e.id)) }
  const dividers = new Set(nodes.filter((n) => n.type === DIVIDER_TYPE).map((n) => n.id))
  return resolve(parseAnimation(animation, (id) => dividers.has(id)), (t) => ids[t.kind as 'node' | 'edge'].has(t.id), { reduced: prefersReducedMotion() })
})
const player = usePlayer(schedule)
provideAnimationLook(player.frame, computed(() => schedule.value.styles))
const animated = computed(() => schedule.value.timings.length > 0)
const stepped = computed(() => schedule.value.pauses.length > 0)
const button = 'flex size-6 items-center justify-center rounded-md hover:bg-accent [&>svg]:size-3.5'
</script>

<template>
  <div class="diagram-canvas relative h-full">
    <VueFlow
      :id="flowId"
      :nodes="canvas.nodes"
      :edges="canvas.edges"
      :node-types="nodeTypes"
      :edge-types="edgeTypes"
      :nodes-draggable="false"
      :nodes-connectable="false"
      :elements-selectable="false"
      :pan-on-drag="false"
      :zoom-on-scroll="false"
      :zoom-on-pinch="false"
      :zoom-on-double-click="false"
      :prevent-scrolling="false"
      :min-zoom="0.1"
      :max-zoom="1"
      fit-view-on-init
      class="h-full"
    />
    <AnimationCaptions />
    <!-- @click.stop: the picture around this opens the Diagram on a click; these buttons only play it. -->
    <div v-if="animated" role="toolbar" aria-label="Animation" class="absolute right-1 bottom-1 z-10 flex rounded-md border bg-popover shadow-sm" @click.stop>
      <button
        type="button"
        :class="button"
        :aria-label="player.playing.value ? 'Pause' : 'Play'"
        :title="player.playing.value ? 'Pause' : 'Play the Animation'"
        @click="player.playing.value ? player.pause() : player.play()"
      >
        <component :is="player.playing.value ? Pause : Play" />
      </button>
      <button v-if="stepped" type="button" :class="button" aria-label="Next step" title="Next step: play on to the next Pause" @click="player.next()">
        <StepForward />
      </button>
    </div>
  </div>
</template>
