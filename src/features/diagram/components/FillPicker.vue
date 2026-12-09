<script setup lang="ts">
import { Ban, Palette } from 'lucide-vue-next'
import { FILL_NAMES, fillHex, fillVars, type Fill } from '@/features/diagram/model/fills'

// No fill, the six palette fills, and any other color from the browser's color picker.
defineProps<{ disabled?: boolean; /** The fill shown now, for the color picker to start from. */ current?: unknown }>()
const emit = defineEmits<{ pick: [fill: Fill | null] }>()

const swatch = 'fill-swatch flex size-5 items-center justify-center rounded border disabled:opacity-40'
</script>

<template>
  <div class="flex items-center gap-1">
    <button type="button" aria-label="No fill" title="No fill" :class="swatch" :disabled="disabled" @click="emit('pick', null)">
      <Ban class="size-3 text-muted-foreground" />
    </button>
    <button
      v-for="name in FILL_NAMES"
      :key="name"
      type="button"
      :aria-label="`Fill ${name}`"
      :title="name"
      :class="swatch"
      :style="fillVars(name)"
      :disabled="disabled"
      @click="emit('pick', name)"
    />
    <!-- `change`, not `input`: the fill is set once the picker closes, so trying colors is not a run of undo steps. -->
    <!-- click.stop: a click that closed the menu around this would take the input away and leave the picker in a corner. -->
    <label title="Any color" @click.stop :class="[swatch, 'relative cursor-pointer focus-within:ring-2 focus-within:ring-ring', { 'pointer-events-none opacity-40': disabled }]">
      <Palette class="size-3 text-muted-foreground" />
      <input
        type="color"
        data-testid="fill-custom"
        aria-label="Fill any color"
        class="absolute inset-0 size-full cursor-pointer opacity-0"
        :value="fillHex(current)"
        :disabled="disabled"
        @change="emit('pick', ($event.target as HTMLInputElement).value as Fill)"
      />
    </label>
  </div>
</template>

<style>
.fill-swatch {
  background: var(--fill-light, transparent);
}
.dark .fill-swatch {
  background: var(--fill-dark, transparent);
}
</style>
