// @vitest-environment jsdom
// DOMPurify does not sanitize under happy-dom, so these run in jsdom.
import { beforeEach, expect, test } from 'vitest'
import { renderMarkdown } from '@/features/editor/markdown'
import { migrate } from '@/core/migrations'
import { db } from '@/core/notebook'
import { attendeesNamed, lineUnits, promoteLine, title, UNIT_SELECTOR } from './promote'
import { createRecord } from '@/core/records'
import { loadSqlite } from '@/core/sqlite'

beforeEach(async () => {
  const fresh = new (await loadSqlite()).Database()
  migrate(fresh)
  db.value = fresh
})

// The read view's units, as the page finds them.
const units = (source: string) => {
  const view = document.createElement('div')
  view.innerHTML = renderMarkdown(source)
  return [...view.querySelectorAll(UNIT_SELECTOR)]
}

const NOTES = [
  '## Agenda', //                                  0 heading: no unit
  '',
  'Ana joined late.', //                           2 paragraph
  '',
  '- Ana to send the SLA draft', //                4
  '  - check the [[Coupa]] fields', //            5 nested
  '- [ ] book the follow-up', //                  6
  '- already done → [[Book the room]]', //        7 promoted before
  '',
  '> quoted, not a unit',
  '',
  'First line of a paragraph', //                 11 two lines: not promotable
  'and its second line',
  '',
  '```',
  '- in code, not a unit',
  '```',
  '',
  '1. numbered item', //                          18
].join('\n')

test('each list item and top-level paragraph is a unit, matched to its line, in the order the view shows them', () => {
  expect(lineUnits(NOTES)).toEqual([2, 4, 5, 6, null, null, 18])
  expect(units(NOTES).map((u) => u.textContent!.split('\n')[0].trim())).toEqual([
    'Ana joined late.',
    'Ana to send the SLA draft',
    'check the Coupa fields',
    'book the follow-up',
    'already done → Book the room',
    'First line of a paragraphand its second line',
    'numbered item',
  ])
})

test('the title is the line without its list mark, box or Mention brackets', () => {
  expect(title('  - [ ] Ask [[Ana]] about [[System: Coupa]] ')).toBe('Ask Ana about System: Coupa')
  expect(title('12) numbered')).toBe('numbered')
  expect(title('- [ ] ')).toBe('')
})

test('a promoted line keeps its wording, loses its box and ends in the Mention', () => {
  expect(promoteLine(NOTES, 6, '[[Book the follow-up]]').split('\n')[6]).toBe('- book the follow-up → [[Book the follow-up]]')
  expect(promoteLine(NOTES, 4, '[[Send the SLA draft]]').split('\n')[4]).toBe('- Ana to send the SLA draft → [[Send the SLA draft]]')
  expect(lineUnits(promoteLine(NOTES, 4, '[[Send the SLA draft]]'))[1]).toBeNull()
})

test('the Attendees a line mentions', () => {
  const ana = { type: 'person' as const, id: createRecord('person', 'Ana'), title: 'Ana' }
  const ben = { type: 'person' as const, id: createRecord('person', 'Ben'), title: 'Ben' }
  expect(attendeesNamed('- [[Person: Ana]] to check with [[Coupa]]', [ana, ben])).toEqual([ana])
  expect(attendeesNamed('- nobody named', [ana, ben])).toEqual([])
})
