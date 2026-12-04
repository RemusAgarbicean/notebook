import type { Edit } from './editing'

// Typing comfort in a code box, as the text transforms `editing.ts` has for notes.

const TAB = '    '
const lineStart = (text: string, at: number) => text.lastIndexOf('\n', at - 1) + 1

/** Enter: the new line starts with the current line's indent, one step deeper after an opening bracket or a colon. */
export function newLine({ text, start, end }: Edit): Edit {
  const line = text.slice(lineStart(text, start), start)
  const insert = `\n${/^[ \t]*/.exec(line)![0]}${/[{([:]\s*$/.test(line) ? TAB : ''}`
  return { text: text.slice(0, start) + insert + text.slice(end), start: start + insert.length, end: start + insert.length }
}

/** Tab types one step; over several lines it indents them, and `out` takes one step off each line touched. */
export function indentCode({ text, start, end }: Edit, out = false): Edit {
  if (!out && !text.slice(start, end).includes('\n'))
    return { text: text.slice(0, start) + TAB + text.slice(end), start: start + TAB.length, end: start + TAB.length }
  const from = lineStart(text, start)
  // A selection that ends right before a line's first character does not take that line along.
  const last = end > start && text[end - 1] === '\n' ? end - 1 : end
  const before = text.slice(from, last).split('\n')
  const stop = text.indexOf('\n', last) < 0 ? text.length : text.indexOf('\n', last)
  const lines = (text.slice(from, last) + text.slice(last, stop)).split('\n')
  const next = lines.map((l) => (out ? l.replace(/^(\t| {1,4})/, '') : l && TAB + l))
  const shift = (n: number) => next.slice(0, n).join('\n').length - lines.slice(0, n).join('\n').length
  return {
    text: text.slice(0, from) + next.join('\n') + text.slice(stop),
    start: Math.max(from, start + shift(1)),
    end: Math.max(from, end + shift(before.length)),
  }
}
