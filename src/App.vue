<script setup lang="ts">
import { House, Search, Tag } from 'lucide-vue-next'
import { computed } from 'vue'
import BackupsDialog from '@/features/records/BackupsDialog.vue'
import CommandPalette from '@/app/CommandPalette.vue'
import { fullScreen } from '@/features/diagram/composables/full-screen'
import { useHistory } from '@/composables/history'
import Home from '@/features/home/Home.vue'
import LabelsSettings from '@/app/LabelsSettings.vue'
import { current, list } from '@/app/navigation'
import { db } from '@/core/notebook'
import NotebookSwitcher from '@/app/NotebookSwitcher.vue'
import { paletteOpen } from '@/app/palette'
import { shortcut } from '@/lib/platform'
import RecordList from '@/features/records/RecordList.vue'
import RecordPage from '@/features/records/RecordPage.vue'
import { RECORD_TYPES } from '@/core/record-types'
import { listTags, recordCounts } from '@/core/records'
import DownloadNotebook from '@/app/DownloadNotebook.vue'
import { saveStatusLabel } from '@/app/save-status'
import StartScreen from '@/app/StartScreen.vue'
import { notebookGeneration } from '@/app/switch-notebook'
import type { NotebookStorage } from '@/core/storage'
import { downloadStorage } from '@/core/storage-download'
import { fsaStorage } from '@/core/storage-fsa'
import OtherTabScreen from '@/app/OtherTabScreen.vue'
import QuestionBankDialog from '@/features/questionnaires/QuestionBankDialog.vue'
import SaveGuards from '@/app/SaveGuards.vue'
import Shortcuts from '@/app/Shortcuts.vue'
import { tabLock } from '@/app/tab-lock'
import TemplatesDialog from '@/app/TemplatesDialog.vue'
import ThemeSwitch from '@/app/ThemeSwitch.vue'
import UndoDelete from '@/features/records/UndoDelete.vue'

// A prop so tests can swap the storage. Brave ships without the folder picker.
const { storage = window.showDirectoryPicker ? fsaStorage : downloadStorage } = defineProps<{
  storage?: NotebookStorage
}>()

const tags = computed(() => (db.value ? listTags() : []))
const counts = computed<Partial<ReturnType<typeof recordCounts>>>(() => (db.value ? recordCounts() : {}))
const count = 'ml-auto pl-2 text-xs font-normal text-muted-foreground tabular-nums'

// Choosing something in the sidebar changes the list and closes the open page.
function show(target: typeof list.value) {
  list.value = target
  current.value = null
}
useHistory()

const item =
  'flex h-8 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium [&>svg]:size-4 [&>svg]:shrink-0'
</script>

<template>
  <OtherTabScreen v-if="tabLock.blocked.value" />
  <StartScreen v-else-if="!db" :storage="storage" />
  <!-- Keyed: what was open in the last Notebook (dialogs, menus) does not carry over to the next. -->
  <div v-else :key="notebookGeneration" class="flex h-screen">
    <SaveGuards />
    <CommandPalette />
    <UndoDelete />
    <aside
      data-testid="sidebar"
      class="flex w-56 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      <NotebookSwitcher :storage="storage" />

      <nav class="flex-1 overflow-y-auto px-2 pb-2">
        <button
          type="button"
          data-testid="search"
          class="mb-2 flex h-8 w-full items-center gap-2 rounded-md border border-sidebar-border bg-background px-2 text-muted-foreground"
          @click="paletteOpen = true"
        >
          <Search class="size-4" />
          <span class="flex-1 text-left">Search</span>
          <kbd class="rounded border px-1 font-sans text-xs">{{ shortcut('K') }}</kbd>
        </button>

        <button
          type="button"
          :class="item"
          :aria-current="list === 'home' ? 'page' : undefined"
          @click="show('home')"
        >
          <House />
          Home
        </button>

        <h2 class="px-2 pt-4 pb-1 text-xs font-medium text-muted-foreground">Records</h2>
        <button
          v-for="t in RECORD_TYPES"
          :key="t.type"
          type="button"
          data-testid="record-type"
          :class="item"
          :aria-current="list === t.type ? 'page' : undefined"
          @click="show(t.type)"
        >
          <component :is="t.icon" />
          {{ t.label }}
          <span v-if="counts[t.type]" data-testid="count" :class="count">{{ counts[t.type] }}</span>
        </button>

        <h2 class="px-2 pt-4 pb-1 text-xs font-medium text-muted-foreground">Tags</h2>
        <button
          v-for="t in tags"
          :key="t.id"
          type="button"
          data-testid="tag"
          :class="item"
          :aria-current="typeof list === 'object' && list.tag === t.id ? 'page' : undefined"
          @click="show({ tag: t.id })"
        >
          <Tag />
          <span class="truncate">{{ t.name }}</span>
          <span data-testid="count" :class="count">{{ t.count }}</span>
        </button>
        <p v-if="!tags.length" class="px-2 text-muted-foreground">No Tags yet</p>
      </nav>

      <footer class="border-t border-sidebar-border px-2 py-2 text-xs text-muted-foreground">
        <LabelsSettings />
        <BackupsDialog />
        <QuestionBankDialog />
        <TemplatesDialog />
        <Shortcuts />
        <ThemeSwitch />
        <div data-testid="save-status" role="status" class="px-2 pt-2">
          {{ saveStatusLabel }}
        </div>
        <DownloadNotebook />
      </footer>
    </aside>

    <!-- Home takes the place of both the list and the page column. -->
    <Home v-if="list === 'home'" />
    <template v-else>
      <RecordList v-if="!fullScreen" />

      <main data-testid="page-column" class="flex-1 overflow-y-auto">
        <RecordPage v-if="current" :key="`${current.type}:${current.id}`" :type="current.type" :id="current.id" />
        <p v-else class="p-4 text-muted-foreground">Select a Record to see its page.</p>
      </main>
    </template>
  </div>
</template>
