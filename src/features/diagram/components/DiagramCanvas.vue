<script setup lang="ts">
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '@vue-flow/controls/dist/style.css'
import '@vue-flow/minimap/dist/style.css'
import '../diagram.css'
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { Position, useVueFlow, VueFlow, type Edge, type GraphNode, type Node } from '@vue-flow/core'
import { MiniMap } from '@vue-flow/minimap'
import { useDebounceFn, useEventListener, useLocalStorage } from '@vueuse/core'
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  Grid3x3,
} from 'lucide-vue-next'
import { ArrowDown, ArrowRight, Clapperboard, FileDown, ClipboardCopy, CodeXml, Frame, ImageDown, Maximize2, Minimize2, Moon, Presentation, Redo2, SeparatorHorizontal, SquareDashedMousePointer, SquareMenu, SquarePlus, Sun, Trash2, Type, Undo2, Unlink } from 'lucide-vue-next'
import { computed, effect, nextTick, onBeforeUnmount, ref, shallowRef, useTemplateRef } from 'vue'
import { focusable, vDialog } from '@/components/ui/dialog'
import { vTooltips } from '@/components/ui/tooltip'
import { db, markDirty } from '@/core/notebook'
import { shortcut } from '@/lib/platform'
import { RECORD_FIELDS } from '@/core/record-fields'
import RecordPicker from '@/features/relations/RecordPicker.vue'
import { RECORD_TYPES, type RecordType } from '@/core/record-types'
import { createRecord, getRecord, updateRecord, type Rec, type Titled } from '@/core/records'
import { align, childPosition, distribute, frameAround, parentsOf, within, type Alignment, type Box } from '@/features/diagram/model/arrange'
import { clipOf, held, hold, pasted, type Clip } from '@/features/diagram/model/clipboard'
import {
  edgeData,
  edgeOptions,
  FRAME_TYPE,
  greyEdge,
  GRID,
  MAX_ZOOM,
  MIN_ZOOM,
  NEW_EDGE_DATA,
  NODE_TYPE,
  TEXT_TYPE,
  DIVIDER_TYPE,
  nextId,
  parseCanvas,
  serialiseCanvas,
  type NodeData,
} from '@/features/diagram/model/canvas'
import { edgeTypes, nodeTypes } from './flow-types'
import { embedHtml } from '@/features/diagram/model/embed'
import { embedSchedule, type EmbedPlayback } from '@/features/diagram/model/embed-animation'
import { writeDiagramFile } from '@/features/diagram/model/diagram-file'
import { useDiagramExport, type ExportTheme } from '@/features/diagram/composables/useDiagramExport'
import { useNotice } from '@/features/diagram/composables/useNotice'
import EdgeDialog, { type EdgeDraft } from './EdgeDialog.vue'
import EmbedDialog from './EmbedDialog.vue'
import { FRAME_SIZE } from './DiagramFrame.vue'
import { TEXT_WIDTH } from './DiagramText.vue'
import LinePicker from './LinePicker.vue'
import { DIVIDER_LENGTH, lineOptions, placeDivider, withLine, type LineOptions } from '@/features/diagram/model/divider'
import BorderPicker from './BorderPicker.vue'
import { storedBorder, storedBorderWidth, type BorderName, type BorderWidth } from '@/features/diagram/model/borders'
import FillPicker from './FillPicker.vue'
import type { Fill } from '@/features/diagram/model/fills'
import { fullScreen } from '@/features/diagram/composables/full-screen'
import { editRequest, gestures } from '@/features/diagram/composables/interaction'
import { linkOf, unlinked, withLiveTitles, withoutDeadLinks } from '@/features/diagram/model/links'
import ShapePicker from './ShapePicker.vue'
import { shapeOf, type ShapeName } from '@/features/diagram/model/shapes'
import { tidy, type Direction } from '@/features/diagram/model/layout'
import { record, redo, startHistory, undo } from '@/features/diagram/model/undo'
import { parseAnimation, prune, resolve, storedAnimation, type Animation, type Target } from '@/features/diagram/model/animation'
import { prefersReducedMotion, provideAnimationLook, usePlayer } from '@/features/diagram/composables/animation-player'
import AnimationTimeline, { type TargetType } from './AnimationTimeline.vue'
import AnimationDock from './AnimationDock.vue'
import AnimationCaptions from './AnimationCaptions.vue'
import DiagramPresentation from './DiagramPresentation.vue'

// The Record page is keyed by Record, so this mounts once per opened Diagram.
const props = defineProps<{ id: number; record: Rec }>()

const flowId = `diagram-${props.id}`
const {
  nodes,
  edges,
  viewport,
  dimensions,
  getSelectedNodes,
  getSelectedEdges,
  addSelectedEdges,
  addSelectedNodes,
  removeSelectedElements,
  screenToFlowCoordinate,
  setCenter,
  onConnectStart,
  onConnectEnd,
  removeNodes,
  removeEdges,
  addNodes,
  addEdges,
  updateNode,
  updateNodeData,
  findEdge,
  findNode,
  setNodes,
  setEdges,
  setViewport,
  toObject,
  fitView,
  onPaneReady,
  onConnect,
  onNodeContextMenu,
  onNodeDragStart,
  onNodeDrag,
  onSelectionDrag,
  onNodeDragStop,
  onSelectionDragStart,
  onSelectionDragStop,
  onEdgeDoubleClick,
  onEdgeContextMenu,
} = useVueFlow(flowId)

// --- Save and restore: the canvas JSON lives in `diagram.canvas` and rides the normal autosave.

const ready = ref(false)
// Each save refreshes the title snapshot of the linked Nodes.
const snapshot = () => {
  const canvas = toObject()
  return serialiseCanvas({ ...canvas, nodes: withLiveTitles(canvas.nodes), snap: snap.value, animation: kept() })
}

// --- The Animation: kept with the canvas, an undo step like any other change. Cues of what was deleted go with it.

const animation = shallowRef<Animation>([])
const exists = (t: Target) => (t.kind === 'node' ? !!findNode(t.id) : !!findEdge(t.id))
const kept = () => storedAnimation(prune(animation.value, exists))
const schedule = computed(() => resolve(animation.value, exists, { reduced: prefersReducedMotion() }))
const player = usePlayer(schedule)
provideAnimationLook(player.frame, computed(() => schedule.value.styles))
const showTimeline = ref(false)
// The Animate dock beside the drawing while the timeline is open, and the Cue or Pause picked in both.
const showDock = ref(true)
// How tall the timeline is, in pixels: dragged by its top edge, and kept for the next Diagram.
const timelineHeight = useLocalStorage('diagram-timeline-height', 224)
const picked = ref<string | null>(null)
const dock = useTemplateRef('dock')
function toDock(at: 'effects' | 'curve' | 'show') {
  showDock.value = true
  nextTick(() => (at === 'effects' ? dock.value?.focusEffects() : at === 'curve' ? dock.value?.focusCurve() : undefined))
}
const isDivider = (id: string) => findNode(id)?.type === DIVIDER_TYPE
const presenting = shallowRef<{ nodes: Node[]; edges: Edge[]; animation: Animation } | null>(null)
function toggleTimeline() {
  showTimeline.value = !showTimeline.value
  if (!showTimeline.value) player.stop()
}
function present() {
  player.stop()
  const { nodes, edges } = parseCanvas(content())
  presenting.value = { nodes, edges, animation: animation.value }
}
// What the timeline calls a Node or an Edge, and what kind of thing it is.
const plain = (text: unknown) => String(text ?? '').replace(/\s+/g, ' ').trim()
function targetName(t: Target): string {
  if (t.kind === 'edge') {
    const e = findEdge(t.id)
    const end = (id?: string) => plain(findNode(id ?? '')?.data.label) || '…'
    return e ? `${end(e.source)} → ${end(e.target)}${e.label ? ` (${plain(e.label)})` : ''}` : 'Edge'
  }
  const n = findNode(t.id)
  const what = { [FRAME_TYPE]: 'Frame', [TEXT_TYPE]: 'Text', [DIVIDER_TYPE]: 'Divider' }[n?.type ?? ''] ?? ''
  const label = n?.type === DIVIDER_TYPE ? '' : plain(linkOf(n?.data) ? getRecord(linkOf(n!.data)!.type, linkOf(n!.data)!.id)?.title : n?.data.label)
  return [what, label.length > 40 ? `${label.slice(0, 40)}…` : label].filter(Boolean).join(' ') || 'Node'
}
const targetType = (t: Target): TargetType =>
  t.kind === 'edge' ? 'edge' : ({ [FRAME_TYPE]: 'frame', [TEXT_TYPE]: 'text', [DIVIDER_TYPE]: 'divider' } as Record<string, TargetType>)[findNode(t.id)?.type ?? ''] ?? 'node'
const selectedTargets = computed((): Target[] => [
  ...getSelectedNodes.value.map((n) => ({ kind: 'node' as const, id: n.id })),
  ...getSelectedEdges.value.map((e) => ({ kind: 'edge' as const, id: e.id })),
])
function selectTarget(t: Target) {
  removeSelectedElements()
  if (t.kind === 'node' && findNode(t.id)) addSelectedNodes([findNode(t.id)!])
  else if (t.kind === 'edge' && findEdge(t.id)) addSelectedEdges([findEdge(t.id)!])
}
// Snap to grid: a choice per Diagram, saved in its canvas. Not an undo step.
const snap = ref(false)
let last = ''
// A restore or a reload swaps the database while this is still mounted: its canvas belongs to the old one.
const loadedFrom = db.value

function save() {
  if (!ready.value || db.value !== loadedFrom) return
  const json = snapshot()
  if (json === last) return
  last = json
  updateRecord('diagram', props.id, { canvas: json })
}

// Not fromObject: it drops a pan of exactly 0. The viewport can only be set once the pane exists.
onPaneReady(() => {
  const saved = parseCanvas(props.record.canvas as string | null)
  setNodes(saved.nodes)
  setEdges(saved.edges)
  setViewport(saved.viewport)
  snap.value = !!saved.snap
  animation.value = parseAnimation(saved.animation, isDivider)
  last = seen = snapshot()
  history.value = startHistory((shown = content()))
  gestures.value = 0
  ready.value = true
})

// Every change to Nodes, Edges or the viewport ends up in `sync`; a drag is saved when it pauses.
const saveSoon = useDebounceFn(save, 300)
let seen = '' // the snapshot as `sync` last saw it
let shown = '' // the content as `sync` last saw it
let drawn = '' // the same without the Animation
// A tab closed or hidden within the pause: the canvas goes into the database now, in time for the Notebook's own save.
useEventListener(window, ['pagehide', 'beforeunload'], save)
useEventListener(document, 'visibilitychange', () => document.visibilityState === 'hidden' && save())
onBeforeUnmount(() => {
  // Its timer would otherwise end a gesture of the next Diagram opened.
  endNudge()
  save()
  fullScreen.value = false
})

// --- Undo and redo: snapshots of the Nodes and Edges, kept while this Diagram is open. Panning and zooming are not steps.

const content = () => serialiseCanvas({ ...toObject(), viewport: {}, animation: kept() })
const history = shallowRef(startHistory(''))
// The canvas as an undo or redo just set it is not a change of its own.
let travelling = false

// Saving and undo steps. Serialising copies every Node, so it waits for a drag to end, and runs once per tick at most.
// An undo step waits for any gesture to end: a drag, a resize or typing a text is one step.
// Snap to grid also applies to drags only: Vue Flow also snaps each Node as it appears, which would move it just by opening.
const dragging = ref(false)
function sync() {
  if (!ready.value || dragging.value) return
  const canvas = toObject()
  // A Cue whose Node or Edge was deleted goes in the same step.
  const pruned = prune(animation.value, exists)
  if (pruned !== animation.value) animation.value = pruned
  const now = serialiseCanvas({ ...canvas, nodes: withLiveTitles(canvas.nodes), snap: snap.value, animation: kept() })
  if (now !== seen) {
    seen = now
    // Not saved from this moment, not only once the pause is over: closing the tab then still asks.
    if (now !== last && db.value === loadedFrom) markDirty()
    saveSoon()
  }
  // A change to the drawing itself ends playback: what is edited is the Diagram as stored.
  const drawing = serialiseCanvas({ ...canvas, viewport: {} })
  if (drawing !== drawn && player.active.value) player.stop()
  drawn = drawing
  const state = serialiseCanvas({ ...canvas, viewport: {}, animation: kept() })
  if (gestures.value || state === shown) return
  shown = state
  history.value = travelling ? { ...history.value, present: state } : record(history.value, state)
  travelling = false
}
let queued = false
let alive = true
onBeforeUnmount(() => (alive = false))
const syncNow = effect(sync, {
  scheduler() {
    if (queued) return
    queued = true
    void Promise.resolve().then(() => {
      queued = false
      if (alive) syncNow()
    })
  },
})
// A dragged Frame takes along what lies in it: each of those keeps its distance to the Frame.
let carried: { node: GraphNode; frame: GraphNode; dx: number; dy: number }[] = []
for (const on of [onNodeDragStart, onSelectionDragStart])
  on(({ nodes: dragged }) => {
    dragging.value = true
    gestures.value++
    const parents = parentsOf(placed())
    const moving = new Set(dragged.map((n) => n.id))
    carried = dragged.filter(isFrame).flatMap((frame) =>
      within(parents, frame.id)
        .filter((id) => !moving.has(id))
        .map((id) => findNode(id)!)
        .map((node) => ({ node, frame, dx: node.position.x - frame.position.x, dy: node.position.y - frame.position.y })),
    )
  })
for (const on of [onNodeDrag, onSelectionDrag])
  on(() => {
    for (const { node, frame, dx, dy } of carried) node.position = { x: frame.position.x + dx, y: frame.position.y + dy }
  })
for (const on of [onNodeDragStop, onSelectionDragStop])
  on(() => {
    dragging.value = false
    carried = []
    gestures.value--
  })

const flowEl = () => root.value?.querySelector<HTMLElement>('.vue-flow')
// Whatever had the focus may be gone or disabled now; the keys must still reach the Diagram, not the page behind it.
const keepFocus = () => nextTick(() => root.value?.contains(document.activeElement) || flowEl()?.focus({ preventScroll: true }))

function travel(step: typeof undo) {
  endNudge()
  const to = step(history.value)
  if (to === history.value) return
  history.value = to
  travelling = true
  const { nodes, edges, animation: cues } = parseCanvas(to.present)
  setNodes(nodes)
  setEdges(edges)
  animation.value = parseAnimation(cues, isDivider)
  keepFocus()
}

// --- Editing

// The selection tool: a drag on the empty canvas draws a box that selects what it touches, instead of moving the view.
// The view still moves with the middle mouse button, or a drag with Space held. Shift+drag boxes in either mode.
const boxSelect = ref(false)

const isFrame = (n: { type?: string }) => n.type === FRAME_TYPE
// A Node proper: not a Frame or a Text. Only these connect, take shapes and link to Records.
const isNode = (n: { type?: string }) => n.type === NODE_TYPE
// A Frame just added has its size before Vue Flow has measured it.
const box = (n: GraphNode): Box => ({
  ...n.position,
  width: n.dimensions.width || n.data.width || 0,
  height: n.dimensions.height || n.data.height || 0,
})
const placed = () => nodes.value.map((n) => ({ id: n.id, ...box(n), frame: isFrame(n) }))
/** The ids with everything that lies in the Frames among them: a Frame takes its contents along. */
function withContents(ids: string[]) {
  const parents = parentsOf(placed())
  return [...new Set(ids.flatMap((id) => [id, ...within(parents, id)]))]
}
const select = (ids: string[]) => {
  removeSelectedElements()
  addSelectedNodes(ids.map((id) => findNode(id)!))
}
// Fitting the drawing in view leaves the bottom free for the controls (about 125px tall) and the minimap.
const FIT = { padding: { top: '32px', right: '32px', bottom: '136px', left: '32px' } as const }

// Brings a spot of the canvas into view when it is outside it.
function reveal({ x, y }: { x: number; y: number }) {
  const { x: left, y: top, zoom } = viewport.value
  const [sx, sy] = [x * zoom + left, y * zoom + top]
  const { width, height } = dimensions.value
  if (sx < 40 || sy < 40 || sx > width - 160 || sy > height - 80) setCenter(x, y, { zoom, duration: 200 })
}

/** Adds a Node, selects it and, when it has no text yet, opens it for typing. */
function newNode(position: { x: number; y: number }, data: NodeData = { label: '' }, more: Partial<Node> = {}) {
  const id = nextId(nodes.value)
  if (!data.label) editText(id)
  addNodes({ id, type: NODE_TYPE, position, data, ...more })
  select([id])
  reveal(position)
  return id
}
// The top-left corner for a new Node whose middle should be at a point of the view (its centre when none is given).
function spot(at?: { clientX: number; clientY: number }) {
  const frame = flowEl()!.getBoundingClientRect()
  const { x, y } = screenToFlowCoordinate(
    at ? { x: at.clientX, y: at.clientY } : { x: frame.left + frame.width / 2, y: frame.top + frame.height / 2 },
  )
  return { x: x - 40, y: y - 17 }
}
// In the middle of the view, stepped so Nodes added in a row don't hide each other.
function addNode(data?: NodeData) {
  const { x, y } = spot()
  const step = (nodes.value.length % 10) * 16
  newNode({ x: x + step, y: y + step }, data)
}
// A Frame around the selected Nodes, or an empty one in the middle of the view. It starts with its title open.
function addFrame() {
  const picked = getSelectedNodes.value.filter((n) => !isFrame(n))
  const { x, y, width, height } = picked.length ? frameAround(picked.map(box)) : { ...spot(), ...FRAME_SIZE }
  const id = nextId(nodes.value)
  editText(id)
  addNodes({ id, type: FRAME_TYPE, position: picked.length ? { x, y } : { x: x - 120, y: y - 80 }, data: { label: '', width, height } })
  select([id])
}
// A Text in the middle of the view, open for writing.
function addText() {
  const id = nextId(nodes.value)
  const { x, y } = spot()
  editText(id)
  addNodes({ id, type: TEXT_TYPE, position: { x: x - TEXT_WIDTH / 2 + 40, y }, data: { label: '', width: TEXT_WIDTH } })
  select([id])
}
// A level Divider across the middle of the view, selected so its ends can be dragged at once.
function addDivider() {
  const id = nextId(nodes.value)
  const { x, y } = spot()
  const { position, ends } = placeDivider({ x: x + 40 - DIVIDER_LENGTH / 2, y: y + 17 }, { x: x + 40 + DIVIDER_LENGTH / 2, y: y + 17 })
  addNodes({ id, type: DIVIDER_TYPE, position, data: ends })
  select([id])
}
// A Node linked to the Record; one that is on the Diagram already is simply there twice.
const addRecord = ({ type, id, title }: Titled) => addNode({ label: title, recordType: type, recordId: id })
function onDoubleClick(e: MouseEvent) {
  if ((e.target as Element).classList.contains('vue-flow__pane')) newNode(spot(e))
}

// Opens a new Node's text for typing. Adding it and typing its text are one undo step: the Node ends the gesture.
function editText(id: string) {
  gestures.value++
  editRequest.value = id
}

const newEdge = (ends: { source: string; target: string }) => greyEdge({ ...ends, id: nextId(edges.value), data: { ...NEW_EDGE_DATA } })
// A connection let go over the empty canvas makes the Node it should end at.
let connecting: { nodeId?: string; handleType?: string } | null = null
onConnectStart((from) => (connecting = from))
onConnect(({ source, target }) => {
  // Vue Flow makes the Node with the source handle the source. The Edge should point the way it was drawn: from the Node the drag began at.
  const drawnBackwards = connecting?.handleType === 'target'
  connecting = null
  addEdges(newEdge(drawnBackwards ? { source: target, target: source } : { source, target }))
})
onConnectEnd((event) => {
  const from = connecting
  connecting = null
  const at = event && ('changedTouches' in event ? event.changedTouches[0] : event)
  if (!from?.nodeId || !at || !(at.target as Element).classList?.contains('vue-flow__pane')) return
  const id = newNode(spot(at))
  addEdges(newEdge({ source: from.nodeId, target: id }))
})

// Tab: a child of the selected Node, placed the way Tidy last ran (or the way the Node already points).
let lastTidy: Direction = 'LR'
function addChild(parent: GraphNode) {
  const direction = parent.sourcePosition === Position.Right ? 'LR' : parent.sourcePosition === Position.Bottom ? 'TB' : lastTidy
  const children = edges.value.filter((e) => e.source === parent.id).flatMap((e) => findNode(e.target) ?? [])
  const sides = direction === 'LR' ? { targetPosition: Position.Left, sourcePosition: Position.Right } : {}
  if (direction === 'LR') updateNode(parent.id, { sourcePosition: Position.Right })
  const id = newNode(childPosition(box(parent), children.map(box), direction), { label: '' }, sides)
  addEdges(newEdge({ source: parent.id, target: id }))
}

// --- Copy, cut, paste and duplicate, with the Diagram's own clipboard.

function selection() {
  const { nodes, edges } = parseCanvas(content())
  return clipOf(nodes, edges, withContents(selectedIds()))
}
function add(clip: Clip) {
  addNodes(clip.nodes as Node[])
  addEdges((clip.edges as Edge[]).map(greyEdge))
  select(clip.nodes.map((n) => n.id))
  keepFocus()
}
function copy() {
  if (selectedIds().length) hold(selection(), loadedFrom)
  pastes = 0
}
function cut() {
  copy()
  removeNodes(withContents(selectedIds()))
  keepFocus()
}
// Each paste of the same clip lands a step further on.
let pastes = 0
function paste() {
  const copied = held(loadedFrom)
  if (!copied?.nodes.length) return
  // A Record deleted since the copy must not get a Node pointing at its id.
  const clip = { ...copied, nodes: withoutDeadLinks(copied.nodes as (Clip['nodes'][number] & { data?: NodeData })[]) }
  // Its top-left Node goes near the middle of the view.
  const { x, y } = spot()
  const step = pastes++ * 16 - 60
  add(pasted(clip, nodes.value, edges.value, {
    x: x + step - Math.min(...clip.nodes.map((n) => n.position.x)),
    y: y + step - Math.min(...clip.nodes.map((n) => n.position.y)),
  }))
}
const duplicate = () => selectedIds().length && add(pasted(selection(), nodes.value, edges.value, { x: 24, y: 24 }))

// --- Arranging by hand: align and distribute the selected Nodes. A Frame takes its contents along.

function arrange(corners: Record<string, { x: number; y: number }>) {
  const parents = parentsOf(placed())
  for (const [id, to] of Object.entries(corners)) {
    const node = findNode(id)!
    const [dx, dy] = [to.x - node.position.x, to.y - node.position.y]
    node.position = to
    for (const inner of within(parents, id).filter((c) => !(c in corners)).map((c) => findNode(c)!))
      inner.position = { x: inner.position.x + dx, y: inner.position.y + dy }
  }
}
const pickedBoxes = () => getSelectedNodes.value.map((n) => ({ id: n.id, ...box(n) }))
const ALIGNMENTS: [Alignment, string, typeof Grid3x3][] = [
  ['left', 'Align left', AlignStartVertical],
  ['center', 'Align centre', AlignCenterVertical],
  ['right', 'Align right', AlignEndVertical],
  ['top', 'Align top', AlignStartHorizontal],
  ['middle', 'Align middle', AlignCenterHorizontal],
  ['bottom', 'Align bottom', AlignEndHorizontal],
]

const DISTRIBUTIONS: ['x' | 'y', string, typeof Grid3x3][] = [
  ['x', 'Distribute horizontally', AlignHorizontalDistributeCenter],
  ['y', 'Distribute vertically', AlignVerticalDistributeCenter],
]

// The arrow keys move the selection: a small step, a larger one with Shift. Held down, the moves are one undo step.
const NUDGE = 4
let nudging = false
function endNudge() {
  if (nudging) gestures.value--
  nudging = false
}
const nudgeSoonOver = useDebounceFn(endNudge, 400)
function onNudge(e: KeyboardEvent) {
  const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (!by || !getSelectedNodes.value.length || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
  // Vue Flow's own arrow keys (another step, and only with the focus on a Node) are not to run as well.
  e.preventDefault()
  e.stopPropagation()
  if (!nudging) gestures.value++
  nudging = true
  // With snap to grid on, a step is a grid square.
  const step = (snap.value ? GRID : NUDGE) * (e.shiftKey ? 4 : 1)
  for (const n of withContents(selectedIds()).map((id) => findNode(id)!))
    n.position = { x: n.position.x + by[0] * step, y: n.position.y + by[1] * step }
  nudgeSoonOver()
}

// The Edge dialog: its label and how it is drawn. A double-click or a right-click on an Edge opens it, and so do
// Enter, F2 and the context-menu key on a selected one.
const labelling = ref<({ id: string } & EdgeDraft) | null>(null)
const editLabel = (edge: { id: string; label?: unknown; data?: unknown }) =>
  (labelling.value = { id: edge.id, text: String(edge.label ?? ''), ...edgeOptions(edge.data) })
onEdgeDoubleClick(({ edge }) => editLabel(edge))
onEdgeContextMenu(({ event, edge }) => {
  event.preventDefault()
  editLabel(edge)
})
// The focus was on an Edge or the canvas; it goes back into the Diagram, so its keys go on working.
function closeEdgeDialog() {
  labelling.value = null
  keepFocus()
}
function deleteEdge() {
  removeEdges([labelling.value!.id])
  closeEdgeDialog()
}
function saveLabel({ text, ...options }: EdgeDraft) {
  const { id } = labelling.value!
  closeEdgeDialog()
  const edge = findEdge(id)
  if (!edge) return
  edge.label = text.trim() || undefined
  edge.data = edgeData(options)
}
function setLine(ids: string[], change: Partial<LineOptions>) {
  for (const id of ids) {
    const n = findNode(id)
    if (n?.type === DIVIDER_TYPE) n.data = withLine(n.data, { ...lineOptions(n.data), ...change })
  }
}
function setFill(ids: string[], fill: Fill | null) {
  // An undefined fill is left out of the saved JSON.
  for (const id of ids) updateNodeData(id, { fill: fill ?? undefined })
}
// A solid border is the default, so it is left out of the saved JSON. Frames take one too.
function setBorder(ids: string[], border: BorderName) {
  for (const id of ids) updateNodeData(id, { border: storedBorder(border) })
}
function setBorderWidth(ids: string[], width: BorderWidth) {
  for (const id of ids) if (findNode(id)?.type !== TEXT_TYPE && findNode(id)?.type !== DIVIDER_TYPE) updateNodeData(id, { borderWidth: storedBorderWidth(width) })
}
// The rectangle is the shape of a Node that names none.
function setShape(ids: string[], shape: ShapeName) {
  for (const n of ids.map((id) => findNode(id)!)) if (isNode(n)) n.data = { ...n.data, shape: shape === 'rectangle' ? undefined : shape }
}
const selectedIds = () => getSelectedNodes.value.map((n) => n.id)
// As the Delete key does: their Edges go with them, and it is one undo step.
function deleteNodes(ids: string[]) {
  removeNodes(ids)
  menu.value = null
  keepFocus()
}

// The Node menu acts on the whole selection when the clicked Node is part of it.
const menu = ref<{ x: number; y: number; ids: string[] } | null>(null)
const menuEl = useTemplateRef('menuEl')
const nodeEl = (id: string) => root.value?.querySelector<HTMLElement>(`.vue-flow__node[data-id="${CSS.escape(id)}"]`)

function openMenu(ids: string[], clientX: number, clientY: number) {
  // The Node takes the focus first, so closing the menu gives it back to the canvas.
  nodeEl(ids[0])?.focus({ preventScroll: true })
  // Kept on screen: the menu is at most this big.
  const x = Math.max(0, Math.min(clientX, innerWidth - 250))
  const y = Math.max(0, Math.min(clientY, innerHeight - 200))
  menu.value = { x, y, ids }
  nextTick(() => menuEl.value && focusable(menuEl.value)[0]?.focus())
}
onNodeContextMenu(({ event, node }) => {
  event.preventDefault()
  const { clientX, clientY } = event as MouseEvent
  openMenu(node.selected ? selectedIds() : [node.id], clientX, clientY)
})
// From the keyboard or the toolbar: the menu of the selection, under its first Node.
let openedByKey = 0
function openSelectionMenu() {
  const ids = selectedIds()
  openedByKey = Date.now()
  // An Edge's menu is its dialog.
  if (!ids.length && getSelectedEdges.value.length === 1) return editLabel(getSelectedEdges.value[0])
  if (!ids.length) return
  const at = nodeEl(ids[0])?.getBoundingClientRect()
  openMenu(ids, at?.left ?? 0, (at?.bottom ?? 0) + 4)
}
// The browser's own menu would follow the context-menu key and cover ours.
function onContextMenu(e: Event) {
  if (Date.now() - openedByKey > 1000) return
  e.preventDefault()
  e.stopPropagation()
}
useEventListener(window, 'click', () => (menu.value = null))

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)

// The arrow keys walk the menu's controls; a text box or a select keeps them for itself, and Tab moves on.
function onMenuKey(e: KeyboardEvent) {
  // A plain key in the menu is not one of the page's single-key shortcuts; Esc and Ctrl+K or S still pass.
  if (e.key !== 'Escape' && !e.ctrlKey && !e.metaKey) e.stopPropagation()
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
  if (!step || typing(e.target)) return
  e.preventDefault()
  const stops = focusable(menuEl.value!)
  stops[(stops.indexOf(document.activeElement as HTMLElement) + step + stops.length) % stops.length]?.focus()
}

// The canvas's own keys, on top of Vue Flow's (Tab to a Node, Space or Enter selects it, the arrows move it).
// They count only while the focus is on the canvas, and never while typing a Node's text.
function onCanvasKey(e: KeyboardEvent) {
  if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
  const [picked, pickedEdges] = [getSelectedNodes.value, getSelectedEdges.value]
  let handled = true
  // Vue Flow means to select an Edge on Space or Enter, but binds the key under a name that never fires.
  const tabbed = e.target instanceof Element && findEdge(e.target.closest('.vue-flow__edge')?.getAttribute('data-id') ?? '')
  if (tabbed && !e.shiftKey && [' ', 'Enter', 'F2'].includes(e.key)) {
    addSelectedEdges([tabbed])
    if (e.key !== ' ') editLabel(tabbed)
  } else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) openSelectionMenu()
  else if (e.shiftKey) handled = false
  else if (e.key === 's') boxSelect.value = !boxSelect.value
  // Only with the focus on that Node or on the canvas: from any other Node, Tab moves on as it always does.
  else if (e.key === 'Tab' && picked.length === 1 && isNode(picked[0]) && !pickedEdges.length && [nodeEl(picked[0].id), flowEl()].includes(e.target as HTMLElement))
    addChild(picked[0])
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    removeNodes(picked)
    removeEdges(pickedEdges)
    keepFocus()
  } else if ((e.key === 'Enter' || e.key === 'F2') && picked.length === 1 && !pickedEdges.length)
    // The same as a double-click: edits a Node's text, or opens the Record of a linked one.
    nodeEl(picked[0].id)?.querySelector('[data-edit]')?.dispatchEvent(new MouseEvent('dblclick'))
  else if ((e.key === 'Enter' || e.key === 'F2') && pickedEdges.length === 1 && !picked.length) editLabel(pickedEdges[0])
  else handled = false
  if (handled) e.preventDefault()
}
// A click on the canvas gives it the focus, so the keys above follow the mouse.
function onCanvasPointerDown(e: PointerEvent) {
  const flow = e.currentTarget as HTMLElement
  if (!typing(e.target) && !flow.contains(document.activeElement)) flow.focus({ preventScroll: true })
}

// Ctrl or Cmd with a letter, anywhere in the Diagram area; a text box, the menu and the dialog keep theirs.
function onAreaKey(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || typing(e.target) || menu.value || labelling.value) return
  const key = e.key.toLowerCase()
  const step = key === 'z' ? (e.shiftKey ? redo : undo) : key === 'y' && !e.shiftKey ? redo : null
  const action = step ? () => travel(step) : e.shiftKey ? null : { d: duplicate, c: copy, x: cut, v: paste }[key]
  if (!action) return
  e.preventDefault()
  action()
}

// One Esc does one thing: closes the menu, else clears the selection, else leaves full screen.
// The selection is read before a focused Node's own Esc handler clears it.
let hadSelection = false
useEventListener(window, 'keydown', (e: KeyboardEvent) => {
  if (e.key === 'Escape') hadSelection = !!(getSelectedNodes.value.length || getSelectedEdges.value.length)
}, { capture: true })
useEventListener(window, 'keydown', (e: KeyboardEvent) => {
  if (e.key !== 'Escape') return
  if (menu.value) menu.value = null
  else if (hadSelection) removeSelectedElements()
  else fullScreen.value = false
})

// --- Links to Records: offered for one Node at a time.

const menuNode = () => (menu.value?.ids.length === 1 ? [findNode(menu.value.ids[0])].find((n) => n && isNode(n)) : undefined)
// The shape the menu's picker shows: the first Node's.
const menuShape = () => shapeOf(menu.value!.ids.map((id) => findNode(id)).find((n) => n && isNode(n))?.data.shape)
const menuHasNodes = () => menu.value!.ids.some((id) => isNode(findNode(id) ?? {}))
// Borders are for Nodes and Frames; a Text shows its edge only while selected.
const menuHasBorders = () => menu.value!.ids.some((id) => ![TEXT_TYPE, DIVIDER_TYPE].includes(findNode(id)?.type ?? ''))
// Only Dividers: their menu is the look of the line, not a fill.
const menuDividers = () => menu.value!.ids.every((id) => findNode(id)?.type === DIVIDER_TYPE)
const makeType = ref<RecordType>('system')

function link(id: string, { type, id: recordId, title }: Titled) {
  updateNodeData(id, { recordType: type, recordId, label: title })
  menu.value = null
}
// The Node's text becomes the new Record's title.
function makeRecord(id: string) {
  const title = String(findNode(id)!.data.label).trim()
  link(id, { type: makeType.value, id: createRecord(makeType.value, title), title })
}

// The Node keeps the Record's title as its own text; the Record itself is untouched.
function unlink(id: string) {
  const link = linkOf(findNode(id)!.data)!
  updateNodeData(id, (n) => unlinked(n.data, getRecord(link.type, link.id)?.title), { replace: true })
  menu.value = null
}

function runTidy(direction: Direction) {
  lastTidy = direction
  // Texts and Dividers are placed by hand beside the drawing: Tidy leaves them where they are.
  const boxes = tidy(placed().filter((n) => ![TEXT_TYPE, DIVIDER_TYPE].includes(findNode(n.id)?.type ?? '')), edges.value, direction)
  const [targetPosition, sourcePosition] =
    direction === 'LR' ? [Position.Left, Position.Right] : [Position.Top, Position.Bottom]
  for (const n of nodes.value) {
    if (!boxes[n.id]) continue
    const { x, y, width, height } = boxes[n.id]
    if (isFrame(n)) Object.assign(n, { position: { x, y }, data: { ...n.data, width, height } })
    else updateNode(n.id, { position: { x, y }, targetPosition, sourcePosition })
  }
  // A frame later, once Vue Flow has taken in the new positions.
  requestAnimationFrame(() => fitView(FIT))
}

// --- Pictures: PNG, the clipboard and Embed. What the last copy came to shows in the toolbar for a few seconds.

const root = useTemplateRef('root')
const { notice, say } = useNotice()
const pictures = useDiagramExport(root, { viewport, setViewport, findNode }, () => props.record.title, say)
const { exporting, exportTheme } = pictures
// A picture is of the Diagram as stored, never of a moment of its Animation.
const still = <A extends unknown[], R>(take: (...a: A) => R) => (...a: A) => (player.stop(), take(...a))
const [exportPng, copyPng, renderSvg] = [still(pictures.exportPng), still(pictures.copyPng), still(pictures.renderSvg)]
const appTheme = (): ExportTheme => (document.documentElement.classList.contains('dark') ? 'dark' : 'light')
// The colors Copy PNG and Export PNG draw in: the app's when the Diagram opens, switched with the button beside them.
const pngTheme = ref<ExportTheme>(appTheme())

// The page the Embed dialog's iframe carries, and its theme, while the dialog is open. It opens in the app's theme.
// The picture is drawn once per theme; how the Animation plays only changes the script around it.
const embed = shallowRef<{ svg: string; theme: ExportTheme } | null>(null)
const embedPlayback = ref<EmbedPlayback>({ autoplay: true, loop: false })
async function openEmbed(theme: ExportTheme = appTheme()) {
  embed.value = { svg: await renderSvg(theme), theme }
}
const embedPage = computed(() => {
  if (!embed.value) return ''
  const { svg, theme } = embed.value
  const isLine = (key: string) => key.startsWith('n:') && findNode(key.slice(2))?.type === DIVIDER_TYPE
  const animated = schedule.value.timings.length
    ? {
        schedule: embedSchedule(schedule.value, theme, isLine),
        reduced: embedSchedule(resolve(animation.value, exists, { reduced: true }), theme, isLine),
        ...embedPlayback.value,
      }
    : undefined
  return embedHtml(props.record.title, svg, theme, animated)
})
// The Diagram as a Diagram file, which Import a Diagram reads back as it is: to keep, share or hand to an agent.
function exportFile() {
  const file = writeDiagramFile(props.record.title, String(props.record.notes ?? ''), parseCanvas(snapshot()), (type, id) => getRecord(type, id)?.title)
  const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: `${props.record.title}.json` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
// A refused clipboard leaves the dialog open, so the code can still be selected and copied by hand.
const CLIPBOARD_REFUSED = "The clipboard isn't available here: select the code and copy it"
function embedCopied() {
  embed.value = null
  say('Embed code copied to the clipboard')
}

const group = 'flex items-center'
const tool =
  'flex h-7 min-w-7 items-center justify-center gap-1 rounded-md px-1.5 text-xs hover:bg-accent disabled:opacity-40 aria-pressed:bg-accent [&>svg]:size-3.5'
</script>

<template>
  <!-- Full screen covers the page column; left-56 is the sidebar's width. With the timeline open the box grows by the timeline's height, so the drawing keeps its room. -->
  <section
    ref="root"
    v-tooltips
    data-testid="diagram-canvas"
    :data-ready="ready"
    class="diagram-canvas flex flex-col bg-background"
    @contextmenu.capture="onContextMenu"
    @keydown="onAreaKey"
    :style="!fullScreen && showTimeline ? { height: `calc(32rem + ${timelineHeight}px)` } : undefined"
    :class="[fullScreen ? 'fixed inset-y-0 right-0 left-56 z-10' : showTimeline ? 'rounded-md border' : 'h-[32rem] rounded-md border', { exporting, 'export-light': exporting && exportTheme === 'light', 'export-dark': exporting && exportTheme === 'dark' }]"
  >
    <!-- Groups of icon buttons; each names itself to a screen reader and in its tooltip, with its shortcut. -->
    <div data-testid="diagram-toolbar" role="toolbar" aria-label="Diagram" class="relative flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-2 py-1">
      <div role="group" aria-label="History" :class="group">
        <button type="button" :class="tool" aria-label="Undo" :title="`Undo (${shortcut('Z')})`" :disabled="!history.past.length" @click="travel(undo)">
          <Undo2 />
        </button>
        <button type="button" :class="tool" aria-label="Redo" :title="`Redo (${shortcut('Shift Z')})`" :disabled="!history.future.length" @click="travel(redo)">
          <Redo2 />
        </button>
      </div>
      <div role="group" aria-label="Add" :class="group">
        <button type="button" :class="tool" aria-label="Add Node" title="Add Node (double-click the canvas; Tab adds one after the selected Node)" @click="addNode()">
          <SquarePlus />
        </button>
        <button type="button" :class="tool" aria-label="Add Frame" title="Add Frame: a titled box behind the Nodes, around the selection if there is one" @click="addFrame">
          <Frame />
        </button>
        <button type="button" :class="tool" aria-label="Add Text" title="Add Text: a note in Markdown, with formatting; nothing connects to it" @click="addText">
          <Type />
        </button>
        <button type="button" :class="tool" aria-label="Add Divider" title="Add Divider: a line to separate parts of the Diagram; drag its ends to change it" @click="addDivider">
          <SeparatorHorizontal />
        </button>
        <RecordPicker data-testid="add-record" class="ml-1 w-28" label="Add Record" title="Add Record: a Node linked to a Record" @pick="addRecord" />
      </div>
      <div role="group" aria-label="Selected Nodes" :class="group">
        <FillPicker class="px-1" :disabled="!getSelectedNodes.length" :current="getSelectedNodes[0]?.data.fill" @pick="setFill(selectedIds(), $event)" />
        <BorderPicker class="px-1" :disabled="!getSelectedNodes.length" @pick="setBorder(selectedIds(), $event)" @width="setBorderWidth(selectedIds(), $event)" />
        <ShapePicker :disabled="!getSelectedNodes.length" @pick="setShape(selectedIds(), $event)" />
        <!-- click.stop: the click that opens the menu must not close it the way one elsewhere does. -->
        <button
          type="button"
          data-testid="node-menu-button"
          :class="tool"
          aria-haspopup="menu"
          aria-label="Node menu"
          :disabled="!getSelectedNodes.length"
          title="Node menu: fill, border, shape, Link, Make Record (Shift F10 or right-click)"
          @click.stop="openSelectionMenu"
        >
          <SquareMenu />
        </button>
      </div>
      <div role="group" aria-label="Arrange" :class="group">
        <button type="button" :class="tool" aria-label="Tidy left to right" title="Tidy left to right" @click="runTidy('LR')">
          Tidy<ArrowRight />
        </button>
        <button type="button" :class="tool" aria-label="Tidy top down" title="Tidy top down" @click="runTidy('TB')">
          Tidy<ArrowDown />
        </button>
        <button type="button" :class="tool" aria-label="Snap to grid" title="Snap to grid (kept with this Diagram)" :aria-pressed="snap" @click="snap = !snap">
          <Grid3x3 />
        </button>
        <button
          v-for="[how, name, icon] in ALIGNMENTS"
          :key="how"
          type="button"
          :class="tool"
          :aria-label="name"
          :title="`${name} (two or more Nodes selected)`"
          :disabled="getSelectedNodes.length < 2"
          @click="arrange(align(pickedBoxes(), how))"
        >
          <component :is="icon" />
        </button>
        <button
          v-for="[axis, name, icon] in DISTRIBUTIONS"
          :key="axis"
          type="button"
          :class="tool"
          :aria-label="name"
          :title="`${name} (three or more Nodes selected)`"
          :disabled="getSelectedNodes.length < 3"
          @click="arrange(distribute(pickedBoxes(), axis))"
        >
          <component :is="icon" />
        </button>
      </div>
      <span class="flex-1" />
      <!-- Under the toolbar's end, over the canvas: it comes and goes without moving anything. -->
      <span
        v-if="notice"
        data-testid="diagram-notice"
        role="status"
        class="absolute top-full right-2 z-10 mt-1 rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md"
      >
        {{ notice }}
      </span>
      <div role="group" aria-label="Picture and view" :class="group">
        <button
          type="button"
          :class="tool"
          aria-label="Select by dragging"
          title="Select by dragging (S): a drag on the canvas boxes Nodes in. Move the view with the middle button or Space+drag. (Shift+drag boxes them in any time.)"
          :aria-pressed="boxSelect"
          @click="boxSelect = !boxSelect"
        >
          <SquareDashedMousePointer />
        </button>
        <button
          type="button"
          :class="tool"
          :aria-label="`PNG theme: ${pngTheme}`"
          :title="`PNGs are drawn in ${pngTheme} colors; click for ${pngTheme === 'dark' ? 'light' : 'dark'}`"
          :disabled="exporting"
          @click="pngTheme = pngTheme === 'dark' ? 'light' : 'dark'"
        >
          <Moon v-if="pngTheme === 'dark'" />
          <Sun v-else />
        </button>
        <button type="button" :class="tool" aria-label="Copy PNG" title="Copy the Diagram as a PNG to the clipboard" :disabled="exporting" @click="copyPng(pngTheme)">
          <ClipboardCopy />
        </button>
        <button type="button" :class="tool" aria-label="Export PNG" title="Export PNG: download the Diagram as a picture" :disabled="exporting" @click="exportPng(pngTheme)">
          <ImageDown />
        </button>
        <button
          type="button"
          :class="tool"
          aria-label="Export Diagram file"
          title="Export Diagram file: the whole Diagram as JSON, its Animation included, to import again or hand to an agent"
          @click="exportFile"
        >
          <FileDown />
        </button>
        <button
          type="button"
          :class="tool"
          aria-label="Embed"
          title="Embed: code to put the Diagram in another page, read-only, with pan, zoom and tooltips"
          :disabled="exporting"
          @click="openEmbed()"
        >
          <CodeXml />
        </button>
        <button
          type="button"
          :class="tool"
          aria-label="Animation"
          title="Animation: the timeline, to animate Nodes and Edges and play them"
          :aria-pressed="showTimeline"
          @click="toggleTimeline"
        >
          <Clapperboard />
        </button>
        <button type="button" :class="tool" aria-label="Present" title="Present: full screen and read-only, stepping through the Animation" @click="present">
          <Presentation />
        </button>
        <button type="button" :class="tool" aria-label="Full screen" :title="fullScreen ? 'Leave full screen (Esc)' : 'Full screen'" :aria-pressed="fullScreen" @click="fullScreen = !fullScreen">
          <component :is="fullScreen ? Minimize2 : Maximize2" />
        </button>
      </div>
    </div>

    <!-- The drawing, with the Captions over it and the Animate dock floating at its right. -->
    <div class="relative flex min-h-0 flex-1">
      <VueFlow
        :id="flowId"
        :node-types="nodeTypes"
        :edge-types="edgeTypes"
        :min-zoom="MIN_ZOOM"
        :max-zoom="MAX_ZOOM"
        :delete-key-code="null"
        :selection-key-code="boxSelect ? true : undefined"
        :pan-on-drag="boxSelect ? [1] : true"
        :zoom-on-double-click="false"
        :snap-to-grid="snap && dragging"
        :nodes-draggable="!player.playing.value"
        :snap-grid="[GRID, GRID]"
        tabindex="-1"
        class="flex-1 outline-none"
        @keydown="onCanvasKey"
        @keydown.capture="onNudge"
        @dblclick="onDoubleClick"
        @pointerdown.capture="onCanvasPointerDown"
      >
        <Background :gap="GRID" />
        <Controls :fit-view-params="FIT" />
        <MiniMap v-if="!(showTimeline && showDock)" pannable zoomable :width="120" :height="80" />
      </VueFlow>
      <AnimationCaptions :docked="showTimeline && showDock" />
      <AnimationDock
        v-if="showTimeline && showDock"
        ref="dock"
        v-model:picked="picked"
        :animation="animation"
        :schedule="schedule"
        :selection="selectedTargets"
        :name="targetName"
        :type="targetType"
        @update="animation = $event"
        @select="selectTarget"
        @close="showDock = false"
      />
    </div>

    <div
      v-if="menu"
      ref="menuEl"
      v-dialog
      role="menu"
      aria-label="Node"
      class="fixed z-20 flex flex-col gap-1 rounded-md border bg-popover p-2 text-popover-foreground shadow-md"
      :style="{ left: `${menu.x}px`, top: `${menu.y}px` }"
      @keydown="onMenuKey"
    >
      <template v-if="menuDividers()">
        <span class="text-xs text-muted-foreground">Line</span>
        <!-- click.stop: the menu stays open, to set color, thickness and dashes in one go. -->
        <LinePicker :current="lineOptions(findNode(menu.ids[0])?.data)" @click.stop @pick="setLine(menu.ids, $event)" />
      </template>
      <template v-else>
        <span class="text-xs text-muted-foreground">Fill</span>
        <FillPicker :current="findNode(menu.ids[0])?.data.fill" @pick="setFill(menu.ids, $event)" />
      </template>
      <template v-if="menuHasBorders()">
        <span class="text-xs text-muted-foreground">Border</span>
        <BorderPicker @pick="setBorder(menu.ids, $event)" @width="setBorderWidth(menu.ids, $event)" />
      </template>
      <template v-if="menuHasNodes()">
        <span class="text-xs text-muted-foreground">Shape</span>
        <ShapePicker :current="menuShape()" @pick="setShape(menu.ids, $event), (menu = null)" />
      </template>
      <!-- click.stop: a click in here must not close the menu the way one elsewhere does. -->
      <div v-if="menuNode()" class="flex w-56 flex-col gap-1" @click.stop>
        <span class="text-xs text-muted-foreground">Record</span>
        <form
          v-if="!linkOf(menuNode()!.data) && menuNode()!.data.label.trim()"
          data-testid="make-record"
          class="flex gap-1"
          @submit.prevent="makeRecord(menu.ids[0])"
        >
          <select
            v-model="makeType"
            data-testid="make-record-type"
            aria-label="Type of the new Record"
            class="h-6 min-w-0 flex-1 rounded-md border bg-background px-2 text-xs"
          >
            <option v-for="t in RECORD_TYPES" :key="t.type" :value="t.type">{{ RECORD_FIELDS[t.type].singular }}</option>
          </select>
          <button
            type="submit"
            title="Make a Record of the chosen type with this Node's text as its title, and link the Node to it"
            class="h-6 shrink-0 rounded-md border px-2 text-xs hover:bg-accent hover:text-accent-foreground"
          >
            Make Record
          </button>
        </form>
        <button
          v-if="linkOf(menuNode()!.data)"
          type="button"
          role="menuitem"
          data-testid="unlink-node"
          title="Unlink: the Node keeps its text but no longer opens or follows the Record"
          class="flex h-6 items-center gap-1 rounded-md border px-2 text-xs hover:bg-accent hover:text-accent-foreground"
          @click="unlink(menu.ids[0])"
        >
          <Unlink class="size-3" />
          Unlink
        </button>
        <RecordPicker label="Link to a Record" @pick="link(menu.ids[0], $event)" />
      </div>
      <button
        type="button"
        role="menuitem"
        data-testid="delete-nodes"
        title="Delete what this menu is for, with its Edges; Undo brings it back"
        class="mt-1 flex h-6 items-center gap-1 rounded-md border px-2 text-xs text-destructive hover:bg-accent"
        @click="deleteNodes(menu.ids)"
      >
        <Trash2 class="size-3" />
        {{ menu.ids.length > 1 ? `Delete ${menu.ids.length}` : 'Delete' }}
      </button>
    </div>

    <AnimationTimeline
      v-if="showTimeline"
      :animation="animation"
      :schedule="schedule"
      v-model:picked="picked"
      :player="player"
      :name="targetName"
      v-model:height="timelineHeight"
      :docked="showDock"
      @update="animation = $event"
      @select="selectTarget"
      @dock="toDock"
    />
    <DiagramPresentation v-if="presenting" :title="props.record.title" :canvas="presenting" @close="presenting = null" />

    <EdgeDialog v-if="labelling" :edge="labelling" @save="saveLabel" @delete="deleteEdge" @cancel="closeEdgeDialog" />
    <EmbedDialog
      v-if="embed"
      :title="props.record.title"
      v-model:playback="embedPlayback"
      :page="embedPage"
      :animated="schedule.timings.length > 0"
      :theme="embed.theme"
      :busy="exporting"
      @theme="openEmbed"
      @copied="embedCopied"
      @refused="say(CLIPBOARD_REFUSED)"
      @cancel="embed = null"
    />
  </section>
</template>

