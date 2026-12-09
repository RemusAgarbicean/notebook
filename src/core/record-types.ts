import {
  Bookmark,
  CaseUpper,
  ClipboardList,
  CircleQuestionMark,
  Code,
  FolderKanban,
  Lightbulb,
  Network,
  NotebookPen,
  Server,
  SquareCheck,
  User,
  Users,
  Workflow,
} from 'lucide-vue-next'
import type { Component } from 'vue'

// The one place that knows the Record types: table name, sidebar label, icon.
export const RECORD_TYPES = [
  { type: 'system', label: 'Systems', icon: Server },
  { type: 'acronym', label: 'Acronyms', icon: CaseUpper },
  { type: 'person', label: 'People', icon: User },
  { type: 'team', label: 'Teams', icon: Users },
  { type: 'process', label: 'Processes', icon: Workflow },
  { type: 'concept', label: 'Concepts', icon: Lightbulb },
  { type: 'snippet', label: 'Snippets', icon: Code },
  { type: 'project', label: 'Projects', icon: FolderKanban },
  { type: 'questionnaire', label: 'Questionnaires', icon: ClipboardList },
  { type: 'diagram', label: 'Diagrams', icon: Network },
  { type: 'bookmark', label: 'Bookmarks', icon: Bookmark },
  { type: 'open_question', label: 'Open questions', icon: CircleQuestionMark },
  { type: 'task', label: 'Tasks', icon: SquareCheck },
  { type: 'journal_entry', label: 'Journal', icon: NotebookPen },
] as const satisfies readonly { type: string; label: string; icon: Component }[]

export type RecordType = (typeof RECORD_TYPES)[number]['type']

/** A type's Records as a plural: the sidebar label, except that the Journal's are Journal entries. */
export const recordsName = (type: RecordType) => (type === 'journal_entry' ? 'Journal entries' : recordType(type).label)

export const recordType = (type: RecordType) => RECORD_TYPES.find((t) => t.type === type)!
