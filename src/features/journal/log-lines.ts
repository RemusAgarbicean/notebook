/** The time a Log line is stamped with, `HH:MM` in local time. */
export const clock = (at = new Date()) => at.toTimeString().slice(0, 5)

/**
 * The notes with a Log line added at the end: `- HH:MM text`, a list item, so it reads as a row and can be promoted.
 * A blank line comes first when the notes end in other text, so the line starts a list of its own.
 */
export function addLogLine(notes: string, text: string, time = clock()): string {
  const body = notes.replace(/\s+$/, '')
  const last = body.split('\n').at(-1) ?? ''
  const gap = !body ? '' : /^\s*[-*+]\s/.test(last) ? '\n' : '\n\n'
  return `${body}${gap}- ${time} ${text.trim()}\n`
}
