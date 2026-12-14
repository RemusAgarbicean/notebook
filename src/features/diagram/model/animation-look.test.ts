import { expect, test } from 'vitest'
import { boxLook, lineLook, mixColor } from './animation-look'

test('a Node with nothing animating it keeps its own look', () => {
  expect(boxLook(undefined, 'red', 'var(--dg-node)')).toEqual({ style: {}, filled: false })
  expect(boxLook({ opacity: 1, scale: 1 }, 'red', 'var(--dg-node)')).toEqual({ style: {}, filled: false })
})

test('shown, size, pulse and pop make one opacity and one scale', () => {
  const { style } = boxLook({ opacity: 0.5, pop: 0.5, scale: 2, pulse: 1 }, undefined, 'x')
  expect(style.opacity).toBe('0.5')
  expect(style.transform).toBe('scale(1.12)')
})

test('a glow is a shadow in its color, as strong as it is now', () => {
  expect(boxLook({ 'glow:red': 1 }, undefined, 'x').style.filter).toBe('drop-shadow(0 0 12px #ef4444) drop-shadow(0 0 2px #ef4444)')
  expect(boxLook({ 'glow:red': 0 }, undefined, 'x').style.filter).toBeUndefined()
})

test('a fill changing from the own one mixes both theme shades; the text follows the color it is closer to', () => {
  const { style, filled } = boxLook({ fill: { from: null, to: '#000000', p: 0.75 } }, 'green', 'var(--dg-node)')
  expect(filled).toBe(true)
  expect(style['--fill-light']).toBe('color-mix(in srgb, #000000 75%, #bbf7d0)')
  expect(style['--fill-dark']).toBe('color-mix(in srgb, #000000 75%, #166534)')
  expect(style['--fill-text']).toBe('#fafafa')
  // From no fill at all: from the background a Node has without one.
  expect(boxLook({ fill: { from: null, to: 'red', p: 0.5 } }, undefined, 'var(--dg-node)').style['--fill-light']).toBe('color-mix(in srgb, #fecaca 50%, var(--dg-node))')
})

test('a line changing color and thickness, drawn part way, with a token on it', () => {
  const look = lineLook({ color: { from: null, to: 'red', p: 1 }, width: { from: null, to: 5, p: 0.5 }, draw: 0.5, 'token:3:blue': 0.25, 'token:4:': 0.5 }, { color: '#a1a1aa', width: 1 })
  expect(look).toEqual({
    opacity: 1,
    color: '#ef4444',
    width: 3,
    draw: 0.5,
    flow: null,
    tokens: [
      { p: 0.25, color: '#3b82f6' },
      // A token without a color of its own takes the line's.
      { p: 0.5, color: '#ef4444' },
    ],
  })
})

test('colors mix only in between', () => {
  expect(mixColor('a', 'b', 0)).toBe('a')
  expect(mixColor('a', 'b', 1)).toBe('b')
  expect(mixColor('a', 'b', 0.123456)).toBe('color-mix(in srgb, b 12.346%, a)')
})
