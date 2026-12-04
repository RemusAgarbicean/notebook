import { expect, test } from 'vitest'
import { addLogLine, clock } from './log-lines'

test('a Log line is a timestamped list item at the end of the notes', () => {
  expect(addLogLine('', ' Called Ana ', '09:05')).toBe('- 09:05 Called Ana\n')
  expect(addLogLine('- 09:05 Called Ana\n', 'PO sent', '10:40')).toBe('- 09:05 Called Ana\n- 10:40 PO sent\n')
  // After other text, a blank line first, so the list starts on its own.
  expect(addLogLine('Quiet morning.\n\n', 'PO sent', '10:40')).toBe('Quiet morning.\n\n- 10:40 PO sent\n')
  expect(addLogLine('Quiet morning.', 'PO sent', '10:40')).toBe('Quiet morning.\n\n- 10:40 PO sent\n')
})

test('the clock reads local hours and minutes', () => {
  expect(clock(new Date(2026, 11, 4, 7, 3))).toBe('07:03')
})
