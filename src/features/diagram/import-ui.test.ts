import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from '@/App.vue'
import { current, list } from '@/app/navigation'
import { closeNotebook } from '@/core/notebook'
import { createRecord, getRecord } from '@/core/records'
import { memoryFolder, memoryStorage } from '@/core/storage-memory'
import { parseCanvas } from './model/canvas'

let app: VueWrapper

beforeEach(async () => {
  closeNotebook()
  const folder = memoryFolder()
  app = mount(App, { props: { storage: memoryStorage(async () => folder) }, attachTo: document.body })
  await flushPromises()
  await app.findAll('button').find((b) => b.text() === 'Create new Notebook')!.trigger('click')
  await expect.poll(() => app.find('[data-testid="sidebar"]').exists()).toBe(true)
  list.value = 'diagram'
  await flushPromises()
  await app.get('[data-testid="diagram-import-open"]').trigger('click')
})
afterEach(() => app.unmount())

const paste = (file: object) =>
  app.get('[data-testid="diagram-import-text"]').setValue(JSON.stringify({ format: 'notebook-diagram', version: 1, title: 'P2P', ...file }))
const save = () => app.get('[data-testid="diagram-import-save"]')

test('a pasted Diagram file is summed up, then becomes a new Diagram that opens', async () => {
  createRecord('system', 'SAP Ariba')
  await paste({
    nodes: [{ id: 'a', link: { type: 'system', title: 'sap ariba' } }, { id: 'b', label: 'Coupa', link: { type: 'system', title: 'Coupa' } }],
    edges: [{ from: 'a', to: 'b' }],
  })
  expect(app.get('[data-testid="diagram-import-summary"]').text()).toContain('P2P: 2 Nodes, 1 Edge, 0 Frames')
  expect(app.get('[data-testid="diagram-import-summary"]').text()).toContain('plain text instead of linked: Coupa')

  await save().trigger('click')
  await flushPromises()

  expect(app.find('[data-testid="diagram-import-dialog"]').exists()).toBe(false)
  expect(current.value?.type).toBe('diagram')
  const canvas = parseCanvas(getRecord('diagram', current.value!.id)!.canvas as string)
  expect(canvas.nodes.map((n) => n.data!.recordType ?? n.data!.label)).toEqual(['system', 'Coupa'])
  await expect.poll(() => app.findAll('[data-testid="diagram-node"]')).toHaveLength(2)
})

test('a file with mistakes lists them and can\'t be imported', async () => {
  await paste({ nodes: [{ id: 'a', label: 'A', shape: 'blob' }] })
  expect(app.get('[data-testid="diagram-import-errors"]').text()).toContain('nodes[0].shape: should be one of')
  expect(save().attributes('disabled')).toBeDefined()
})
