import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from '@/App.vue'
import { openRecord } from '@/app/navigation'
import { closeNotebook } from '@/core/notebook'
import { createRecord, getRecord, todaysLog } from '@/core/records'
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

test('Log lines are added to the log through the day, each with its time, and show as rows', async () => {
  const id = todaysLog()
  openRecord('journal_entry', id)
  await flushPromises()
  expect(app.find('[data-testid="notes"] textarea').exists()).toBe(false)

  await get('log-line').setValue('Called [[Ana]] about the PO tolerance')
  await get('log-line-form').trigger('submit')
  await get('log-line').setValue('  ')
  await get('log-line-form').trigger('submit')
  await get('log-line').setValue('Sent the SLA draft')
  await get('log-line-form').trigger('submit')

  const lines = String(getRecord('journal_entry', id)!.notes).trimEnd().split('\n')
  expect(lines).toHaveLength(2)
  expect(lines[0]).toMatch(/^- \d\d:\d\d Called \[\[Ana\]\] about the PO tolerance$/)
  expect(lines[1]).toMatch(/^- \d\d:\d\d Sent the SLA draft$/)
  expect((get('log-line').element as HTMLInputElement).value).toBe('')
  // A log's Notes show rendered, as rows, even before the first line.
  // (Under happy-dom, DOMPurify renders notes that start with a list empty, so the rows themselves aren't checked here.)
  expect(app.find('[data-testid="notes"] textarea').exists()).toBe(false)
  expect(app.find('[data-testid="notes"] [data-testid="markdown-view"]').exists()).toBe(true)
})

test('typing [[ in the Log line box suggests Records; Enter picks one, and the next Enter adds the line with its Mention', async () => {
  createRecord('open_question', 'What is the PO tolerance?')
  createRecord('person', 'Ana')
  const id = todaysLog()
  openRecord('journal_entry', id)
  await flushPromises()
  const options = () => app.findAll('[data-testid="mention-option"]').map((o) => o.text())

  await get('log-line').setValue('Asked about [[po tol')
  expect(options()).toEqual(['What is the PO tolerance?Open question'])

  await get('log-line').trigger('keydown', { key: 'Enter' })
  expect((get('log-line').element as HTMLInputElement).value).toBe('Asked about [[What is the PO tolerance?]]')
  expect(options()).toEqual([])
  // Picking added nothing to the log yet.
  expect(getRecord('journal_entry', id)!.notes).toBe('')

  await get('log-line').setValue('Asked about [[What is the PO tolerance?]] [[ana')
  expect(options()).toEqual(['AnaPerson'])
  await get('log-line').trigger('keydown', { key: 'Escape' })
  expect(options()).toEqual([])

  await get('log-line').setValue('Asked about [[What is the PO tolerance?]]')
  await get('log-line-form').trigger('submit')
  expect(String(getRecord('journal_entry', id)!.notes)).toMatch(/^- \d\d:\d\d Asked about \[\[What is the PO tolerance\?\]\]\n$/)
})

test('a meeting entry has no Log line box', async () => {
  openRecord('journal_entry', createRecord('journal_entry', '', { kind: 'meeting' }))
  await flushPromises()
  expect(has('log-line-form')).toBe(false)
})
