import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { RECORD_TYPES } from '@/core/record-types'
import { BORDER_NAMES, BORDER_WIDTHS } from './borders'
import { FILL_NAMES } from './fills'
import { SHAPE_NAMES } from './shapes'
import { EDGE_COLORS, EDGE_WIDTHS, edgeOptions, parseCanvas } from './canvas'
import { dividerEnds, lineOptions, type Ends } from './divider'
import { guessSize, readDiagramFile, type FindRecord, type ImportedDiagram } from './diagram-file'
import { parentsOf } from './arrange'

const none: FindRecord = () => undefined
const file = (more: object) => JSON.stringify({ format: 'notebook-diagram', version: 1, title: 'S2P overview', ...more })
const read = (more: object, find = none) => readDiagramFile(file(more), find)
const ok = (more: object, find = none) => {
  const result = read(more, find)
  if ('errors' in result) throw new Error(result.errors.join('\n'))
  return result as ImportedDiagram
}
const errors = (more: object) => (read(more) as { errors: string[] }).errors

test('a laid-out file keeps every look: shapes, fills, borders, sizes, Frames, Edge options and snap', () => {
  const imported = ok({
    notes: 'From the **workshop**',
    snap: true,
    nodes: [
      { id: 'po', label: 'PO approved?', shape: 'diamond', fill: 'orange', border: 'dashed', x: 0, y: 0, width: 180, height: 84 },
      { id: 'pay', label: 'Pay', fill: '#1d4ed8', x: 300, y: 0 },
    ],
    frames: [{ id: 'f', label: 'Procure', fill: 'purple', border: 'dotted', x: -20, y: -40, width: 600, height: 200 }],
    edges: [{ from: 'po', to: 'pay', label: 'yes', arrow: 'both', line: 'dashed', path: 'step', width: 'thick', color: 'blue' }],
  })
  expect(imported).toMatchObject({ title: 'S2P overview', notes: 'From the **workshop**', counts: { nodes: 2, frames: 1, texts: 0, dividers: 0, edges: 1 }, unlinked: [] })

  const canvas = parseCanvas(imported.canvas)
  expect(canvas.snap).toBe(true)
  expect(canvas.nodes.map((n) => [n.type, n.position, n.data])).toEqual([
    ['node', { x: 0, y: 0 }, { label: 'PO approved?', fill: 'orange', border: 'dashed', shape: 'diamond', width: 180, height: 84 }],
    ['node', { x: 300, y: 0 }, { label: 'Pay', fill: '#1d4ed8' }],
    ['frame', { x: -20, y: -40 }, { label: 'Procure', fill: 'purple', border: 'dotted', width: 600, height: 200 }],
  ])
  expect(canvas.edges[0]).toMatchObject({ source: '1', target: '2', label: 'yes' })
  expect(edgeOptions(canvas.edges[0].data)).toEqual({ arrow: 'both', line: 'dashed', path: 'step', width: 'thick', color: 'blue' })
})

test('an Edge says nothing of its look: it points at its end, thin, grey, solid and curved, as one drawn now', () => {
  const canvas = parseCanvas(ok({ nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'b' }] }).canvas)
  expect(canvas.edges[0].data).toEqual({ arrow: 'end' })
})

test('without positions, the import lays everything out, with each Frame around the Nodes it contains', () => {
  const canvas = parseCanvas(
    ok({
      layout: 'TB',
      nodes: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: `Step ${id}` })),
      frames: [{ id: 'f', label: 'First two', contains: ['a', 'b'] }],
      edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd' }],
    }).canvas,
  )
  const boxes = canvas.nodes.map((n) => ({ id: n.id, ...n.position, width: n.data!.width ?? 80, height: n.data!.height ?? 34, frame: n.type === 'frame' }))
  expect(parentsOf(boxes)).toEqual({ 1: '5', 2: '5' })
  // Top to bottom: each step lower than the one before.
  const ys = canvas.nodes.slice(0, 4).map((n) => n.position.y)
  expect([...ys].sort((p, q) => p - q)).toEqual(ys)
})

test('a link names a Record by type and title; one the Notebook lacks leaves the Node as text, and says so', () => {
  const find: FindRecord = (type, title) => (type === 'system' && title === 'SAP Ariba' ? 7 : undefined)
  const imported = ok(
    {
      nodes: [
        { id: 'a', link: { type: 'system', title: 'SAP Ariba' } },
        { id: 'b', label: 'Coupa', link: { type: 'system', title: 'Coupa' } },
      ],
    },
    find,
  )
  expect(parseCanvas(imported.canvas).nodes.map((n) => n.data)).toEqual([
    { label: 'SAP Ariba', recordType: 'system', recordId: 7 },
    { label: 'Coupa' },
  ])
  expect(imported.unlinked).toEqual(['Coupa'])
})

test('every mistake is reported at once, each with where it is', () => {
  expect(
    errors({
      format: 'mermaid',
      nodes: [{ id: 'a', label: 'A', shape: 'hexagonal', colour: 'red' }, { id: 'a', label: 'Again' }, { id: 'c' }],
      frames: [{ id: 'f', contains: ['zz'] }],
      edges: [{ from: 'a', to: 'f', arrow: 'start' }],
    }),
  ).toEqual([
    'format: should be "notebook-diagram"',
    'nodes[0].colour: isn\'t a field here. Fields: "id", "label", "shape", "fill", "border", "borderWidth", "link", "x", "y", "width", "height"',
    expect.stringMatching(/^nodes\[0\]\.shape: should be one of "rectangle", /),
    'nodes[1].id: "a" is already the id of another Node, Frame or Text',
    'nodes[2].label: is required, unless the Node has a link',
    'frames[0].contains[0]: "zz" isn\'t the id of a Node',
    'edges[0].to: "f" is a Frame; Edges join Nodes',
    'edges[0].arrow: should be one of "none", "end", "both"',
  ])
  expect(errors({ nodes: [{ id: 'a', label: 'A', fill: 'navy' }] })).toEqual([
    'nodes[0].fill: should be one of "grey", "red", "orange", "green", "blue", "purple", or a color as "#rrggbb"',
  ])
})

test('Texts come in as Markdown notes, in a column right of a laid-out drawing, and nothing may connect to them', () => {
  const imported = ok({
    nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
    texts: [
      { id: 'n1', text: '**Assumptions**\n- one approver ', fill: 'grey' },
      { id: 'n2', text: 'Second', width: 300 },
    ],
    edges: [{ from: 'a', to: 'b' }],
  })
  expect(imported.counts).toEqual({ nodes: 2, frames: 0, texts: 2, dividers: 0, edges: 1 })
  const canvas = parseCanvas(imported.canvas)
  const [a, b, n1, n2] = canvas.nodes
  expect([n1.type, n1.data, n2.data]).toEqual(['text', { label: '**Assumptions**\n- one approver', fill: 'grey', width: 240 }, { label: 'Second', width: 300 }])
  expect(n1.position.x).toBeGreaterThan(Math.max(a.position.x, b.position.x) + 80)
  expect(n2.position).toEqual({ x: n1.position.x, y: expect.any(Number) })
  expect(n2.position.y).toBeGreaterThan(n1.position.y)

  expect(errors({ nodes: [{ id: 'a', label: 'A' }], texts: [{ id: 't', text: 'x' }], frames: [{ id: 'f', contains: ['t'] }], edges: [{ from: 'a', to: 't' }] })).toEqual([
    'frames[0].contains[0]: "t" is a Text; a Frame contains Nodes only',
    'edges[0].to: "t" is a Text; Edges join Nodes',
  ])
  expect(errors({ texts: [{ id: 't' }] })).toEqual(['texts[0].text: is required'])
})

test('Dividers come in at the points the file gives, styled as Edges are, and need a placed Diagram', () => {
  const imported = ok({
    nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }],
    dividers: [{ x1: 0, y1: 100, x2: 400, y2: 100, line: 'dashed', color: 'red' }],
  })
  expect(imported.counts).toMatchObject({ nodes: 1, dividers: 1 })
  const d = parseCanvas(imported.canvas).nodes[1]
  expect(d.type).toBe('divider')
  expect(dividerEnds(d.position, d.data as Partial<Ends>)).toEqual([
    { x: 0, y: 100 },
    { x: 400, y: 100 },
  ])
  expect(lineOptions(d.data)).toEqual({ line: 'dashed', width: 'thin', color: 'red' })

  expect(errors({ nodes: [{ id: 'a', label: 'A' }], dividers: [{ x1: 0, y1: 0, x2: 1, y2: 0 }] })).toEqual([
    'dividers: are drawn where x1, y1, x2 and y2 say; give x and y to every Node, Frame and Text too, so the Dividers fall where they should',
  ])
  expect(errors({ dividers: [{ x1: 0, y1: 0, x2: 'far', id: 'd' }] })).toEqual([
    expect.stringMatching(/^dividers\[0\]\.id: isn't a field here/),
    'dividers[0].x2: should be a number',
    'dividers[0].y2: is required',
  ])
})

test('positions are all or nothing, and text that is not JSON says so', () => {
  expect(errors({ nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }, { id: 'b', label: 'B' }] })).toEqual([
    'Positions: give x and y to every Node, Frame and Text, or to none of them and let the import lay them out',
  ])
  expect((readDiagramFile('{ nodes: ', none) as { errors: string[] }).errors[0]).toMatch(/^This isn't JSON: /)
  expect(errors({ title: ' ' })).toEqual(["title: can't be empty"])
})

// Tests run from the repository's root.
const skill = (name: string) => readFileSync(`skills/notebook-diagram/${name}`, 'utf8')

test('the example in the agent skill imports cleanly, laid out with no two Nodes on top of each other', () => {
  const imported = readDiagramFile(skill('example.json'), none) as ImportedDiagram
  expect(imported).not.toHaveProperty('errors')
  const nodes = parseCanvas(imported.canvas).nodes.filter((n) => n.type === 'node')
  // As guessed for the layout: the real sizes are only known once drawn.
  const sizes = Object.fromEntries(nodes.map((n) => [n.id, guessSize(n.data!, {})]))
  const overlaps = nodes.flatMap((a, i) =>
    nodes.slice(i + 1).filter((b) => {
      const [p, q] = [{ ...a.position, ...sizes[a.id] }, { ...b.position, ...sizes[b.id] }]
      return p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height
    }),
  )
  expect(overlaps).toEqual([])
})

test('a Node or Frame may have a thicker border; thin, the default, is not stored', () => {
  const nodes = parseCanvas(
    ok({ nodes: [{ id: 'a', label: 'A', borderWidth: 'thick' }, { id: 'b', label: 'B', borderWidth: 'thin' }], frames: [{ id: 'f', borderWidth: 'medium', contains: ['a'] }] }).canvas,
  ).nodes
  expect(nodes.map((n) => n.data?.borderWidth)).toEqual(['thick', undefined, 'medium'])
  expect(errors({ nodes: [{ id: 'a', label: 'A', borderWidth: 3 }] })).toEqual([expect.stringMatching(/^nodes\[0\]\.borderWidth: /)])
})

test('the agent skill names every shape, fill, border, Edge option and Record type the import takes', () => {
  const page = skill('SKILL.md')
  const names = [...SHAPE_NAMES, ...FILL_NAMES, ...BORDER_NAMES, ...Object.keys(EDGE_WIDTHS), ...Object.keys(BORDER_WIDTHS), ...Object.keys(EDGE_COLORS), ...RECORD_TYPES.map((t) => t.type)]
  expect(names.filter((n) => !page.includes(`\`${n}\``) && !page.includes(`"${n}"`))).toEqual([])
})
