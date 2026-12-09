import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { useVueFlow } from '@vue-flow/core'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from '@/App.vue'
import { openRecord } from '@/app/navigation'
import { closeNotebook } from '@/core/notebook'
import { createRecord, getRecord, updateRecord } from '@/core/records'
import { memoryFolder, memoryStorage } from '@/core/storage-memory'
import { parseCanvas } from './model/canvas'

// Texts, the selection tool, and deleting from the right-click menu and the Edge dialog.

let app: VueWrapper
let id: number

beforeEach(async () => {
  closeNotebook()
  const folder = memoryFolder()
  app = mount(App, { props: { storage: memoryStorage(async () => folder) }, attachTo: document.body })
  await flushPromises()
  await app.findAll('button').find((b) => b.text() === 'Create new Notebook')!.trigger('click')
  await expect.poll(() => app.find('[data-testid="sidebar"]').exists()).toBe(true)
  id = createRecord('diagram', 'S2P overview')
})
afterEach(() => app.unmount())

const node = (n: string, x: number) => ({ id: n, type: 'node', position: { x, y: 0 }, data: { label: n } })
const text = (n: string, x: number, label: string) => ({ id: n, type: 'text', position: { x, y: 200 }, data: { label, width: 240 } })
const saved = () => parseCanvas(getRecord('diagram', id)!.canvas as string | null)
const flow = () => useVueFlow(`diagram-${id}`)
const button = (name: string) => app.get(`button[aria-label="${name}"]`)
const ctrl = async (key: string) => {
  await app.get('.vue-flow').trigger('keydown', { key, ctrlKey: true })
  await flushPromises()
}
async function open(nodes: object[] = [node('1', 0), node('2', 200)]) {
  updateRecord('diagram', id, { canvas: JSON.stringify({ nodes, edges: [{ id: '1', source: '1', target: '2' }] }) })
  openRecord('diagram', id)
  await expect.poll(() => app.find('[data-testid="diagram-canvas"]').attributes('data-ready')).toBe('true')
  await expect.poll(() => app.findAll('.vue-flow__node')).toHaveLength(nodes.length)
}
const contextMenu = async (n: string) => {
  flow().emits.nodeContextMenu({ node: flow().findNode(n)!, event: new MouseEvent('contextmenu', { clientX: 10, clientY: 10 }) })
  await flushPromises()
}

test('Add Text opens a note for writing; it is kept as Markdown and shown formatted, with nothing to connect to', async () => {
  await open()
  await button('Add Text').trigger('click')
  await expect.poll(() => app.find('textarea[aria-label="Text"]').exists()).toBe(true)
  const area = app.get<HTMLTextAreaElement>('textarea[aria-label="Text"]')
  expect(app.get('[data-testid="diagram-text"] [data-testid="format-bar"]').findAll('button').map((b) => b.attributes('aria-label'))).not.toContain('Mention a Record')

  area.element.value = 'Assumptions'
  area.element.setSelectionRange(0, 11)
  await app.get('[data-testid="diagram-text"] [data-testid="format-bold"]').trigger('click')
  area.element.value += '\n- one approver'
  await area.trigger('keydown', { key: 'Escape' })
  await flushPromises()

  const t = flow().nodes.value.find((n) => n.type === 'text')!
  expect(t.data.label).toBe('**Assumptions**\n- one approver')
  const shown = app.get('[data-testid="diagram-text"]')
  expect(shown.find('strong').text()).toBe('Assumptions')
  expect(shown.find('li').text()).toBe('one approver')
  expect(shown.findAll('.vue-flow__handle')).toHaveLength(0)
  await expect.poll(() => saved().nodes.find((n) => n.type === 'text')?.data?.label).toBe('**Assumptions**\n- one approver')

  // Adding it and writing it are one undo step.
  await ctrl('z')
  expect(flow().nodes.value.map((n) => n.type)).toEqual(['node', 'node'])
})

test('a Text renders safely, takes a fill but no border, shape or Record, and Tidy leaves it where it is', async () => {
  await open([node('1', 0), node('2', 200), text('3', 900, '<img src=x onerror=alert(1)> **ok**')])
  expect(app.get('[data-testid="diagram-text"]').html()).not.toContain('onerror')
  await contextMenu('3')
  const menu = app.get('[role="menu"]')
  expect(menu.find('[aria-label="Border none"]').exists()).toBe(false)
  expect(menu.find('[aria-label="Shape: Diamond"]').exists()).toBe(false)
  expect(menu.find('[data-testid="record-picker"]').exists()).toBe(false)
  await menu.get('[aria-label="Fill blue"]').trigger('click')
  expect(flow().findNode('3')!.data.fill).toBe('blue')

  await button('Tidy left to right').trigger('click')
  await flushPromises()
  expect(flow().findNode('3')!.position).toEqual({ x: 900, y: 200 })
})

test('the selection tool makes a drag on the canvas box Nodes in, instead of moving the view', async () => {
  await open()
  const pane = () => app.get('.vue-flow__pane')
  expect(pane().classes()).not.toContain('selection')
  await button('Select by dragging').trigger('click')
  expect(button('Select by dragging').attributes('aria-pressed')).toBe('true')
  expect(pane().classes()).toContain('selection')
  await button('Select by dragging').trigger('click')
  expect(pane().classes()).not.toContain('selection')
})

test('Delete in the right-click menu removes the Nodes it was opened on, with their Edges, in one undo step', async () => {
  await open([node('1', 0), node('2', 200), node('3', 400)])
  flow().addSelectedNodes([flow().findNode('1')!, flow().findNode('2')!])
  await contextMenu('1')
  expect(app.get('[data-testid="delete-nodes"]').text()).toBe('Delete 2')

  await app.get('[data-testid="delete-nodes"]').trigger('click')
  await flushPromises()
  expect(flow().nodes.value.map((n) => n.id)).toEqual(['3'])
  expect(flow().edges.value).toHaveLength(0)
  expect(app.find('[role="menu"]').exists()).toBe(false)

  await ctrl('z')
  expect(flow().nodes.value.map((n) => n.id)).toEqual(['1', '2', '3'])
  expect(flow().edges.value).toHaveLength(1)
})

test('the Edge dialog, opened with a right-click, can delete the Edge', async () => {
  await open()
  flow().emits.edgeContextMenu({ edge: flow().findEdge('1')!, event: new MouseEvent('contextmenu') })
  await flushPromises()
  await app.get('[data-testid="dialog-alternative"]').trigger('click')
  await flushPromises()
  expect(flow().edges.value).toHaveLength(0)
  expect(app.find('[data-testid="edge-label-dialog"]').exists()).toBe(false)
  await expect.poll(() => saved().edges).toHaveLength(0)
})

// --- Dividers

const divider = (n: string) => ({ id: n, type: 'divider', position: { x: 0, y: 300 }, data: { x1: 8, y1: 8, x2: 208, y2: 8 } })

test('Add Divider draws a level line, selected, that nothing connects to; Tidy leaves it where it is', async () => {
  await open()
  await button('Add Divider').trigger('click')
  await flushPromises()
  const d = flow().nodes.value.find((n) => n.type === 'divider')!
  expect(d.selected).toBe(true)
  expect(d.data.y1).toBe(d.data.y2)
  expect(d.data.x2 - d.data.x1).toBe(320)
  expect(app.get('[data-testid="diagram-divider"]').findAll('.vue-flow__handle')).toHaveLength(0)
  expect(app.findAll('[data-testid="divider-end"]')).toHaveLength(2)

  const at = { ...d.position }
  await button('Tidy left to right').trigger('click')
  await flushPromises()
  expect(flow().findNode(d.id)!.position).toEqual(at)
  await expect.poll(() => saved().nodes.some((n) => n.type === 'divider')).toBe(true)
})

test("dragging a Divider's end moves only that end, as one undo step", async () => {
  await open([node('1', 0), node('2', 200), divider('3')])
  flow().addSelectedNodes([flow().findNode('3')!])
  await flushPromises()
  const end = app.findAll('[data-testid="divider-end"]')[1]
  await end.trigger('pointerdown', { clientX: 0, clientY: 0, pointerId: 1 })
  await end.trigger('pointermove', { clientX: 0, clientY: 100, pointerId: 1 })
  await end.trigger('pointerup', { pointerId: 1 })
  await flushPromises()
  const d = flow().findNode('3')!
  const { x, y } = d.position
  expect([x + d.data.x1, y + d.data.y1, x + d.data.x2, y + d.data.y2]).toEqual([8, 308, 208, 408])

  await ctrl('z')
  expect(flow().findNode('3')!.data).toMatchObject({ x1: 8, y1: 8, x2: 208, y2: 8 })
})

test("a Divider's menu sets its line's color, thickness and dashes instead of a fill", async () => {
  await open([node('1', 0), node('2', 200), divider('3')])
  await contextMenu('3')
  const menu = app.get('[role="menu"]')
  expect(menu.find('[aria-label="Fill blue"]').exists()).toBe(false)
  expect(menu.find('[aria-label="Border none"]').exists()).toBe(false)
  await menu.get('[aria-label="Line red"]').trigger('click')
  await menu.findAll('button').find((b) => b.text() === 'Thick')!.trigger('click')
  await menu.findAll('button').find((b) => b.text() === 'Dashed')!.trigger('click')
  expect(flow().findNode('3')!.data).toEqual({ x1: 8, y1: 8, x2: 208, y2: 8, color: 'red', width: 'thick', dash: true })
  const line = app.get('.divider-line').element as SVGLineElement
  expect(line.style.strokeWidth).toBe('5')
  expect(line.style.strokeDasharray).not.toBe('')
})
