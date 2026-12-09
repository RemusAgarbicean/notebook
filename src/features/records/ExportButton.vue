<script setup lang="ts">
import Button from '@/components/ui/Button.vue'
import { Download } from 'lucide-vue-next'
import { exportCsv, exportFileName } from '@/lib/csv-export'
import { recordsName, type RecordType } from '@/core/record-types'
import { download } from '@/core/storage-download'

// The list's Export button: every Record of the type as a .csv file the Import reads back.
const props = defineProps<{ type: RecordType }>()
const save = () => download(new TextEncoder().encode(exportCsv(props.type)), exportFileName(props.type))
</script>

<template>
  <Button
    variant="icon"
    data-testid="export-csv"
    :aria-label="`Export ${recordsName(type)}`"
    :title="`Export all ${recordsName(type)} to a .csv file: the whole list, not only the rows the filter shows`"
    @click="save"
  >
    <Download class="size-3.5" />
  </Button>
</template>
