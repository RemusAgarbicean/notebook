import type { Component } from 'vue'
import AnswerFlow from '@/features/questionnaires/AnswerFlow.vue'
import AttachedDiagrams from '@/features/relations/AttachedDiagrams.vue'
import AttachedSnippets from '@/features/relations/AttachedSnippets.vue'
import LogLines from '@/features/journal/LogLines.vue'
import { inDiagrams } from '@/features/diagram/model/links'
import { mentionedIn } from '@/features/editor/mentions'
import ProjectTasks from '@/features/tasks/ProjectTasks.vue'
import RecordLinks from './RecordLinks.vue'
import type { RecordType } from '@/core/record-types'
import QuestionnaireItems from '@/features/questionnaires/QuestionnaireItems.vue'
import { RELATION_SLOTS } from '@/core/relation-slots'
import { projectQuestionnaires } from '@/core/relations'
import RelationSlots from '@/features/relations/RelationSlots.vue'
import RelationsSection from '@/features/relations/RelationsSection.vue'

/**
 * A part of the Record page added by a feature. The component gets the props
 * `type`, `id` and `record`. `fields` sections sit with the fixed fields
 * (Relation slots); `main` sections take the page's width between the fields and
 * the notes (a Questionnaire's Items); `below` sections follow the notes (Relations, Mentioned in).
 */
export type PageSection = {
  slot: 'fields' | 'main' | 'below'
  /** Its name when the page is arranged; also the key its place is saved under, so it never changes. */
  name: string
  component: Component
  /** Only on these types' pages; on every page when left out. */
  types?: readonly RecordType[]
  /** Extra props for the component. */
  props?: Record<string, unknown>
}

// Shown in array order within each slot.
export const PAGE_SECTIONS: PageSection[] = [
  { slot: 'fields', name: 'Relation slots', component: RelationSlots, types: [...new Set(RELATION_SLOTS.map((s) => s.type))] },
  // Above the Notes it adds to; only a log entry shows it.
  { slot: 'main', name: 'Log lines', component: LogLines, types: ['journal_entry'] },
  // Pictures of the Diagrams in the Diagrams slot.
  { slot: 'main', name: 'Diagrams', component: AttachedDiagrams, types: ['concept', 'process', 'project'] },
  { slot: 'main', name: 'Snippets', component: AttachedSnippets, types: ['concept'] },
  // Its header holds Save Items as a set (SaveItemsAsSet.vue, from Q3).
  { slot: 'main', name: 'Items', component: QuestionnaireItems, types: ['questionnaire'] },
  // Right under the Answer, which follows the Notes.
  { slot: 'below', name: 'Answered by', component: AnswerFlow, types: ['open_question'] },
  { slot: 'below', name: 'Tasks', component: ProjectTasks, types: ['project'] },
  {
    slot: 'below',
    name: 'Questionnaires',
    component: RecordLinks,
    types: ['project'],
    props: { heading: 'Questionnaires', source: projectQuestionnaires, testId: 'project-questionnaire' },
  },
  { slot: 'below', name: 'Relations', component: RelationsSection },
  {
    slot: 'below',
    name: 'Mentioned in',
    component: RecordLinks,
    props: { heading: 'Mentioned in', source: mentionedIn, testId: 'mentioned-in' },
  },
  {
    slot: 'below',
    name: 'In Diagrams',
    component: RecordLinks,
    props: { heading: 'In Diagrams', source: inDiagrams, testId: 'in-diagrams' },
  },
]
