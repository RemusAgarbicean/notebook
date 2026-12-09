import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from '@/App.vue'
import { openRecord } from '@/app/navigation'
import { closeNotebook, db, openNotebook } from '@/core/notebook'
import { createRecord } from '@/core/records'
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
const order = () => app.findAll('[data-testid="page-block"]').map((b) => b.attributes('data-block'))
const block = (key: string) => app.get(`[data-block="${key}"]`)
async function open(type: 'open_question', title: string) {
  openRecord(type, createRecord(type, title))
  await flushPromises()
}

test('Arrange moves the Answer above the Notes, for every Open question, and the Notebook keeps it', async () => {
  await open('open_question', 'Who signs off?')
  expect(order()).toEqual(['fields', 'notes', 'field:answer', 'section:Answered by', 'section:Relations', 'section:Mentioned in', 'section:In Diagrams'])

  await get('arrange-page').trigger('click')
  expect(block('notes').get('[data-testid="block-label"]').text()).toBe('Notes')
  // While arranging, the content can't be typed into.
  expect(block('notes').find('[inert]').exists()).toBe(true)
  await block('field:answer').get('[data-testid="block-up"]').trigger('click')
  expect(order().slice(0, 3)).toEqual(['fields', 'field:answer', 'notes'])

  await get('arrange-page').trigger('click')
  expect(app.find('[data-testid="block-bar"]').exists()).toBe(false)
  expect(block('notes').find('[inert]').exists()).toBe(false)

  await open('open_question', 'Which date do we report on?')
  expect(order().slice(0, 3)).toEqual(['fields', 'field:answer', 'notes'])

  // Saved in the Notebook itself: a fresh start of the app on the same file shows the same order.
  await openNotebook(memoryFolder(db.value!.export()))
  await open('open_question', 'Who owns the vendor master?')
  expect(order().slice(0, 3)).toEqual(['fields', 'field:answer', 'notes'])
})

test('a block dropped on another takes its place; Reset puts the order back', async () => {
  await open('open_question', 'Who signs off?')
  await get('arrange-page').trigger('click')

  const drag = (type: string, key: string) =>
    block(key).element.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }))
  drag('dragstart', 'section:Relations')
  drag('dragover', 'fields')
  drag('drop', 'fields')
  await flushPromises()
  expect(order().slice(0, 2)).toEqual(['section:Relations', 'fields'])

  // Dragged down onto a block, it goes below it.
  drag('dragstart', 'section:Relations')
  drag('dragover', 'notes')
  drag('drop', 'notes')
  await flushPromises()
  expect(order().slice(0, 3)).toEqual(['fields', 'notes', 'section:Relations'])

  await get('reset-layout').trigger('click')
  expect(order()).toEqual(['fields', 'notes', 'field:answer', 'section:Answered by', 'section:Relations', 'section:Mentioned in', 'section:In Diagrams'])
})
