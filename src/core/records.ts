import { ref } from 'vue'
import { unlinkNodes } from '@/features/diagram/model/links'
import { copyImages, releaseImages } from '@/features/editor/images'
import { keepMentions, renameMentions } from '@/features/editor/mentions'
import { db, markDirty } from './notebook'
import { RECORD_FIELDS, type Field } from './record-fields'
import { setPinned } from '@/features/records/pins'
import { copyChildren, freshOnCopy, removeChildren } from './record-children'
import { RECORD_TYPES, type RecordType } from './record-types'
import { captureDeleted, rememberDeleted } from './undo-delete'

export type Value = string | number | null
export type Rec = {
  id: number
  title: string
  notes: string
  created_at: string
  updated_at: string
} & Record<string, Value>
export type RecordRef = { type: RecordType; id: number }
/** A Record with its title: what searches, pickers and Mentions pass around. */
export type Titled = RecordRef & { title: string }
export type Tag = { id: number; name: string }
/** What callers may pass for a field; booleans are stored as 0/1. */
export type Patch = Record<string, Value | boolean | undefined>

/**
 * The refresh signal: SQL writes are invisible to Vue, so every read here
 * depends on it and every write bumps it through `changed()`.
 */
export const revision = ref(0)
/**
 * Bumped by `changed('text')`: a notes or other markdown edit, which lists, counts and titles
 * don't show. Only the reads that show text (a Record's page, search) depend on it, so typing
 * doesn't refresh the rest of the app.
 */
export const textRevision = ref(0)
// Plain copies for caches: reading them does not make a computed depend on them.
let texts = 0
let titleVersion = 0

/**
 * Call after any write to the database: refreshes the UI and schedules a save.
 * `what` narrows what the write may have changed: 'text' only notes and other markdown text
 * of existing Records; 'keep-titles' anything but a Record's title or existence.
 */
export function changed(what: 'any' | 'keep-titles' | 'text' = 'any') {
  texts++
  textRevision.value++
  if (what !== 'text') revision.value++
  if (what === 'any') titleVersion++
  markDirty()
}

/** Runs a query and returns its rows as objects. Reactive: re-runs in a computed after `changed()`, but not after `changed('text')`. */
export function rows<T = Record<string, Value>>(sql: string, params: Value[] = []): T[] {
  void revision.value
  const [result] = db.value!.exec(sql, params)
  if (!result) return []
  return result.values.map(
    (v) => Object.fromEntries(result.columns.map((c, i) => [c, v[i]])) as T,
  )
}

/** Like `rows`, for reads that show text: also re-runs after `changed('text')`. */
export function textRows<T = Record<string, Value>>(sql: string, params: Value[] = []): T[] {
  void textRevision.value
  return rows<T>(sql, params)
}

/** Changes on every write, text included; for caches that hold text. Not reactive. */
export const textVersion = () => texts
/** Changes when a Record's title, or whether it exists, may have changed, or text was rewritten behind its updated_at. Not reactive. */
export const titlesVersion = () => titleVersion

/** A title as it is compared: trimmed and lower-cased in JS, because SQLite's `nocase` only folds ASCII. */
export const foldTitle = (s: string) => s.trim().toLocaleLowerCase()
/** Whether two titles are the same ignoring case. */
export const sameTitle = (a: string, b: string) => foldTitle(a) === foldTitle(b)
/** Whether two refs point at the same Record. */
export const sameRecord = (a: RecordRef, b: RecordRef) => a.type === b.type && a.id === b.id
// One collator for every comparison: localeCompare with options builds a new one per call, which dominated sorting thousands of titles.
const collator = new Intl.Collator(undefined, { sensitivity: 'base' })
/** Compares two titles ignoring case, as the lists order them. */
export const compareTitles = collator.compare
/** Orders Records by title ignoring case, then id. */
export const byTitle = (a: Titled, b: Titled) => compareTitles(a.title, b.title) || a.id - b.id

let depth = 0
/**
 * Runs `work` in one transaction: all of its writes or none. A call inside
 * another joins the outer transaction. `work` must not await.
 */
export function transaction<T>(work: () => T): T {
  if (depth) return work()
  const d = db.value!
  d.run('begin')
  depth++
  try {
    const result = work()
    d.run('commit')
    return result
  } catch (e) {
    d.run('rollback')
    // Writes inside `work` already bumped `revision`; readers must see them gone.
    changed()
    throw e
  } finally {
    depth--
  }
}

type TitleIndex = { db: unknown; version: number; all: Titled[]; byFold: Map<string, Titled[]>; byKey: Map<string, Titled> }
let titles: TitleIndex | undefined
const ORD = new Map<string, number>(RECORD_TYPES.map(({ type }, i) => [type, i]))
const inOrder = (a: Titled, b: Titled) => ORD.get(a.type)! - ORD.get(b.type)! || a.id - b.id
const recordKey = (r: RecordRef) => `${r.type}:${r.id}`
function index(t: TitleIndex, r: Titled) {
  const same = t.byFold.get(foldTitle(r.title))
  if (same) same.push(r)
  else t.byFold.set(foldTitle(r.title), [r])
  t.byKey.set(recordKey(r), r)
}
// Built once per change of titles, not per write: a write that keeps the titles keeps it.
function titleIndex(): TitleIndex {
  void revision.value
  if (titles?.db !== db.value || titles.version !== titleVersion) {
    const all = rows<Titled & { ord?: number }>(
      RECORD_TYPES.map(({ type }, i) => `select ${i} as ord, '${type}' as type, id, title from ${type}`).join(
        ' union all ',
      ) + ' order by ord, id',
    ).map(({ type, id, title }) => ({ type, id, title }))
    titles = { db: db.value, version: titleVersion, all, byFold: new Map(), byKey: new Map() }
    for (const r of all) index(titles, r)
  }
  return titles
}
/** Every Record's title, in sidebar order then by id. Reactive like `rows`; treat the array as read-only. */
export const recordTitles = (): Titled[] => titleIndex().all
/** The Records with this title ignoring case, in sidebar order then by id. Reactive like `rows`. */
export const titled = (title: string): readonly Titled[] => titleIndex().byFold.get(foldTitle(title)) ?? []
/** A Record's title, or undefined when it does not exist. Reactive like `rows`. */
export const titleOf = (r: RecordRef): string | undefined => titleIndex().byKey.get(recordKey(r))?.title

// Types reach SQL as table names, and can come from stored rows, so they are checked.
function table(type: RecordType): RecordType {
  if (!RECORD_TYPES.some((t) => t.type === type)) throw new Error(`Unknown Record type: ${type}`)
  return type
}

const now = () => new Date().toISOString()
/** Today in the user's time zone, as YYYY-MM-DD. */
export const today = () => new Date().toLocaleDateString('sv')

const TITLE: Field = { name: 'title', label: 'Title', kind: 'text', required: true }
const NOTES: Field = { name: 'notes', label: 'Notes', kind: 'markdown', required: true }

// The automatic timestamps: `stamp` is set while `field` holds `value`, which counts as closed.
const CLOSED: Partial<Record<RecordType, { field: string; value: Value; stamp: string }>> = {
  task: { field: 'done', value: 1, stamp: 'done_at' },
  project: { field: 'status', value: 'done', stamp: 'done_at' },
  open_question: { field: 'status', value: 'answered', stamp: 'answered_at' },
}

/** Whether a Task is done, a Project is done or an Open question is answered. */
export function isClosed(type: RecordType, record: Record<string, Value>): boolean {
  const rule = CLOSED[type]
  return !!rule && record[rule.field] === rule.value
}

// Validates a patch and turns it into column values. Throws with a message fit for the user.
function normalize(type: RecordType, patch: Patch): Record<string, Value> {
  const fields = [TITLE, NOTES, ...RECORD_FIELDS[type].fields]
  const out: Record<string, Value> = {}
  for (const [name, raw] of Object.entries(patch)) {
    if (raw === undefined) continue
    const field = fields.find((f) => f.name === name)
    if (!field) throw new Error(`${RECORD_FIELDS[type].singular} has no field "${name}"`)
    if (field.kind === 'checkbox') {
      out[name] = raw ? 1 : 0
      continue
    }
    // Markdown (Notes, an Open question's Answer) and code are saved per keystroke and keep their whitespace: trimming would eat the space being typed.
    const value = raw === null ? '' : field.kind === 'markdown' || field.kind === 'code' ? String(raw) : String(raw).trim()
    if (field.options && !field.options.includes(value))
      throw new Error(`${field.label} must be one of: ${field.options.join(', ')}`)
    if (field.required && name !== 'notes' && !value) throw new Error(`${field.label} is required`)
    out[name] = value || (field.required ? '' : null)
  }
  return out
}

/**
 * Creates a Record and returns its id. Only the title is needed: a required
 * field left out of `fields` starts empty for the user to fill in on the page.
 * A Journal entry's date defaults to today and its title to "<date> <kind>".
 */
export function createRecord(type: RecordType, title: string, fields: Patch = {}): number {
  const patch: Patch = { ...fields }
  if (type === 'journal_entry') {
    patch.date ||= today()
    title = title.trim() || `${patch.date} ${patch.kind ?? 'log'}`
  }
  const values = normalize(type, { ...patch, title })
  for (const f of RECORD_FIELDS[type].fields) if (f.required) values[f.name] ??= ''
  const rule = CLOSED[type]
  if (rule && values[rule.field] === rule.value) values[rule.stamp] = now()

  return transaction(() => {
    const top = retired?.db === db.value && retired.top[type]
    if (top) values.id = Math.max(top, rows<{ id: number }>(`select max(id) as id from ${table(type)}`)[0].id ?? 0) + 1
    const columns = Object.keys(values)
    // Mentions of a Record that already has this title keep pointing at it.
    const rewrote = keepMentions(String(values.title))
    db.value!.run(
      `insert into ${table(type)} (${columns.join(', ')}) values (${columns.map(() => '?').join(', ')})`,
      Object.values(values),
    )
    const id = db.value!.exec('select last_insert_rowid()')[0].values[0][0] as number
    // The title index takes the new Record in place, so creating many in a row does not re-read every title.
    const t = titles?.db === db.value && titles.version === titleVersion ? titles : undefined
    if (t) {
      const added = { type, id, title: String(values.title) }
      // Binary search for its place: the list is in sidebar order then by id.
      let [lo, hi] = [0, t.all.length]
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (inOrder(t.all[mid], added) < 0) lo = mid + 1
        else hi = mid
      }
      const at = lo
      t.all = [...t.all.slice(0, at), added, ...t.all.slice(at)]
      index(t, added)
      t.byFold.get(foldTitle(added.title))!.sort(inOrder)
    }
    changed(rewrote ? 'any' : 'keep-titles')
    return id
  })
}

/**
 * Creates "<title> copy" with the Record's fields, notes, Tags and its own copies of the Images in its notes, and returns its id.
 * The copy starts open (not done, not answered, no answer) and has no Relations and no pin.
 * A Diagram's canvas is copied as it is: its linked Nodes point at the same Records, which is what a link is.
 * What another module keeps for the type (a Questionnaire's Items) is copied through `record-children`.
 */
export function duplicateRecord(type: RecordType, id: number): number {
  const source = getRecord(type, id)
  if (!source) throw new Error('That Record no longer exists')
  const rule = CLOSED[type]
  const skip = [isClosed(type, source) && rule!.field, type === 'open_question' && 'answer', ...freshOnCopy(type)]
  const fields: Patch = { notes: source.notes }
  // An empty field stays out: a required one would be refused, and the copy starts as empty anyway.
  for (const f of RECORD_FIELDS[type].fields)
    if (!skip.includes(f.name) && source[f.name] !== null && source[f.name] !== '') fields[f.name] = source[f.name]
  return transaction(() => {
    const copy = createRecord(type, `${source.title} copy`, fields)
    // The copy's texts get Images of their own. Written straight to the row: the copy stays as fresh as a new Record.
    for (const [column, text] of Object.entries(fields)) {
      const own = typeof text === 'string' ? copyImages(text, { type, id: copy }) : text
      if (own !== text) db.value!.run(`update ${table(type)} set ${column} = ? where id = ?`, [own as string, copy])
    }
    for (const tag of recordTags(type, id)) addTag(type, copy, tag.name)
    copyChildren(type, id, copy)
    return copy
  })
}

/** The id of today's Journal entry of kind log (the earliest, if there are several), or null if there is none. Reactive like `rows`. */
export const todaysLogId = (): number | null =>
  rows<{ id: number }>("select id from journal_entry where date = ? and kind = 'log' order by id limit 1", [today()])[0]
    ?.id ?? null

/** The id of today's Journal entry of kind log, started now if there is none. */
export const todaysLog = (): number => todaysLogId() ?? createRecord('journal_entry', '', { kind: 'log' })

/** Every Record (of the type `only`, if given) with an empty required field, by title, with the label of the first such field. No column says so: it follows from `RECORD_FIELDS`. */
export function incompleteRecords(only?: RecordType): (Titled & { missing: string })[] {
  const selects = RECORD_TYPES.filter(({ type }) => !only || type === only).flatMap(({ type }) => {
    const required = RECORD_FIELDS[type].fields.filter((f) => f.required)
    if (!required.length) return []
    const empty = (f: Field) => `coalesce(${f.name}, '') = ''`
    const missing = `case ${required.map((f) => `when ${empty(f)} then '${f.label}'`).join(' ')} end`
    return `select '${type}' as type, id, title, ${missing} as missing from ${type} where ${required.map(empty).join(' or ')}`
  })
  return selects.length ? rows<Titled & { missing: string }>(selects.join(' union all ')).sort(byTitle) : []
}

export const getRecord = (type: RecordType, id: number): Rec | null =>
  textRows<Rec>(`select * from ${table(type)} where id = ?`, [id])[0] ?? null

const ORDER: Partial<Record<RecordType, string>> = {
  task: 'done, due is null, due,',
  open_question: "status = 'answered',",
  journal_entry: 'date desc, id desc,',
}

/**
 * A type's Records in list order: open Tasks and Open questions first, the Journal latest first.
 * `texts: false` leaves out notes and the other long texts (they read as ''), for lists that only show fields.
 */
export function listRecords(type: RecordType, { texts = true } = {}): Rec[] {
  const short = ['id', 'title', "'' as notes", 'created_at', 'updated_at', CLOSED[type]?.stamp ?? [], RECORD_FIELDS[type].fields.flatMap((f) => (isText(type, f.name) || f.kind === 'hidden' ? [] : [f.name]))]
  return rows<Rec>(`select ${texts ? '*' : short.flat().join(', ')} from ${table(type)} order by ${ORDER[type] ?? ''} title collate nocase, id`)
}

/** Saves the given fields, bumps `updated_at` and keeps `done_at`/`answered_at` in step. */
export function updateRecord(type: RecordType, id: number, patch: Patch) {
  const values = normalize(type, patch)
  const rule = CLOSED[type]
  if (rule && rule.field in values) {
    const closes = values[rule.field] === rule.value
    // The timestamp only changes when the Record actually closes or reopens.
    if (closes !== isClosed(type, getRecord(type, id) ?? {})) values[rule.stamp] = closes ? now() : null
  }
  values.updated_at = now()
  const renamed = 'title' in values && values.title !== getRecord(type, id)?.title
  transaction(() => {
    // A rename also rewrites every Mention of the Record, in the same transaction.
    if (renamed) renameMentions({ type, id }, String(values.title))
    db.value!.run(
      `update ${table(type)} set ${Object.keys(values)
        .map((c) => `${c} = ?`)
        .join(', ')} where id = ?`,
      [...Object.values(values), id],
    )
  })
  changed(renamed ? 'any' : Object.keys(patch).every((name) => isText(type, name)) ? 'text' : 'keep-titles')
}

/** Whether a field holds long text: notes, an Open question's answer, code. */
const isText = (type: RecordType, name: string) =>
  name === 'notes' || RECORD_FIELDS[type].fields.some((f) => f.name === name && (f.kind === 'markdown' || f.kind === 'code'))

const DROP_UNUSED_TAGS = 'delete from tag where id not in (select tag_id from record_tag)'

// SQLite hands the highest id out again once its row is gone. Undo delete puts a Record back under its id,
// so while the Notebook stays open a new Record's id starts above every deleted one of its type.
let retired: { db: unknown; top: Partial<Record<RecordType, number>> } | undefined

/**
 * Deletes a Record with its Relations, Tag links, Images and its children in `record-children` (a Questionnaire's Items),
 * which SQLite can't cascade (ADR 0001), and unlinks its Nodes.
 * `undoDelete` can take the last few deletes back, unless `undoable` is false (taking back a Record just made).
 */
export function deleteRecord(type: RecordType, id: number, { undoable = true } = {}) {
  const d = db.value!
  if (retired?.db !== d) retired = { db: d, top: {} }
  retired.top[type] = Math.max(retired.top[type] ?? 0, id)
  const deleted = transaction(() => {
    const deleted = captureDeleted({ type, id })
    unlinkNodes({ type, id })
    releaseImages({ type, id })
    d.run(
      'delete from relation where (from_type = ? and from_id = ?) or (to_type = ? and to_id = ?)',
      [type, id, type, id],
    )
    d.run('delete from record_tag where type = ? and id = ?', [type, id])
    d.run(DROP_UNUSED_TAGS)
    setPinned({ type, id }, false)
    removeChildren(type, id)
    d.run(`delete from ${table(type)} where id = ?`, [id])
    return deleted
  })
  if (undoable) rememberDeleted(deleted)
  changed()
}

/** Every Tag, by name, with how many Records have it. A Tag exists only while some Record has it. */
export const listTags = (): (Tag & { count: number })[] =>
  rows(
    `select id, name, (select count(*) from record_tag rt where rt.tag_id = tag.id) as count
     from tag order by name collate nocase`,
  )

const OPEN: Partial<Record<RecordType, string>> = { task: 'where done = 0', open_question: "where status = 'open'" }

/** The sidebar's number per type: every Record, but only the open Tasks and Open questions. */
export const recordCounts = (): Record<RecordType, number> =>
  Object.fromEntries(
    rows<{ type: RecordType; n: number }>(
      RECORD_TYPES.map(({ type }) => `select '${type}' as type, count(*) as n from ${type} ${OPEN[type] ?? ''}`).join(
        ' union all ',
      ),
    ).map((r) => [r.type, r.n]),
  ) as Record<RecordType, number>

export const recordTags = (type: RecordType, id: number): Tag[] =>
  rows<Tag>(
    `select t.id, t.name from tag t join record_tag rt on rt.tag_id = t.id
     where rt.type = ? and rt.id = ? order by t.name collate nocase`,
    [type, id],
  )

/** Adds a Tag to a Record, reusing an existing Tag whose name matches ignoring case. */
export function addTag(type: RecordType, id: number, name: string) {
  name = name.trim()
  if (!name) return
  const d = db.value!
  d.run('insert into tag (name) select ? where not exists (select 1 from tag where name = ? collate nocase)', [name, name])
  d.run(
    'insert or ignore into record_tag (tag_id, type, id) select id, ?, ? from tag where name = ? collate nocase',
    [table(type), id, name],
  )
  changed('keep-titles')
}

export function removeTag(type: RecordType, id: number, tagId: number) {
  db.value!.run('delete from record_tag where tag_id = ? and type = ? and id = ?', [tagId, type, id])
  db.value!.run(DROP_UNUSED_TAGS)
  changed('keep-titles')
}

/** Every Record with the Tag, across all types, by title. */
export function recordsWithTag(tagId: number): Titled[] {
  const tagged = new Set(
    rows<RecordRef>('select type, id from record_tag where tag_id = ?', [tagId]).map((r) => `${r.type}:${r.id}`),
  )
  return recordTitles()
    .filter((r) => tagged.has(`${r.type}:${r.id}`))
    .sort(byTitle)
}
