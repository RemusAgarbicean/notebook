import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from '@/App.vue'
import { current, openRecord } from '@/app/navigation'
import { closeNotebook } from '@/core/notebook'
import { createRecord, getRecord, listRecords } from '@/core/records'
import { slotsOf } from '@/core/relation-slots'
import { addToSlot, attached, groupRelations } from '@/core/relations'
import { memoryFolder, memoryStorage } from '@/core/storage-memory'

let app: VueWrapper
let concept: { type: 'concept'; id: number }
beforeEach(async () => {
  closeNotebook()
  const folder = memoryFolder()
  app = mount(App, { props: { storage: memoryStorage(async () => folder) }, attachTo: document.body })
  await flushPromises()
  await app.findAll('button').find((b) => b.text() === 'Create new Notebook')!.trigger('click')
  await expect.poll(() => app.find('[data-testid="sidebar"]').exists()).toBe(true)
  concept = { type: 'concept', id: createRecord('concept', 'Ownership') }
})
afterEach(() => app.unmount())

const all = () => app.findAll('[data-testid="attached-snippet"]')
const open = async () => {
  openRecord('concept', concept.id)
  await flushPromises()
}

test('a Snippet is created and written on the Concept page, in the language of the last one', async () => {
  createRecord('snippet', 'Older', { language: 'rust' })
  await open()
  await app.get('[aria-label="New Snippet"]').setValue('Move')
  await app.get('[data-testid="new-concept-snippet"]').trigger('submit')
  await flushPromises()

  const [made] = attached(concept, 'snippet')
  const area = all()[0].get('textarea')
  expect(document.activeElement).toBe(area.element)
  await area.setValue('  let a = b;')
  expect(getRecord('snippet', made.id)).toMatchObject({ title: 'Move', language: 'rust', code: '  let a = b;' })
  expect(all()[0].get('.hljs-keyword').text()).toBe('let')
  expect(groupRelations(concept)).toEqual([])
})

test('nothing is created without a title or a language', async () => {
  await open()
  const submit = () => app.get('[data-testid="new-concept-snippet"]').trigger('submit')
  await app.get('[aria-label="New Snippet"]').setValue('Move')
  await submit()
  await app.get('[aria-label="New Snippet"]').setValue('')
  await app.get('[aria-label="Language of the new Snippet"]').setValue('rust')
  await submit()
  expect(listRecords('snippet')).toEqual([])
})

test('an attached Snippet shows its code, changes language in place, and opens from its title', async () => {
  const id = createRecord('snippet', 'Move', { language: 'c', code: 'fn main() {}' })
  // From the Snippet's own side: the same Relation.
  addToSlot(slotsOf('snippet')[0], id, concept)
  await open()
  expect(all()[0].get('[data-testid="code-view"]').text()).toBe('fn main() {}')

  const language = all()[0].get('[aria-label="Language of Move"]')
  await language.setValue('')
  expect((language.element as HTMLInputElement).value).toBe('c')
  await language.setValue('rust')
  expect(getRecord('snippet', id)!.language).toBe('rust')

  await all()[0].get('button').trigger('click')
  expect(current.value).toEqual({ type: 'snippet', id })
})
