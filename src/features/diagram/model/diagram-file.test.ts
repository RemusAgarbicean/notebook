import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { RECORD_TYPES } from '@/core/record-types'
import { BORDER_NAMES, BORDER_WIDTHS } from './borders'
import { FILL_NAMES } from './fills'
import { SHAPE_NAMES } from './shapes'
import { EDGE_COLORS, EDGE_WIDTHS, edgeOptions, parseCanvas } from './canvas'
import { dividerEnds, lineOptions, type Ends } from './divider'
import { guessSize, readDiagramFile, writeDiagramFile, type FindRecord, type ImportedDiagram } from './diagram-file'
import { parentsOf } from './arrange'
import { EASING_NAMES, EFFECT_NAMES, VARIANTS } from './animation'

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
    'nodes[1].id: "a" is already the id of another Node',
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
  expect(imported.counts).toEqual({ nodes: 2, frames: 0, texts: 2, dividers: 0, edges: 1, cues: 0 })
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

test('the animated example imports cleanly: every Cue read, Captions over the view, its last Step looping', () => {
  const imported = readDiagramFile(skill('example-animated.json'), none) as ImportedDiagram
  if ('errors' in imported) throw new Error((imported as { errors: string[] }).errors.join('\n'))
  const file = JSON.parse(skill('example-animated.json'))
  const animation = parseCanvas(imported.canvas).animation as { target?: { kind: string }; pause?: boolean; loop?: boolean }[]
  expect(animation).toHaveLength(file.animation.length)
  expect(animation.filter((c) => c.target?.kind === 'view')).toHaveLength(4)
  expect(animation.at(-1)).toMatchObject({ pause: true, loop: true })
})

test('the example in the agent skill imports cleanly, its Animation too, laid out with no two Nodes on top of each other', () => {
  const imported = readDiagramFile(skill('example.json'), none) as ImportedDiagram
  expect(imported).not.toHaveProperty('errors')
  expect(imported.counts.cues).toBe(7)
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
  const names = [
    ...SHAPE_NAMES,
    ...FILL_NAMES,
    ...BORDER_NAMES,
    ...Object.keys(EDGE_WIDTHS),
    ...Object.keys(BORDER_WIDTHS),
    ...Object.keys(EDGE_COLORS),
    ...RECORD_TYPES.map((t) => t.type),
    ...EFFECT_NAMES,
    ...EASING_NAMES,
    ...VARIANTS.node,
    ...VARIANTS.edge,
  ]
  expect(names.filter((n) => !page.includes(`\`${n}\``) && !page.includes(`"${n}"`))).toEqual([])
})

test('an Animation comes in with its Cues naming Nodes, Frames, Edges and Dividers by their ids in the file', () => {
  const imported = ok({
    nodes: [
      { id: 'req', label: 'Request', x: 0, y: 0 },
      { id: 'ok', label: 'Approve', x: 300, y: 0 },
    ],
    frames: [{ id: 'f', label: 'Buy', x: -20, y: -40, width: 500, height: 200 }],
    dividers: [{ id: 'line', x1: 0, y1: 300, x2: 400, y2: 300 }],
    edges: [{ id: 'flow', from: 'req', to: 'ok' }],
    animation: [
      { target: 'req', effect: 'appear', variant: 'grow' },
      { target: 'flow', effect: 'token', start: 'with', repeat: 'end', color: 'red' },
      { pause: true },
      { target: 'ok', effect: 'color', color: 'green', start: 1.5, duration: 2 },
      { target: 'line', effect: 'color', color: 'blue' },
      { target: 'f', effect: 'glow', easing: 'linear' },
    ],
  })
  expect(imported.counts.cues).toBe(5)
  expect(parseCanvas(imported.canvas).animation).toEqual([
    { id: '1', target: { kind: 'node', id: '1' }, effect: 'appear', variant: 'grow' },
    { id: '2', target: { kind: 'edge', id: '1' }, effect: 'token', start: 'with', color: 'red', repeat: 'end' },
    { id: '3', pause: true },
    { id: '4', target: { kind: 'node', id: '2' }, effect: 'color', start: { at: 1.5 }, duration: 2, color: 'green' },
    { id: '5', target: { kind: 'node', id: '4' }, effect: 'color' },
    { id: '6', target: { kind: 'node', id: '3' }, effect: 'glow', easing: 'linear' },
  ])
})

test('every mistake in an Animation is reported, each with where it is', () => {
  expect(
    errors({
      nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
      edges: [{ id: 'e', from: 'a', to: 'b' }, { id: 'a', from: 'a', to: 'b' }],
      animation: [
        { target: 'zz', effect: 'appear' },
        { target: 'a', effect: 'flow' },
        { target: 'a', effect: 'explode' },
        { target: 'e', effect: 'appear', variant: 'grow', scale: 2 },
        { target: 'a', effect: 'pulse', repeat: 0, start: 'before', delay: -1, duration: 0 },
        { target: 'a', effect: 'color', color: 'navy' },
        { target: 'a' },
        { pause: 'yes' },
      ],
    }),
  ).toEqual([
    'edges[1].id: "a" is already the id of another Node',
    'animation[0].target: "zz" isn\'t the id of a Node, Frame, Text, Divider or Edge',
    'animation[1].effect: "flow" doesn\'t apply to a Node; it can take "appear", "disappear", "color", "size", "pulse", "glow", "shake", "bounce", "spin", "blink", "spotlight", "move", "callout"',
    expect.stringMatching(/^animation\[2\]\.effect: should be one of "appear"/),
    'animation[3].variant: should be one of "draw", "fade"',
    'animation[3].scale: is for "size", "token" only',
    'animation[4].start: should be "after", "with" or a number of seconds from the start of its Step',
    "animation[4].delay: can't be less than 0",
    'animation[4].duration: should be more than 0',
    'animation[4].repeat: should be "end" or a whole number of times, 1 or more',
    expect.stringMatching(/^animation\[5\]\.color: should be one of "grey", "red"/),
    'animation[6].effect: is required',
    'animation[7].pause: should be true',
  ])
})

test('the new options: each checked, a Caption names no target, a curve of its own, a looping Pause', () => {
  expect(
    errors({
      nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
      edges: [{ id: 'e', from: 'a', to: 'b' }],
      animation: [
        { target: 'e', effect: 'token', symbol: 'heart', count: 40, reverse: 'yes' },
        { target: 'a', effect: 'caption', text: 'Hi' },
        { effect: 'caption', place: 'left' },
        { target: 'a', effect: 'spotlight', dim: 2, easing: [2, 0, 1, 1] },
        { target: 'a', effect: 'move', dx: 'far', turns: 2 },
        { pause: true, loop: 'on' },
      ],
    }),
  ).toEqual([
    expect.stringMatching(/^animation\[0\]\.symbol: should be one of "dot"/),
    'animation[0].count: should be a whole number from 1 to 12',
    'animation[0].reverse: should be true or false',
    'animation[1].target: is not for a Caption, which shows over the whole view',
    'animation[2].place: should be one of "bottom", "top"',
    expect.stringMatching(/^animation\[3\]\.easing: should be one of "in-out".*\[x1, y1, x2, y2\]/),
    'animation[3].dim: should be a number from 0 (the rest hidden) to 1 (not dimmed)',
    'animation[4].turns: is for "spin" only',
    'animation[4].dx: should be a number of pixels',
    'animation[5].loop: should be true or false',
  ])
  const imported = ok({
    nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }],
    dividers: [{ id: 'line', x1: 0, y1: 0, x2: 100, y2: 0 }],
    animation: [
      { effect: 'caption', text: 'Requests come in', place: 'top', hold: true },
      { target: 'a', effect: 'callout', text: 'Checked here', easing: [0.2, 1.4, 0.6, 1] },
      { target: 'line', effect: 'color', color: 'grey' },
      { pause: true, loop: true },
    ],
  })
  expect(parseCanvas(imported.canvas).animation).toEqual([
    { id: '1', target: { kind: 'view', id: 'view' }, effect: 'caption', text: 'Requests come in', place: 'top', hold: true },
    { id: '2', target: { kind: 'node', id: '1' }, effect: 'callout', easing: [0.2, 1.4, 0.6, 1], text: 'Checked here' },
    { id: '3', target: { kind: 'node', id: '2' }, effect: 'color', color: 'grey' },
    { id: '4', pause: true, loop: true },
  ])
})

test('a Diagram exported to a Diagram file and imported again is the same Diagram, Animation and links included', () => {
  const canvas = {
    nodes: [
      { id: '1', type: 'node', position: { x: 0, y: 0 }, data: { label: 'Request', shape: 'terminator', fill: 'green', border: 'dashed', borderWidth: 'thick' }, sourcePosition: 'right', targetPosition: 'left' },
      { id: '2', type: 'node', position: { x: 300.25, y: 40 }, data: { label: 'old title', recordType: 'system', recordId: 7, width: 180, height: 60 }, sourcePosition: 'right', targetPosition: 'left' },
      { id: '3', type: 'node', position: { x: 600, y: 0 }, data: { label: 'Request' }, sourcePosition: 'right', targetPosition: 'left' },
      { id: '4', type: 'frame', position: { x: -40, y: -60 }, data: { label: 'Buy', fill: 'purple', width: 760, height: 220 }, zIndex: -1 },
      { id: '5', type: 'text', position: { x: 0, y: 300 }, data: { label: '**Notes**\n- one', width: 240 } },
      { id: '6', type: 'divider', position: { x: -8, y: 392 }, data: { x1: 8, y1: 8, x2: 408, y2: 8, color: 'red', dash: true } },
    ],
    edges: [
      { id: '1', source: '1', target: '2', label: 'sends', data: { arrow: 'end', path: 'step', color: 'blue' } },
      { id: '2', source: '2', target: '3', data: {} },
    ],
    viewport: { x: 0, y: 0, zoom: 1 },
    snap: true,
    animation: [
      { id: '1', target: { kind: 'node', id: '1' }, effect: 'appear' },
      { id: '2', target: { kind: 'edge', id: '1' }, effect: 'token', repeat: 3, color: '#123456' },
      { id: '3', pause: true },
      { id: '4', target: { kind: 'node', id: '6' }, effect: 'disappear', start: { at: 0.5 } },
    ],
  }
  const file = writeDiagramFile('Purchase', 'Some notes', canvas as never, (type, id) => (type === 'system' && id === 7 ? 'SAP' : undefined))
  expect(file).toMatchObject({ layout: 'LR', snap: true, nodes: [{ id: 'request' }, { id: 'sap', link: { type: 'system', title: 'SAP' } }, { id: 'request-2' }] })
  const again = readDiagramFile(JSON.stringify(file), (type, title) => (type === 'system' && title === 'SAP' ? 7 : undefined))
  if ('errors' in again) throw new Error(again.errors.join('\n'))
  expect([again.title, again.notes]).toEqual(['Purchase', 'Some notes'])
  const back = parseCanvas(again.canvas)

  // The same things, in the same places and looks; ids are given afresh in the order the file lists them.
  const shape = (c: { nodes: { type?: string; position: object; data?: object }[] }) =>
    [...c.nodes].sort((a, b) => JSON.stringify(a.position).localeCompare(JSON.stringify(b.position))).map((n) => [n.type, n.position, n.data])
  expect(shape(back)).toEqual(shape({ ...canvas, nodes: canvas.nodes.map((n) => (n.id === '2' ? { ...n, data: { ...n.data, label: 'SAP' } } : n)) }))
  const ends = (c: typeof back, id: string) => c.nodes.find((n) => n.id === id)!.data?.label
  expect(back.edges.map((e) => [ends(back, e.source), ends(back, e.target), e.label, e.data])).toEqual([
    ['Request', 'SAP', 'sends', { arrow: 'end', path: 'step', color: 'blue' }],
    ['SAP', 'Request', undefined, {}],
  ])
  expect(back.snap).toBe(true)
  // The Cues point at the same things under their new ids.
  const nodeOf = (id: string) => back.nodes.find((n) => n.id === id)!
  const [appear, token, pause, gone] = back.animation as { target?: { kind: string; id: string } }[]
  expect(nodeOf(appear.target!.id).position).toEqual({ x: 0, y: 0 })
  expect(back.edges.find((e) => e.id === token.target!.id)!.label).toBe('sends')
  expect(token).toMatchObject({ effect: 'token', repeat: 3, color: '#123456' })
  expect(pause).toMatchObject({ pause: true })
  expect(nodeOf(gone.target!.id).type).toBe('divider')
  expect(gone).toMatchObject({ effect: 'disappear', start: { at: 0.5 } })
})

test('a Diagram without an Animation writes none, and Edges and Dividers without Cues get no id', () => {
  const file = writeDiagramFile('T', '', { nodes: [{ id: '1', type: 'node', position: { x: 0, y: 0 }, data: { label: '' } }], edges: [], viewport: { x: 0, y: 0, zoom: 1 } } as never, () => undefined) as Record<string, unknown>
  expect(file).toEqual({ format: 'notebook-diagram', version: 1, title: 'T', layout: 'TB', nodes: [{ id: 'node', label: '', x: 0, y: 0 }] })
})
