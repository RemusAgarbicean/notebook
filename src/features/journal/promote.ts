import type { Token, Tokens } from 'marked'
import { markdown } from '@/features/editor/markdown'
import { findMentions, resolveMention } from '@/features/editor/mentions'
import { sameRecord, type Titled } from '@/core/records'

// Promoting a line of a Journal entry's notes to a Task or Open question: which lines can be, and what they become.

const LIST_MARK = /^\s*(?:[-*+]|\d+[.)])\s+/
const BOX = /^(\s*(?:[-*+]|\d+[.)])\s+)\[[ xX]\]\s+/
/** A line promoted before ends in `→ [[…]]`. */
const PROMOTED = /→\s*\[\[[^[\]\n]+\]\]\s*$/

/** The read view's elements a line can be promoted from, in the order `lineUnits` lists them. */
export const UNIT_SELECTOR = ':scope > p, :scope > ul li, :scope > ol li'

/**
 * For each list item (nested ones too) and each top-level paragraph, in the order the read view shows them:
 * the source line it can be promoted from, or null when it can't (a paragraph of several lines, a line promoted before).
 * Quotes, tables, headings and code have no units: the read view's `UNIT_SELECTOR` leaves them out too.
 */
export function lineUnits(source: string): (number | null)[] {
  const lines = source.split('\n')
  const units: (number | null)[] = []
  // The line in `lines` where a token's raw text starts, searched from `from`; trimmed, as a nested item's raw loses its indent.
  const find = (raw: string, from: number) => {
    const first = raw.split('\n')[0].trim()
    for (let i = from; i < lines.length; i++) if (lines[i].trim() === first) return i
    return -1
  }
  const promotable = (line: number) => (line >= 0 && !PROMOTED.test(lines[line]) && title(lines[line]) ? line : null)
  function list(token: Tokens.List, from: number): number {
    let at = from
    for (const item of token.items) {
      const line = find(item.raw, at)
      units.push(promotable(line))
      if (line >= 0) at = line + 1
      for (const child of item.tokens) if (child.type === 'list') at = list(child as Tokens.List, at)
    }
    return at
  }
  let start = 0
  for (const token of markdown.lexer(source) as Token[]) {
    if (token.type === 'paragraph') units.push(token.raw.trim().includes('\n') ? null : promotable(start))
    else if (token.type === 'list') list(token as Tokens.List, start)
    // The top-level tokens' raw texts make up the whole source, so they say where the next one starts.
    start += token.raw.split('\n').length - 1
  }
  return units
}

/** The title a line suggests: without its list mark, checkbox or `[[ ]]` brackets. */
export const title = (line: string): string =>
  line.replace(BOX, '').replace(LIST_MARK, '').replace(/\[\[([^[\]\n]+)\]\]/g, '$1').trim()

/** The notes with a line promoted: its box dropped, `→ <mention>` appended; the wording stays. */
export function promoteLine(source: string, line: number, mention: string): string {
  const lines = source.split('\n')
  lines[line] = `${lines[line].replace(BOX, '$1').trimEnd()} → ${mention}`
  return lines.join('\n')
}

/** The Attendees a line mentions. */
export function attendeesNamed(line: string, attendees: readonly Titled[]): Titled[] {
  const named = findMentions(line).flatMap(resolveMention)
  return attendees.filter((a) => named.some((n) => sameRecord(n, a)))
}
