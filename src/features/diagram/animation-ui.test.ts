import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { useVueFlow } from '@vue-flow/core'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from '@/App.vue'
import { current, openRecord } from '@/app/navigation'
import { closeNotebook } from '@/core/notebook'
import { createRecord, getRecord, updateRecord } from '@/core/records'
import { addToSlot } from '@/core/relations'
import { RELATION_SLOTS } from '@/core/relation-slots'
import { memoryFolder, memoryStorage } from '@/core/storage-memory'
import { parseCanvas } from './model/canvas'
import { readDiagramFile } from './model/diagram-file'

let app: VueWrapper
let id: number

const CANVAS = {
  nodes: [
    { id: '1', type: 'node', position: { x: 0, y: 0 }, data: { label: 'Request' } },
    { id: '2', type: 'node', position: { x: 300, y: 0 }, data: { label: 'Approve' } },
  ],
  edges: [{ id: '1', source: '1', target: '2' }],
  viewport: { x: 0, y: 0, zoom: 1 },
}

beforeEach(async () => {
  closeNotebook()
  const folder = memoryFolder()
  app = mount(App, { props: { storage: memoryStorage(async () => folder) }, attachTo: document.body })
  await flushPromises()
  await app.findAll('button').find((b) => b.text() === 'Create new Notebook')!.trigger('click')
  await expect.poll(() => app.find('[data-testid="sidebar"]').exists()).toBe(true)
  id = createRecord('diagram', 'Purchase')
  updateRecord('diagram', id, { canvas: JSON.stringify(CANVAS) })
})
afterEach(() => app.unmount())

const button = (name: string) => app.findAll('button').find((b) => b.text() === name || b.attributes('aria-label') === name)!
const saved = () => parseCanvas(getRecord('diagram', id)!.canvas as string | null)
const flow = () => useVueFlow(`diagram-${id}`)
const node = (label: string) => app.findAll('[data-testid="diagram-node"]').find((n) => n.text() === label)!
async function open() {
  openRecord('diagram', id)
  await expect.poll(() => app.find('[data-testid="diagram-canvas"]').attributes('data-ready')).toBe('true')
  await button('Animation').trigger('click')
}
async function selectNode(nodeId: string) {
  const f = flow()
  f.removeSelectedElements()
  f.addSelectedNodes([f.findNode(nodeId)!])
  await flushPromises()
}
async function addEffect(effect: string) {
  await app.get('[data-testid="add-effect"]').setValue(effect)
  await flushPromises()
}
// The ruler is 80 pixels a second, from its left; the test DOM puts it at 0.
const seek = (seconds: number) => app.get('[data-testid="animation-ruler"]').trigger('pointerdown', { clientX: seconds * 80, pointerId: 1 })

test('Add Effect animates the selected Node: the Cue is listed and saved with the Diagram', async () => {
  await open()
  expect(app.get<HTMLSelectElement>('[data-testid="add-effect"]').element.disabled).toBe(true)
  await selectNode('2')
  await addEffect('appear')

  expect(app.get('[data-testid="animation-timeline"]').text()).toContain('Appear Approve')
  await expect.poll(() => saved().animation).toEqual([{ id: '1', target: { kind: 'node', id: '2' }, effect: 'appear' }])
})

test('moving the playhead shows the Diagram at that moment; editing the drawing brings it back as stored', async () => {
  await open()
  await selectNode('2')
  await addEffect('appear')

  await seek(0)
  expect(node('Approve').attributes('style')).toContain('opacity: 0')
  await seek(0.25)
  expect(node('Approve').attributes('style')).toContain('opacity: 0.5')
  expect(app.find('[data-testid="playhead"]').exists()).toBe(true)

  await button('Add Node').trigger('click')
  await flushPromises()
  expect(node('Approve').attributes('style') ?? '').not.toContain('opacity')
  expect(app.find('[data-testid="playhead"]').exists()).toBe(false)
})

test('a Cue’s settings: duration, delay and how it starts are saved', async () => {
  await open()
  await selectNode('1')
  await addEffect('pulse')
  await app.get('[data-testid="cue-duration"]').setValue('2')
  await app.get('[data-testid="cue-delay"]').setValue('0.5')
  await app.get('[data-testid="cue-repeat"]').setValue('3')
  await app.get('[data-testid="cue-start"]').setValue('with')

  await expect.poll(() => saved().animation).toEqual([
    { id: '1', target: { kind: 'node', id: '1' }, effect: 'pulse', start: 'with', delay: 0.5, duration: 2, repeat: 3 },
  ])
})

test('undo takes a Cue back; deleting its Node takes its Cues with it', async () => {
  await open()
  await selectNode('2')
  await addEffect('glow')
  await expect.poll(() => saved().animation?.length).toBe(1)

  await button('Undo').trigger('click')
  await expect.poll(() => saved().animation).toBeUndefined()
  await button('Redo').trigger('click')
  await expect.poll(() => saved().animation?.length).toBe(1)

  flow().removeNodes(['2'])
  await expect.poll(() => saved().animation).toBeUndefined()
  expect(app.get('[data-testid="animation-timeline"]').text()).not.toContain('Glow')
})

test('an Edge takes Edge Effects: a token travels along it while it plays', async () => {
  await open()
  const f = flow()
  f.removeSelectedElements()
  f.addSelectedEdges([f.findEdge('1')!])
  await flushPromises()
  const offered = app.findAll('[data-testid="add-effect"] option').map((o) => o.text())
  expect(offered).toEqual(expect.arrayContaining(['Token', 'Flow', 'Change thickness']))
  expect(offered).not.toContain('Pulse')

  await addEffect('token')
  await seek(0.6)
  expect(app.findAll('[data-testid="edge-token"]')).toHaveLength(1)
  await seek(1.2)
  expect(app.findAll('[data-testid="edge-token"]')).toHaveLength(0)
})

test('Pauses split the Animation into Steps, shown beside the time', async () => {
  await open()
  await selectNode('1')
  await addEffect('appear')
  await button('Add Pause').trigger('click')
  await selectNode('2')
  await addEffect('appear')

  await seek(0.75)
  expect(app.get('[data-testid="animation-time"]').text()).toContain('Step 2 of 2')
  await expect.poll(() => saved().animation?.map((i) => ('pause' in i ? 'pause' : (i as { effect: string }).effect))).toEqual(['appear', 'pause', 'appear'])
})

test('Present shows the Diagram read-only from the start of its Animation, a Step at a time; Esc leaves', async () => {
  await open()
  await selectNode('1')
  await addEffect('appear')
  await button('Add Pause').trigger('click')
  await selectNode('2')
  await addEffect('appear')

  await button('Present').trigger('click')
  await flushPromises()
  const presentation = () => document.querySelector<HTMLElement>('[data-testid="diagram-presentation"]')
  expect(presentation()).not.toBeNull()
  const shown = (label: string) =>
    [...presentation()!.querySelectorAll<HTMLElement>('[data-testid="diagram-node"]')].find((n) => n.textContent?.trim() === label)!.style.opacity
  await expect.poll(() => shown('Request')).toBe('0')
  expect(presentation()!.querySelector('[data-testid="presentation-step"]')!.textContent).toBe('2 steps')

  presentation()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  await expect.poll(() => presentation()!.querySelector('[data-testid="presentation-step"]')!.textContent).toBe('Step 1 of 2')
  await expect.poll(() => shown('Request'), { timeout: 3000 }).toBe('')
  expect(shown('Approve')).toBe('0')

  presentation()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await flushPromises()
  expect(presentation()).toBeNull()
})

test('an Attached Diagram with an Animation can be played where it is attached', async () => {
  updateRecord('diagram', id, { canvas: JSON.stringify({ ...CANVAS, animation: [{ id: '1', target: { kind: 'node', id: '1' }, effect: 'appear' }] }) })
  const process = createRecord('process', 'Buying')
  addToSlot(RELATION_SLOTS.find((s) => s.type === 'process' && s.name === 'Diagrams')!, process, { type: 'diagram', id })
  openRecord('process', process)
  await expect.poll(() => app.find('[data-testid="attached-diagram"]').exists()).toBe(true)
  const preview = app.get('[data-testid="attached-diagram"]')
  // Shown as stored until it is played.
  await expect.poll(() => preview.findAll('[data-testid="diagram-node"]').length).toBe(2)
  expect(preview.findAll('[data-testid="diagram-node"]').every((n) => !(n.attributes('style') ?? '').includes('opacity'))).toBe(true)
  expect(preview.find('[aria-label="Play"]').exists()).toBe(true)
  current.value = null
})

test('Export Diagram file downloads the Diagram, its Animation included, as a file that imports back', async () => {
  updateRecord('diagram', id, { canvas: JSON.stringify({ ...CANVAS, animation: [{ id: '1', target: { kind: 'edge', id: '1' }, effect: 'flow' }] }) })
  const files: { name: string; blob: Blob }[] = []
  const [realClick, realUrl] = [HTMLAnchorElement.prototype.click, URL.createObjectURL]
  let blob: Blob | null = null
  URL.createObjectURL = (b: Blob) => ((blob = b), 'blob:x')
  HTMLAnchorElement.prototype.click = function () {
    files.push({ name: this.download, blob: blob! })
  }
  try {
    await open()
    await button('Export Diagram file').trigger('click')
    expect(files.map((f) => f.name)).toEqual(['Purchase.json'])
    const file = JSON.parse(await files[0].blob.text())
    expect(file).toMatchObject({
      format: 'notebook-diagram',
      title: 'Purchase',
      edges: [{ id: 'request-approve', from: 'request', to: 'approve', arrow: 'none' }],
      animation: [{ target: 'request-approve', effect: 'flow' }],
    })
    expect(readDiagramFile(JSON.stringify(file), () => undefined)).toMatchObject({ counts: { nodes: 2, edges: 1, cues: 1 } })
  } finally {
    HTMLAnchorElement.prototype.click = realClick
    URL.createObjectURL = realUrl
  }
})

test('in a Presentation, going on while a Step still plays finishes that Step at once', async () => {
  await open()
  await selectNode('1')
  await addEffect('appear')
  await app.get('[data-testid="cue-duration"]').setValue('30')
  await button('Add Pause').trigger('click')
  await selectNode('2')
  await addEffect('appear')
  await button('Present').trigger('click')
  await flushPromises()
  const presentation = document.querySelector<HTMLElement>('[data-testid="diagram-presentation"]')!
  const press = () => presentation.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  const shown = (label: string) => [...presentation.querySelectorAll<HTMLElement>('[data-testid="diagram-node"]')].find((n) => n.textContent?.trim() === label)!.style.opacity

  press()
  await flushPromises()
  press()
  // A 30-second Step, over at the second press.
  await expect.poll(() => shown('Request')).toBe('')
  expect(shown('Approve')).toBe('0')
  press()
  await expect.poll(() => shown('Approve'), { timeout: 3000 }).toBe('')
  presentation.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await flushPromises()
})
