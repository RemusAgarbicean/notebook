import { expect, test } from 'vitest'
import { arrange } from './page-layout'

test('the saved order wins; an unknown or repeated key is dropped', () => {
  expect(arrange(['fields', 'notes', 'field:answer'], ['field:answer', 'gone', 'notes', 'fields', 'notes'])).toEqual([
    'field:answer',
    'notes',
    'fields',
  ])
})

test('a block the saved order does not know goes right after the one it follows by default', () => {
  expect(arrange(['fields', 'notes', 'section:Relations', 'section:New'], ['section:Relations', 'notes', 'fields'])).toEqual([
    'section:Relations',
    'section:New',
    'notes',
    'fields',
  ])
  expect(arrange(['first', 'fields', 'notes'], ['notes', 'fields'])).toEqual(['first', 'notes', 'fields'])
  expect(arrange(['fields', 'notes'], [])).toEqual(['fields', 'notes'])
})
