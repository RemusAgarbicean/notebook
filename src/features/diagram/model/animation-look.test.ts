import { expect, test } from 'vitest'
import { boxLook, lineLook, mixColor, notes, spotlit, symbolPath } from './animation-look'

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
  const styles = { '5': { color: 'red' } }
  expect(boxLook({ 'glow:5': 1 }, undefined, 'x', styles).style.filter).toBe('drop-shadow(0 0 12px #ef4444) drop-shadow(0 0 2px #ef4444)')
  expect(boxLook({ 'glow:5': 0 }, undefined, 'x', styles).style.filter).toBeUndefined()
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
  const styles = { '3': { color: 'blue' }, '4': { symbol: 'text' as const, text: 'PO', scale: 2 } }
  const look = lineLook({ color: { from: null, to: 'red', p: 1 }, width: { from: null, to: 5, p: 0.5 }, draw: 0.5, 'token:3': 0.25, 'token:4': 0.5 }, { color: '#a1a1aa', width: 1 }, styles)
  expect(look).toEqual({
    opacity: 1,
    color: '#ef4444',
    width: 3,
    draw: 0.5,
    flow: null,
    tokens: [
      { p: 0.25, color: '#3b82f6', symbol: 'dot', scale: 1, text: undefined },
      // A token without a color of its own takes the line's.
      { p: 0.5, color: '#ef4444', symbol: 'text', scale: 2, text: 'PO' },
    ],
  })
})

test('colors mix only in between', () => {
  expect(mixColor('a', 'b', 0)).toBe('a')
  expect(mixColor('a', 'b', 1)).toBe('b')
  expect(mixColor('a', 'b', 0.123456)).toBe('color-mix(in srgb, b 12.346%, a)')
})

test('moving, shaking, hopping and turning make one transform; blinking and dimming make the opacity', () => {
  const { style } = boxLook({ dx: 10, dy: 5, shake: 0.5, hop: 1, rotate: 90, blink: 0.5 }, undefined, 'x', {}, 0.5)
  expect(style.transform).toBe('translate(14px, -13px) rotate(90deg)')
  expect(style.opacity).toBe('0.25')
})

test('a train of tokens follows its leader at even gaps, each once it is on the line; reversed, they run from the end', () => {
  const tokens = lineLook({ 'token:1': 0.1 }, { color: 'c', width: 1 }, { '1': { count: 3, reverse: true } }).tokens
  expect(tokens.map((t) => Math.round(t.p * 100) / 100)).toEqual([0.9, 0.98])
  expect(lineLook({ 'flow-back': 0.25 }, { color: 'c', width: 1 }).flow).toBe(-0.25)
})

test('a Spotlight dims all but what it lights, as far as it is in', () => {
  const frame = { '*': { 'spot:1': 0.5 } }
  const styles = { '1': { key: 'n:1', dim: 0.2 } }
  expect(spotlit(frame, styles, 'n:1')).toBe(1)
  expect(spotlit(frame, styles, 'n:2')).toBe(0.6)
  expect(spotlit({}, styles, 'n:2')).toBe(1)
})

test('Callouts and Captions showing, with their text and place', () => {
  expect(notes({ 'callout:2': 0.5, 'callout:3': 0, 'glow:4': 1 }, 'callout', { '2': { text: 'Here', place: 'left' } })).toEqual([{ id: '2', text: 'Here', place: 'left', shown: 0.5 }])
})

test('token symbols are closed paths; a dot and text are drawn otherwise', () => {
  for (const symbol of ['square', 'diamond', 'arrow', 'star'] as const) expect(symbolPath(symbol, 5)).toMatch(/^M.*Z$/)
  expect(symbolPath('dot', 5)).toBeNull()
})
