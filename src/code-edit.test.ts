import { expect, test } from 'vitest'
import { indentCode, newLine } from './code-edit'

// `|` marks the caret, or both ends of the selection.
const at = (s: string) => {
  const [a, b = null, c = ''] = s.split('|')
  return b === null ? { text: a, start: a.length, end: a.length } : s.split('|').length === 2 ? { text: a + b, start: a.length, end: a.length } : { text: a + b + c, start: a.length, end: a.length + b.length }
}

test('Enter keeps the indent and goes one step deeper after an opening bracket or colon', () => {
  expect(newLine(at('    let a;|'))).toEqual(at('    let a;\n    |'))
  expect(newLine(at('fn main() {|}'))).toEqual(at('fn main() {\n    |}'))
  expect(newLine(at('def f():|'))).toEqual(at('def f():\n    |'))
  expect(newLine(at('\ta|b|c'))).toEqual(at('\ta\n\t|c'))
})

test('Tab types a step at the caret and replaces a selection within one line', () => {
  expect(indentCode(at('a|b'))).toEqual(at('a    |b'))
  expect(indentCode(at('a|b|c'))).toEqual(at('a    |c'))
})

test('Tab over lines indents each, skipping blank ones and a line not entered', () => {
  expect(indentCode(at('|a\n\nb|\nc'))).toEqual(at('    |a\n\n    b|\nc'))
  expect(indentCode(at('|a\nb\n|c')).text).toBe('    a\n    b\nc')
})

test('Shift+Tab takes one step off every line touched', () => {
  expect(indentCode(at('    a|'), true)).toEqual(at('a|'))
  expect(indentCode(at('|\ta\n  b|\nc'), true).text).toBe('a\nb\nc')
  expect(indentCode(at('x\n|  y'), true)).toEqual(at('x\n|y'))
})
