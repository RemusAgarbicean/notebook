<script setup lang="ts">
import Modal from '@/components/ui/Modal.vue'
import { History } from 'lucide-vue-next'
import { useEventListener } from '@vueuse/core'
import { computed, ref } from 'vue'
import { vFocus } from '@/components/ui/dialog'
import { formatSize } from '@/core/backups'
import { imageTotals } from '@/features/editor/images'
import { listBackups, restoreBackup, takeBackup, type BackupFile } from '@/core/notebook'
import { manualSave } from '@/app/save-status'

// The sidebar's "Backups" button and the screen it opens: the Backups in the folder, Restore and Back up now.
const open = ref(false)
const backups = ref<BackupFile[]>([])
const pending = ref<BackupFile | null>(null)
const error = ref('')
const busy = ref(false)

// Runs one action at a time and shows why it failed. True when it worked.
async function attempt(action: () => Promise<unknown>) {
  error.value = ''
  busy.value = true
  try {
    await action()
    return true
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
    return false
  } finally {
    busy.value = false
  }
}

// A restore replaces the database: nothing may be typed, opened or closed until it is through.
useEventListener(
  window,
  'keydown',
  (e) => {
    if (!busy.value) return
    e.stopImmediatePropagation()
    e.preventDefault()
  },
  { capture: true },
)
const close = () => busy.value || (open.value = false)

const refresh = () => attempt(async () => (backups.value = await listBackups()))

function show() {
  open.value = true
  pending.value = null
  backups.value = []
  return refresh()
}

async function backUpNow() {
  if (await attempt(() => takeBackup('manual'))) await refresh()
}

async function restore() {
  const { name } = pending.value!
  pending.value = null
  if (await attempt(() => restoreBackup(name))) open.value = false
  // A failed attempt may still have added the Backup of the current state, or found a file gone.
  else backups.value = await listBackups().catch(() => backups.value)
}

const images = computed(imageTotals)

const when = (b: BackupFile) => (b.time ? `${b.date} ${b.time}` : b.date)
const button = 'h-7 shrink-0 rounded-md border px-3 font-medium hover:bg-accent disabled:pointer-events-none disabled:opacity-50'
</script>

<template>
  <button
    type="button"
    data-testid="open-backups"
    class="mb-1 flex h-7 w-full items-center gap-2 rounded-md px-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
    @click="show"
  >
    <History class="size-4" />
    Backups
  </button>

  <Modal
    v-if="open"
    title="Backups"
    data-testid="backups-dialog"
    close-testid="close-backups"
    focus-close
    @close="close"
  >

    <p v-if="manualSave" class="text-muted-foreground">
      This Notebook is saved by download, so there is no backups folder. Every notebook.sqlite you downloaded is a
      Backup: to go back to one, open that file from the start screen.
    </p>
    <template v-else>
      <p class="text-muted-foreground">
        Copies of the Notebook kept in the folder's backups: one per day, and one before each import, upgrade and
        restore. Restoring one replaces everything in the Notebook with what the Backup holds.
      </p>

      <table v-if="backups.length" class="w-full">
        <thead class="text-left text-xs text-muted-foreground">
          <tr>
            <th class="font-medium">Date</th>
            <th class="font-medium">Time</th>
            <th class="font-medium">Kind</th>
            <th class="px-2 text-right font-medium">Size</th>
            <th><span class="sr-only">Restore</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in backups" :key="b.name" data-testid="backup-row" :title="b.name" class="border-t">
            <td class="py-1 pr-2 tabular-nums">{{ b.date }}</td>
            <td class="py-1 pr-2 tabular-nums">{{ b.time }}</td>
            <td class="py-1 pr-2">{{ b.kind }}</td>
            <td class="px-2 py-1 text-right tabular-nums">{{ formatSize(b.size) }}</td>
            <td class="py-1 text-right">
              <button
                type="button"
                data-testid="restore-backup"
                :disabled="busy"
                :aria-label="`Restore the Backup of ${when(b)}`"
                :class="button"
                @click="pending = b"
              >
                Restore
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-else-if="!busy" class="text-muted-foreground">No Backups yet.</p>

      <div
        v-if="pending"
        data-testid="confirm-restore"
        role="alertdialog"
        aria-labelledby="confirm-restore-title"
        class="flex flex-col gap-2 rounded-md border border-destructive/50 p-3"
      >
        <p id="confirm-restore-title" class="font-medium">
          Restore the Backup of {{ when(pending) }} ({{ pending.kind }})?
        </p>
        <p class="text-muted-foreground">
          Everything in the Notebook is replaced with what this Backup holds. The Notebook as it is now is backed up
          first, so this can be undone from this screen.
        </p>
        <div class="flex justify-end gap-2">
          <button v-focus type="button" :class="button" @click="pending = null">Cancel</button>
          <button
            type="button"
            data-testid="confirm-restore-yes"
            class="h-7 rounded-md bg-red-600 px-3 font-medium text-white hover:bg-red-700"
            @click="restore"
          >
            Restore
          </button>
        </div>
      </div>
    </template>

    <p v-if="error" role="alert" class="text-destructive">{{ error }}</p>

    <!-- Every save writes the whole file, Images included: here the user sees them grow. -->
    <p data-testid="image-totals" class="text-xs text-muted-foreground">
      <template v-if="images.count">
        The Notebook holds {{ images.count }} {{ images.count > 1 ? 'Images' : 'Image' }}, {{ formatSize(images.bytes) }}
        of its file.
      </template>
      <template v-else>The Notebook holds no Images.</template>
    </p>

    <footer v-if="!manualSave" class="flex justify-end border-t pt-3">
      <button type="button" data-testid="backup-now" :disabled="busy" :class="button" @click="backUpNow">
        Back up now
      </button>
    </footer>
  </Modal>
</template>
