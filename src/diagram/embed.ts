// A Diagram as one HTML page, to embed read-only with an <iframe>: the picture (the same one Export PNG
// draws, kept as SVG) with pan, zoom and the Nodes' tooltips. It loads nothing and runs nothing but its own script.

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

/** `svg` is html-to-image's SVG data URL. */
export function embedHtml(title: string, svg: string): string {
  const markup = decodeURIComponent(svg.slice(svg.indexOf(',') + 1))
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<title>${escape(title)}</title>
<style>
html, body { margin: 0; height: 100%; overflow: hidden; background: #fff; font: 12px system-ui, sans-serif; }
#stage { position: absolute; inset: 0; cursor: grab; touch-action: none; }
#stage.dragging { cursor: grabbing; }
#stage > svg { position: absolute; transform-origin: 0 0; }
#tools { position: absolute; right: 8px; bottom: 8px; display: flex; gap: 4px; }
#tools button { min-width: 28px; height: 28px; border: 1px solid #d4d4d8; border-radius: 6px; background: #fff; color: #18181b; cursor: pointer; }
#tools button:hover { background: #f4f4f5; }
</style>
</head>
<body>
<div id="stage" role="img" aria-label="${escape(title)}">${markup}</div>
<div id="tools" role="toolbar" aria-label="View">
<button type="button" id="in" aria-label="Zoom in" title="Zoom in (+)">+</button>
<button type="button" id="out" aria-label="Zoom out" title="Zoom out (-)">&minus;</button>
<button type="button" id="fit" aria-label="Fit" title="Fit the Diagram (0)">Fit</button>
</div>
<script>
const stage = document.getElementById('stage')
const svg = stage.querySelector('svg')
const W = +svg.getAttribute('width'), H = +svg.getAttribute('height')
let x = 0, y = 0, k = 1
const draw = () => (svg.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + k + ')')
function fit() {
  k = Math.min(innerWidth / W, innerHeight / H)
  x = (innerWidth - W * k) / 2
  y = (innerHeight - H * k) / 2
  draw()
}
// Zooms by f, keeping the point (px, py) of the window where it is.
function zoom(f, px = innerWidth / 2, py = innerHeight / 2) {
  const next = Math.min(8, Math.max(0.1, k * f))
  x = px - ((px - x) * next) / k
  y = py - ((py - y) * next) / k
  k = next
  draw()
}
stage.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY / 300), e.clientX, e.clientY) }, { passive: false })
let from = null
stage.addEventListener('pointerdown', (e) => { from = [e.clientX - x, e.clientY - y]; stage.setPointerCapture(e.pointerId); stage.classList.add('dragging') })
stage.addEventListener('pointermove', (e) => { if (from) { x = e.clientX - from[0]; y = e.clientY - from[1]; draw() } })
const drop = () => { from = null; stage.classList.remove('dragging') }
stage.addEventListener('pointerup', drop)
stage.addEventListener('pointercancel', drop)
document.getElementById('in').onclick = () => zoom(1.25)
document.getElementById('out').onclick = () => zoom(0.8)
document.getElementById('fit').onclick = fit
addEventListener('keydown', (e) => {
  if (e.key === '+' || e.key === '=') zoom(1.25)
  else if (e.key === '-') zoom(0.8)
  else if (e.key === '0') fit()
})
addEventListener('resize', fit)
fit()
</script>
</body>
</html>
`
}

/**
 * The code to paste into another page: an iframe that carries `page` itself, so there is no file to host.
 * Sandboxed: its script runs, but it can't reach the page around it.
 */
export const iframeCode = (title: string, page: string, { width, height }: { width: number; height: number }) =>
  `<iframe title="${escape(title)}" width="${width}" height="${height}" style="border: 0" sandbox="allow-scripts" srcdoc="${escape(page)}"></iframe>`
