import type { GraphNode, ViewportTransform } from '@vue-flow/core'
import { toBlob, toSvg } from 'html-to-image'
import { shallowRef, type Ref } from 'vue'
import { RECORD_FIELDS } from '@/core/record-fields'
import { getRecord } from '@/core/records'
import { viewportFor, type NodeData } from '@/features/diagram/model/canvas'
import { linkOf } from '@/features/diagram/model/links'

// Pixels of the canvas left free around the outermost Nodes and Edges.
const EXPORT_MARGIN = 32

// What a linked Node stands for, as its tooltip in an exported HTML file, where the link can't be followed.
function hoverText(data: NodeData | undefined) {
  const link = linkOf(data)
  const rec = link && getRecord(link.type, link.id)
  if (!link || !rec) return ''
  const { singular, key } = RECORD_FIELDS[link.type]
  return [`${singular}: ${rec.title}`, key && rec[key]].filter(Boolean).join('\n')
}

type Flow = {
  viewport: Ref<ViewportTransform>
  setViewport: (v: ViewportTransform) => Promise<boolean> | unknown
  findNode: (id: string) => GraphNode | undefined
}

export type ExportTheme = 'light' | 'dark'

/**
 * Pictures of the whole Diagram, in light or dark colors: a PNG to download or copy, and the SVG an embed carries.
 * `root` holds the canvas; `exporting` is true while a picture is taken, and `exportTheme` says in which colors.
 */
export function useDiagramExport(root: Readonly<Ref<HTMLElement | null>>, flow: Flow, title: () => string, say: (text: string) => void) {
  const exporting = shallowRef(false)
  const exportTheme = shallowRef<ExportTheme>('light')
  const all = <E extends Element>(selector: string) => root.value!.querySelectorAll<E>(selector)
  const labelParts = () => all<SVGElement>('.vue-flow__edge-textbg, .vue-flow__edge-text')
  // The outlines of the Nodes' shapes take their colors from CSS variables, which html-to-image loses as well.
  const shapeParts = () => all<SVGElement>('.shape-outline path')
  const nodeParts = () => all<HTMLElement>('.vue-flow__node')

  /** The whole Diagram, drawn by html-to-image's `render`. */
  async function capture(render: typeof toBlob | typeof toSvg, theme: ExportTheme): Promise<Blob | string> {
    const before = { ...flow.viewport.value }
    exportTheme.value = theme
    exporting.value = true
    // html-to-image fetches the images and fonts it comes across. A Diagram has none, and the app never goes online.
    const realFetch = window.fetch
    window.fetch = () => Promise.reject(new Error('The Notebook does not fetch anything.'))
    try {
      // html-to-image only captures what is in view. Not fitView: it fits the Nodes and lets an Edge that bows out past them be cut off.
      const canvas = root.value!.querySelector<HTMLElement>('.vue-flow')!
      const frame = canvas.getBoundingClientRect()
      const { x, y, zoom } = flow.viewport.value
      const rects = [...canvas.querySelectorAll('.vue-flow__node, .vue-flow__edge-path, .vue-flow__edge-textwrapper')]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width || r.height)
      if (rects.length) {
        const [left, top, right, bottom] = [
          Math.min(...rects.map((r) => r.left)),
          Math.min(...rects.map((r) => r.top)),
          Math.max(...rects.map((r) => r.right)),
          Math.max(...rects.map((r) => r.bottom)),
        ]
        // From screen to canvas coordinates.
        const bounds = { x: (left - frame.left - x) / zoom, y: (top - frame.top - y) / zoom, width: (right - left) / zoom, height: (bottom - top) / zoom }
        await flow.setViewport(viewportFor(bounds, frame, EXPORT_MARGIN))
      }
      await new Promise(requestAnimationFrame)
      // html-to-image loses what CSS gives SVG, so the label parts get it inline for the capture.
      for (const el of labelParts()) Object.assign(el.style, { fill: getComputedStyle(el).fill, fontSize: getComputedStyle(el).fontSize })
      for (const el of shapeParts()) {
        const { fill, stroke, strokeWidth, strokeDasharray } = getComputedStyle(el)
        Object.assign(el.style, { fill, stroke, strokeWidth, strokeDasharray })
      }
      for (const el of nodeParts()) {
        const text = hoverText(flow.findNode(el.dataset.id ?? '')?.data)
        if (text) el.title = text
      }
      const picture = await render(canvas, {
        backgroundColor: getComputedStyle(canvas).getPropertyValue('--dg-bg').trim() || '#ffffff',
        pixelRatio: 2,
        skipFonts: true,
        // Controls and minimap are panels; connection and resize handles are for editing, not part of the picture.
        filter: (el) => !['vue-flow__panel', 'vue-flow__handle', 'resize-handle'].some((c) => el.classList?.contains(c)),
      })
      if (!picture) throw new Error('The Diagram could not be drawn.')
      return picture
    } finally {
      for (const el of nodeParts()) el.removeAttribute('title')
      window.fetch = realFetch
      for (const el of labelParts()) Object.assign(el.style, { fill: '', fontSize: '' })
      for (const el of shapeParts()) Object.assign(el.style, { fill: '', stroke: '', strokeWidth: '', strokeDasharray: '' })
      exporting.value = false
      flow.setViewport(before)
    }
  }

  const renderPng = (theme: ExportTheme) => capture(toBlob, theme) as Promise<Blob>
  /** The SVG of the Diagram, as an html-to-image data URL. */
  const renderSvg = (theme: ExportTheme) => capture(toSvg, theme) as Promise<string>

  function download(png: Blob) {
    const url = URL.createObjectURL(png)
    Object.assign(document.createElement('a'), { href: url, download: `${title()}.png` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  const exportPng = async (theme: ExportTheme) => download(await renderPng(theme))

  // The same picture as Export PNG, onto the clipboard. A browser that has no clipboard for this page, or refuses it
  // (it may for a page opened from a file), gets the download instead, and is told so.
  async function copyPng(theme: ExportTheme) {
    const png = renderPng(theme)
    try {
      // Handed over as a promise, so the browser still counts the write as part of the click.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
      say('Copied to the clipboard')
    } catch {
      download(await png)
      say('The clipboard is not available here: the PNG was downloaded instead')
    }
  }

  return { exporting, exportTheme, exportPng, copyPng, renderSvg }
}
