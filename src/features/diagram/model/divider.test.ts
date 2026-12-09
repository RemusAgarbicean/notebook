import { expect, test } from 'vitest'
import { DIVIDER_PAD, dividerEnds, dividerSize, lineOptions, placeDivider, snapAngle, withLine } from './divider'

test('a Divider sits at its line box less the padding, and its ends come back where they were put', () => {
  const { position, ends } = placeDivider({ x: 300, y: 50 }, { x: 100, y: 150 })
  expect(position).toEqual({ x: 100 - DIVIDER_PAD, y: 50 - DIVIDER_PAD })
  expect(dividerEnds(position, ends)).toEqual([
    { x: 300, y: 50 },
    { x: 100, y: 150 },
  ])
  expect(dividerSize(ends)).toEqual({ width: 200 + 2 * DIVIDER_PAD, height: 100 + 2 * DIVIDER_PAD })
})

test('a Divider with broken data is still a short level line, not NaN', () => {
  const [a, b] = dividerEnds({ x: 0, y: 0 }, { x1: 'x' as unknown as number })
  expect(a.y).toBe(b.y)
  expect(b.x).toBeGreaterThan(a.x)
})

test('Shift turns the dragged end to the nearest 45°, keeping its length', () => {
  expect(snapAngle({ x: 0, y: 0 }, { x: 100, y: 8 })).toEqual({ x: 100.3, y: 0 })
  expect(snapAngle({ x: 0, y: 0 }, { x: 70, y: 75 })).toEqual({ x: 72.5, y: 72.5 })
  expect(snapAngle({ x: 10, y: 10 }, { x: 13, y: -90 })).toEqual({ x: 10, y: -90 })
})

test('line options are stored as an Edge stores them, and only when not the default', () => {
  const ends = { x1: 8, y1: 8, x2: 108, y2: 8 }
  expect(withLine(ends, { line: 'solid', width: 'thin', color: 'grey' })).toEqual(ends)
  const styled = withLine(ends, { line: 'dashed', width: 'thick', color: '#123456' })
  expect(styled).toEqual({ ...ends, dash: true, width: 'thick', color: '#123456' })
  expect(lineOptions(styled)).toEqual({ line: 'dashed', width: 'thick', color: '#123456' })
  expect(withLine(styled, { ...lineOptions(styled), line: 'solid' })).toEqual({ ...ends, width: 'thick', color: '#123456' })
})
