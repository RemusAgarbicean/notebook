<script setup lang="ts">
import Modal from '@/components/ui/Modal.vue'
import { Library } from 'lucide-vue-next'
import { ref } from 'vue'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import QuestionBankQuestions from './QuestionBankQuestions.vue'
import QuestionBankSets from './QuestionBankSets.vue'

// The sidebar's "Question bank" button and the dialog it opens: the Questions tab (the bank itself) and the
// Sets tab (the Question sets).
const open = ref(false)
const tab = ref<'questions' | 'sets'>('questions')
</script>

<template>
  <button
    type="button"
    data-testid="open-question-bank"
    class="mb-1 flex h-7 w-full items-center gap-2 rounded-md px-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
    @click="open = true"
  >
    <Library class="size-4" />
    Question bank
  </button>

  <Modal
    v-if="open"
    title="Question bank"
    data-testid="question-bank-dialog"
    close-testid="close-question-bank"
    focus-close
    class="h-full max-h-[48rem] max-w-2xl overflow-hidden"
    @close="open = false"
  >
    <template #header>
      <Tabs v-model="tab" data-testid="question-bank-tabs" aria-label="Show" class="flex-1">
        <TabsList class="h-7">
          <TabsTrigger value="questions" class="text-xs">Questions</TabsTrigger>
          <TabsTrigger value="sets" class="text-xs">Sets</TabsTrigger>
        </TabsList>
      </Tabs>
    </template>
    <QuestionBankQuestions v-if="tab === 'questions'" />
    <QuestionBankSets v-else />
  </Modal>
</template>
