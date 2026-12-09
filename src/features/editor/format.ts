import { isMac } from '@/lib/platform'
import { continueList, indentLines, insertLink, startMention, toggleLines, toggleWrap, type Edit } from './editing'
import type { FormatAction } from './FormatBar.vue'

// What the formatting bar's buttons and keys do to a Markdown text box, for every box that has them.

/** What each button of the formatting bar does (the image button opens a file picker instead). */
export const FORMAT: Record<Exclude<FormatAction, 'image'>, (e: Edit) => Edit> = {
  bold: (s) => toggleWrap(s, '**'),
  italic: (s) => toggleWrap(s, '*'),
  code: (s) => toggleWrap(s, '`'),
  link: insertLink,
  heading: (s) => toggleLines(s, 'heading'),
  bullet: (s) => toggleLines(s, 'bullet'),
  number: (s) => toggleLines(s, 'number'),
  task: (s) => toggleLines(s, 'task'),
  // The `[[` arrives as typing does, which opens the Mention list.
  mention: startMention,
}
const KEYS: Record<string, Exclude<FormatAction, 'image'>> = { b: 'bold', i: 'italic', e: 'code' }
// ⌘ on a Mac, where Ctrl+B and Ctrl+E already move the caret; Ctrl everywhere else.
const withMod = (e: KeyboardEvent) => (isMac() ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) && !e.altKey

/**
 * The editing keys: bold, italic and code, Enter continuing a list, Tab indenting it. `edit` runs a transform on the
 * box and says whether it did anything. False leaves the key to the browser: Tab outside a list still moves the focus.
 */
export function formatKey(e: KeyboardEvent, edit: (change: (s: Edit) => Edit | null) => boolean): boolean {
  if (e.isComposing) return false
  const key = e.key.toLowerCase()
  if (withMod(e)) return !e.shiftKey && key in KEYS && edit(FORMAT[KEYS[key]])
  if (e.ctrlKey || e.metaKey || e.altKey) return false
  if (e.key === 'Enter') return !e.shiftKey && edit(continueList)
  if (e.key === 'Tab') return edit((s) => indentLines(s, e.shiftKey))
  return false
}
