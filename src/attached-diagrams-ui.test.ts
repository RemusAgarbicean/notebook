import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from './App.vue'
import { current, openRecord } from './navigation'
import { closeNotebook } from './notebook'
import { createRecord, deleteRecord, getRecord } from './records'
import { slotsOf } from './relation-slots'
import { addToSlot } from './relations'
import { memoryFolder, memoryStorage } from './storage-memory'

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

const all = (id: string) => app.findAll(`[data-testid="${id}"]`)
const canvas = JSON.stringify({
  nodes: [
    { id: '1', type: 'node', position: { x: 0, y: 0 }, data: { label: 'Stack' }, selected: true },
    { id: '2', type: 'node', position: { x: 200, y: 0 }, data: { label: 'Heap' } },
  ],
  edges: [{ id: '1', source: '1', target: '2' }],
  viewport: { x: 0, y: 0, zoom: 1 },
})

test('a Diagram attached to a Concept is drawn on its page, read-only, and opens from its title', async () => {
  const id = createRecord('concept', 'Ownership')
  const memory = createRecord('diagram', 'Memory', { canvas })
  const before = getRecord('diagram', memory)
  // Attached from the Diagram's own side: it is the same Relation.
  addToSlot(slotsOf('diagram')[0], memory, { type: 'concept', id })
  openRecord('concept', id)

  await expect.poll(() => all('diagram-node').map((n) => n.text())).toEqual(['Stack', 'Heap'])
  expect(app.find('[data-testid="diagram-toolbar"]').exists()).toBe(false)

  await app.get('button[aria-label="Open Diagram Memory"]').trigger('click')
  expect(current.value).toEqual({ type: 'diagram', id: memory })
  expect(getRecord('diagram', memory)).toEqual(before)
})

test('several Diagrams show, and a deleted one goes', async () => {
  const id = createRecord('concept', 'Ownership')
  const [a, b] = [createRecord('diagram', 'A', { canvas }), createRecord('diagram', 'B')]
  for (const d of [a, b]) addToSlot(slotsOf('concept')[1], id, { type: 'diagram', id: d })
  openRecord('concept', id)
  await flushPromises()
  expect(all('attached-diagram')).toHaveLength(2)

  deleteRecord('diagram', a)
  await flushPromises()
  expect(all('attached-diagram').map((d) => d.get('figcaption').text())).toEqual(['B'])
})
