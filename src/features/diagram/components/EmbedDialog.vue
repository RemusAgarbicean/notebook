<script lang="ts">
import { ref } from 'vue'

// Kept between openings, for every Diagram: the last size chosen is likely the next one.
const size = ref({ width: 800, height: 500 })
</script>

<script setup lang="ts">
import { computed } from 'vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import { copyText } from '@/lib/clipboard'
import { iframeCode } from '@/features/diagram/model/embed'

// The Embed dialog: choose the iframe's size and copy the code that puts the Diagram, read-only, in another page.
const props = defineProps<{ title: string; /** The page the iframe carries (embedHtml). */ page: string }>()
const emit = defineEmits<{ copied: []; refused: []; cancel: [] }>()

const code = computed(() => iframeCode(props.title, props.page, size.value))
// A refused clipboard leaves the dialog open, so the code can still be selected and copied by hand.
async function copy() {
  if (await copyText(code.value)) emit('copied')
  else emit('refused')
}
</script>

<template>
  <ConfirmDialog data-testid="embed-dialog" title="Embed" confirm-label="Copy code" @confirm="copy" @cancel="emit('cancel')">
    <div class="flex gap-3">
      <label class="flex items-center gap-2">
        Width
        <input v-model.number="size.width" data-testid="embed-width" type="number" min="100" step="10" class="h-8 w-20 rounded-md border bg-background px-2" />
      </label>
      <label class="flex items-center gap-2">
        Height
        <input v-model.number="size.height" data-testid="embed-height" type="number" min="100" step="10" class="h-8 w-20 rounded-md border bg-background px-2" />
      </label>
      <span class="self-center text-muted-foreground">pixels</span>
    </div>
    <textarea
      data-testid="embed-code"
      aria-label="Embed code"
      readonly
      rows="5"
      :value="code"
      class="w-full resize-none rounded-md border bg-muted px-2 py-1 font-mono text-xs break-all"
      @focus="($event.target as HTMLTextAreaElement).select()"
    />
  </ConfirmDialog>
</template>
