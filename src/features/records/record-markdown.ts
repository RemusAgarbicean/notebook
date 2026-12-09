import { portableImages } from '@/features/editor/images'
import { itemsMarkdown } from '@/features/questionnaires/questionnaire-export'
import { listItems } from '@/features/questionnaires/questionnaires'
import { RECORD_FIELDS } from '@/core/record-fields'
import type { RecordType } from '@/core/record-types'
import { getRecord, recordTags } from '@/core/records'
import { slotsOf } from '@/core/relation-slots'
import { groupRelations, isProjectTask, recordRelations, slotRecords } from '@/core/relations'

/** Code as a fenced block; the fence is longer than any run of backticks inside. */
function fence(code: string, language: string) {
  const ticks = '`'.repeat(Math.max(3, ...(code.match(/`+/g) ?? []).map((run) => run.length + 1)))
  return `${ticks}${language.toLowerCase()}\n${code.replace(/\n$/, '')}\n${ticks}`
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * A Record as portable markdown, for pasting into a mail or a chat: the title
 * as a heading, then its fields, Tags and Relations (by title) as a short list,
 * then its notes. Mentions stay as written; an Image, which only the Notebook
 * can show, becomes `[image: alt]`.
 */
export function recordMarkdown(type: RecordType, id: number): string {
  const record = getRecord(type, id)
  if (!record) return ''
  const { singular, fields } = RECORD_FIELDS[type]
  const facts: [string, string][] = [['Type', singular]]
  for (const f of fields) {
    const value = record[f.name]
    if (f.kind === 'checkbox') facts.push([f.label, value ? 'Yes' : 'No'])
    else if (f.kind !== 'hidden' && f.kind !== 'markdown' && f.kind !== 'code' && value) facts.push([f.label, String(value)])
  }
  const titles = (records: { title: string }[]) => records.map((r) => r.title).join(', ')
  const tags = recordTags(type, id).map((t) => t.name)
  if (tags.length) facts.push(['Tags', tags.join(', ')])
  for (const slot of slotsOf(type)) {
    const inSlot = slotRecords(slot, id)
    if (inSlot.length) facts.push([slot.name, titles(inSlot)])
  }
  for (const g of groupRelations({ type, id })) facts.push([capital(g.reading), titles(g.entries.map((e) => e.other))])

  const parts = [`# ${record.title}`, facts.map(([label, value]) => `- **${label}:** ${value}`).join('\n')]
  // A Project's Tasks are a checklist on its page, and here.
  const tasks = type === 'project' ? recordRelations({ type, id }).filter(isProjectTask) : []
  if (tasks.length)
    parts.push(
      '## Tasks',
      tasks.map((t) => `- [${getRecord('task', t.other.id)?.done ? 'x' : ' '}] ${t.other.title}`).join('\n'),
    )
  // A Questionnaire's Items with their answers, as its answered Markdown export writes them.
  const items = type === 'questionnaire' ? itemsMarkdown(listItems(id), { answers: true, level: 3 }) : ''
  if (items) parts.push('## Items', items)
  // Notes need a heading of their own only next to another text, e.g. an Open question's answer.
  const texts = fields.filter((f) => (f.kind === 'markdown' || f.kind === 'code') && String(record[f.name] ?? '').trim())
  for (const f of texts) {
    const text = String(record[f.name])
    parts.push(`## ${f.label}`, f.kind === 'code' ? fence(text, String(record.language ?? '')) : text.trim())
  }
  if (record.notes.trim()) parts.push(...(texts.length || tasks.length || items ? ['## Notes'] : []), record.notes.trim())
  return portableImages(parts.join('\n\n')) + '\n'
}
