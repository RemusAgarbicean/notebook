<script setup lang="ts">
import { Palette } from 'lucide-vue-next'
import { EDGE_COLORS, edgeColor } from '@/features/diagram/model/canvas'
import type { LineOptions } from '@/features/diagram/model/divider'
import type { CustomColor } from '@/features/diagram/model/fills'

// How a Divider's line looks: its color (a palette color or any other), thickness and dashes. Says what was picked.
defineProps<{ current: LineOptions }>()
const emit = defineEmits<{ pick: [change: Partial<LineOptions>] }>()

const COLORS = Object.keys(EDGE_COLORS) as (keyof typeof EDGE_COLORS)[]
const WIDTHS = { thin: 'Thin', medium: 'Medium', thick: 'Thick' } as const
const LINES = { solid: 'Solid', dashed: 'Dashed' } as const
const chip = 'h-6 rounded-md border px-2 text-xs hover:bg-accent aria-pressed:bg-primary aria-pressed:text-primary-foreground'
</script>

<template>
  <div class="flex flex-col gap-1">
    <div class="flex items-center gap-1">
      <button
        v-for="c in COLORS"
        :key="c"
        type="button"
        :aria-label="`Line ${c}`"
        :title="c"
        :aria-pressed="current.color === c"
        class="size-5 rounded-full border aria-pressed:ring-2 aria-pressed:ring-ring"
        :style="{ background: EDGE_COLORS[c] }"
        @click="emit('pick', { color: c })"
      />
      <label title="Any color" class="relative flex size-5 cursor-pointer items-center justify-center rounded-full border focus-within:ring-2 focus-within:ring-ring">
        <Palette class="size-3 text-muted-foreground" />
        <input
          type="color"
          data-testid="line-custom"
          aria-label="Line any color"
          class="absolute inset-0 size-full cursor-pointer opacity-0"
          :value="edgeColor(current.color)"
          @change="emit('pick', { color: ($event.target as HTMLInputElement).value as CustomColor })"
        />
      </label>
    </div>
    <div class="flex gap-1">
      <button v-for="(name, w) in WIDTHS" :key="w" type="button" :title="`${name} line`" :aria-pressed="current.width === w" :class="chip" @click="emit('pick', { width: w })">
        {{ name }}
      </button>
    </div>
    <div class="flex gap-1">
      <button v-for="(name, l) in LINES" :key="l" type="button" :title="`${name} line`" :aria-pressed="current.line === l" :class="chip" @click="emit('pick', { line: l })">
        {{ name }}
      </button>
    </div>
  </div>
</template>
