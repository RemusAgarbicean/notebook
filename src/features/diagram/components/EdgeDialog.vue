<script setup lang="ts">
import { computed, reactive } from 'vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import { Palette } from 'lucide-vue-next'
import { edgeColor, EDGE_COLORS, type EdgeOptions } from '@/features/diagram/model/canvas'
import { isCustomColor, type CustomColor } from '@/features/diagram/model/fills'

// The Edge dialog: an Edge's label and how it is drawn. Works on a copy; Save hands it back.
export type EdgeDraft = { text: string } & EdgeOptions
const props = defineProps<{ edge: EdgeDraft }>()
const emit = defineEmits<{ save: [draft: EdgeDraft]; delete: []; cancel: [] }>()

const draft = reactive({ ...props.edge })

const CHOICES = [
  { key: 'arrow', name: 'Arrowhead', options: { none: 'None', end: 'At the end', both: 'Both ends' } },
  { key: 'line', name: 'Line', options: { solid: 'Solid', dashed: 'Dashed' } },
  { key: 'path', name: 'Path', options: { curved: 'Curved', straight: 'Straight', step: 'Stepped' } },
  { key: 'width', name: 'Thickness', options: { thin: 'Thin', medium: 'Medium', thick: 'Thick' } },
  { key: 'color', name: 'Color', options: { grey: 'Grey', red: 'Red', orange: 'Orange', green: 'Green', blue: 'Blue', purple: 'Purple' } },
] as const
const custom = computed(() => isCustomColor(draft.color))
const swatch = (value: string) => ({ background: EDGE_COLORS[value as keyof typeof EDGE_COLORS] })
</script>

<template>
  <ConfirmDialog data-testid="edge-label-dialog" title="Edge" confirm-label="Save" alternative-label="Delete" @confirm="emit('save', { ...draft })" @alternative="emit('delete')" @cancel="emit('cancel')">
    <input v-model="draft.text" data-testid="edge-label-input" aria-label="Edge label" placeholder="No label" class="h-8 w-full rounded-md border bg-background px-2" />
    <fieldset v-for="choice in CHOICES" :key="choice.key" class="flex items-center gap-2 text-xs">
      <legend class="float-left w-20 text-muted-foreground">{{ choice.name }}</legend>
      <span class="flex overflow-hidden rounded-md border">
        <label v-for="(text, value) in choice.options" :key="value" class="cursor-pointer">
          <input v-model="draft[choice.key]" type="radio" class="peer sr-only" :name="`edge-${choice.key}`" :value="value" />
          <span v-if="choice.key === 'color'" class="block px-1.5 py-1 peer-checked:bg-primary peer-focus-visible:underline" :title="text">
            <span class="block size-3.5 rounded-full" :style="swatch(value)" />
            <span class="sr-only">{{ text }}</span>
          </span>
          <span v-else class="block px-2 py-1 peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:underline">{{ text }}</span>
        </label>
        <!-- Any other color, from the browser's color picker; it starts from the color the Edge has now. -->
        <label v-if="choice.key === 'color'" title="Any color" class="relative block cursor-pointer px-1.5 py-1 focus-within:underline" :class="{ 'bg-primary': custom }">
          <span v-if="custom" class="block size-3.5 rounded-full" :style="{ background: draft.color }" />
          <Palette v-else class="size-3.5 text-muted-foreground" />
          <input
            type="color"
            data-testid="edge-color-custom"
            aria-label="Any color"
            class="absolute inset-0 size-full cursor-pointer opacity-0"
            :value="edgeColor(draft.color)"
            @input="draft.color = ($event.target as HTMLInputElement).value as CustomColor"
          />
        </label>
      </span>
    </fieldset>
  </ConfirmDialog>
</template>
