import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from '@/App.vue'
import { mentionedIn } from '@/features/editor/mentions'
import { openRecord } from '@/app/navigation'
import { closeNotebook } from '@/core/notebook'
import { createRecord, getRecord, listRecords, type RecordRef } from '@/core/records'
import { LABEL, slotsOf } from '@/core/relation-slots'
import { addToSlot, slotRecords } from '@/core/relations'
import { lastDeleted } from '@/core/undo-delete'
import { memoryFolder, memoryStorage } from '@/core/storage-memory'

let app: VueWrapper
beforeEach(async () => {
  closeNotebook()
  const folder = memoryFolder()
  app = mount(App, { props: { storage: memoryStorage(async () => folder) }, attachTo: document.body })
  await flushPromises()
  await app.findAll('button').find((b) => b.text() === 'Create new Notebook')!.trigger('click')
  await expect.poll(() => app.find('[data-testid="sidebar"]').exists()).toBe(true)
})
afterEach(() => app.unmount())

const get = (id: string) => app.get(`[data-testid="${id}"]`)
const has = (id: string) => app.find(`[data-testid="${id}"]`).exists()
const slot = (type: 'journal_entry' | 'open_question', labelId: number) => slotsOf(type).find((s) => s.labelId === labelId)!
const person = (title: string): RecordRef => ({ type: 'person', id: createRecord('person', title) })
const notes = (ref: RecordRef) => String(getRecord(ref.type, ref.id)!.notes)
const line = (text: string) => app.findAll('.promotable').find((l) => l.text().startsWith(text))!

// Under happy-dom, DOMPurify drops a paragraph's <p>, which the read view's units need, so test notes use headings and lists only.
async function meeting(lines: string[], attendees: RecordRef[]): Promise<RecordRef> {
  const ref: RecordRef = { type: 'journal_entry', id: createRecord('journal_entry', 'Coupa sync', { kind: 'meeting', notes: lines.join('\n') }) }
  for (const a of attendees) addToSlot(slot('journal_entry', LABEL.attended), ref.id, a)
  openRecord(ref.type, ref.id)
  await flushPromises()
  return ref
}

test('a line becomes an Open question to ask the Attendee it names, and keeps its wording with the Mention added', async () => {
  const ana = person('Ana')
  const ben = person('Ben')
  const entry = await meeting(['## Notes', '', '- [[Ana]] to confirm the PO tolerance', '- [ ] book the follow-up'], [ana, ben])

  // Headings show no buttons; list lines do.
  expect(app.findAll('.promotable').map((l) => l.text())).toEqual(['Ana to confirm the PO tolerance', 'book the follow-up'])
  await line('Ana to confirm').trigger('mouseover')
  await get('promote-question').trigger('click')

  expect((get('promote-title').element as HTMLInputElement).value).toBe('Ana to confirm the PO tolerance')
  expect(app.findAll('[data-testid="promote-ask"]').map((b) => [b.text(), b.attributes('aria-pressed')])).toEqual([
    ['Ana', 'true'],
    ['Ben', 'false'],
  ])
  await get('promote-title').setValue('What is the PO tolerance?')
  await get('promote-form').trigger('submit')

  const [question] = listRecords('open_question')
  const ref: RecordRef = { type: 'open_question', id: question.id }
  expect(question.title).toBe('What is the PO tolerance?')
  expect(notes(ref)).toBe('- [[Ana]] to confirm the PO tolerance')
  expect(slotRecords(slot('open_question', LABEL.askAbout), ref.id).map((p) => p.title)).toEqual(['Ana'])
  expect(notes(entry).split('\n')[2]).toBe('- [[Ana]] to confirm the PO tolerance → [[What is the PO tolerance?]]')
  expect(mentionedIn(ref).map((r) => r.title)).toEqual(['Coupa sync'])
  expect(get('promote-done').text()).toContain('Open question “What is the PO tolerance?” created')
  // A promoted line can't be promoted again.
  expect(app.findAll('.promotable').map((l) => l.text())).toEqual(['book the follow-up'])
})

test('a checklist line becomes a Task with a Due date, from the keyboard, and loses its box', async () => {
  const entry = await meeting(['## Actions', '', '- [ ] book the follow-up'], [])
  const el = line('book the follow-up')
  ;(el.element as HTMLElement).focus()
  await el.trigger('keydown', { key: 't' })

  expect((get('promote-title').element as HTMLInputElement).value).toBe('book the follow-up')
  await get('promote-due').setValue('2026-12-11')
  await get('promote-form').trigger('submit')

  const [task] = listRecords('task')
  expect(getRecord('task', task.id)).toMatchObject({ title: 'book the follow-up', due: '2026-12-11', done: 0 })
  expect(notes(entry)).toBe('## Actions\n\n- book the follow-up → [[book the follow-up]]')
})

test('Undo takes the Record back without a Deleted notice, and the line reads as it did', async () => {
  const entry = await meeting(['## Actions', '', '- [ ] book the follow-up', '- send the minutes'], [])
  await line('book the follow-up').trigger('mouseover')
  await get('promote-task').trigger('click')
  await get('promote-form').trigger('submit')
  expect(listRecords('task')).toHaveLength(1)

  await get('promote-undo').trigger('click')

  expect(listRecords('task')).toEqual([])
  expect(notes(entry)).toBe('## Actions\n\n- [ ] book the follow-up\n- send the minutes')
  expect(lastDeleted()).toBeNull()
  expect(has('promote-done')).toBe(false)
})

test('Cancel and Esc close the form and create nothing; other types have no buttons', async () => {
  await meeting(['## Actions', '', '- send the minutes'], [])
  await line('send the minutes').trigger('mouseover')
  await get('promote-task').trigger('click')
  await get('promote-cancel').trigger('click')
  expect(has('promote-form')).toBe(false)
  await line('send the minutes').trigger('mouseover')
  await get('promote-question').trigger('click')
  await get('promote-form').trigger('keydown', { key: 'Escape' })
  expect(has('promote-form')).toBe(false)
  expect(listRecords('task')).toEqual([])
  expect(listRecords('open_question')).toEqual([])

  openRecord('system', createRecord('system', 'Coupa', { notes: '## Notes\n\n- a line' }))
  await flushPromises()
  expect(app.findAll('.promotable')).toEqual([])
})
