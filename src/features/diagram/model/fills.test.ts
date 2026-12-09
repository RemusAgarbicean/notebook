import { expect, test } from 'vitest'
import { FILL_NAMES, fillHex, fillVars, textOn } from './fills'

test('the palette is grey, red, orange, green, blue and purple', () => {
  expect(FILL_NAMES).toEqual(['grey', 'red', 'orange', 'green', 'blue', 'purple'])
})

test('a fill name gives a light and a different dark shade', () => {
  expect(fillVars('green')).toEqual({ '--fill-light': '#bbf7d0', '--fill-dark': '#166534' })
  for (const name of FILL_NAMES) {
    const vars = fillVars(name)
    expect(vars['--fill-light']).not.toBe(vars['--fill-dark'])
  }
})

test('a color of the user\'s own is both shades, with text that reads on it', () => {
  expect(fillVars('#1d4ed8')).toEqual({ '--fill-light': '#1d4ed8', '--fill-dark': '#1d4ed8', '--fill-text': '#fafafa' })
  expect(fillVars('#FDE68A')['--fill-text']).toBe('#18181b')
  // Mid grey: dark text still reads better.
  expect(textOn('#808080')).toBe('#18181b')
  expect(textOn('#000000')).toBe('#fafafa')
})

test('the color picker starts from the fill: its own color, a palette fill\'s light shade, or white', () => {
  expect([fillHex('#123456'), fillHex('green'), fillHex(undefined), fillHex('toString')]).toEqual(['#123456', '#bbf7d0', '#ffffff', '#ffffff'])
})

test('no fill, or anything that is neither a palette name nor #rrggbb, gives no shade', () => {
  expect(fillVars(undefined)).toEqual({})
  expect(fillVars('#f00')).toEqual({})
  expect(fillVars('red; background: url(x)')).toEqual({})
  expect(fillVars('toString')).toEqual({})
})
