import { ref } from 'vue'
import { db } from '@/core/notebook'
import { PAGE_SECTIONS, type PageSection } from './page-sections'
import { RECORD_FIELDS, type Field } from '@/core/record-fields'
import type { RecordType } from '@/core/record-types'
import { getSetting, setSetting } from '@/core/settings'

// The order of the blocks on a Record page, one order per Record type, kept in the Notebook's settings.

/** A part of the Record page that moves as one: the field rows with their Tags, a long field, a section, the notes. */
export type PageBlock = { key: string; label: string; field?: Field; section?: PageSection }

const sectionsOf = (type: RecordType, slot: PageSection['slot']) =>
  PAGE_SECTIONS.filter((s) => s.slot === slot && (!s.types || s.types.includes(type)))
const sectionBlock = (section: PageSection): PageBlock => ({ key: `section:${section.name}`, label: section.name, section })
const fieldBlock = (field: Field): PageBlock => ({ key: `field:${field.name}`, label: field.label, field })

/** The blocks of a type's page in the order the app ships with. */
export function defaultBlocks(type: RecordType): PageBlock[] {
  const fields = RECORD_FIELDS[type].fields
  return [
    { key: 'fields', label: 'Fields' },
    ...fields.filter((f) => f.kind === 'code').map(fieldBlock),
    ...sectionsOf(type, 'main').map(sectionBlock),
    ...(type === 'diagram' ? [{ key: 'canvas', label: 'Canvas' }] : []),
    { key: 'notes', label: 'Notes' },
    // An Open question's details come before its Answer.
    ...fields.filter((f) => f.kind === 'markdown').map(fieldBlock),
    ...sectionsOf(type, 'below').map(sectionBlock),
  ]
}

/**
 * The keys in the saved order. A saved key the page no longer has is dropped; a block the saved
 * order doesn't know (added by a later version) goes right after the block it follows by default.
 */
export function arrange(defaults: readonly string[], saved: readonly string[]): string[] {
  const out = saved.filter((k, i) => defaults.includes(k) && saved.indexOf(k) === i)
  defaults.forEach((k, i) => {
    if (out.includes(k)) return
    out.splice(i === 0 ? 0 : out.indexOf(defaults[i - 1]) + 1, 0, k)
  })
  return out
}

// getSetting isn't reactive: a save bumps this, so a page shows its new order at once.
const saves = ref(0)
const settingKey = (type: RecordType) => `layout:${type}`

function savedOrder(type: RecordType): string[] {
  try {
    const value: unknown = JSON.parse(getSetting(settingKey(type)) ?? '[]')
    return Array.isArray(value) ? value.filter((k): k is string => typeof k === 'string') : []
  } catch {
    return []
  }
}

/** A type's page blocks in the user's order. Reactive: follows a save and the open Notebook. */
export function pageBlocks(type: RecordType): PageBlock[] {
  void saves.value
  void db.value
  const blocks = defaultBlocks(type)
  const order = arrange(blocks.map((b) => b.key), savedOrder(type))
  return order.map((k) => blocks.find((b) => b.key === k)!)
}

/** Saves a type's block order. */
export function setPageOrder(type: RecordType, keys: readonly string[]) {
  setSetting(settingKey(type), JSON.stringify(keys))
  saves.value++
}

/** Moves a block to where `before` is (to the end when null), and saves the new order. */
export function moveBlock(type: RecordType, key: string, before: string | null) {
  const keys = pageBlocks(type).map((b) => b.key).filter((k) => k !== key)
  const at = before === null ? keys.length : keys.indexOf(before)
  // Dropped on itself, or on a block that isn't there: nothing moves.
  if (at < 0) return
  keys.splice(at, 0, key)
  setPageOrder(type, keys)
}

/** Back to the order the app ships with. */
export const resetPageOrder = (type: RecordType) => setPageOrder(type, defaultBlocks(type).map((b) => b.key))
