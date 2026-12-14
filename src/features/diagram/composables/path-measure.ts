// How long an SVG path is and where a point some way along it falls: for an Edge that draws itself on and the
// tokens that travel along it. The browser measures the path in one hidden SVG path; where it cannot (the tests' DOM),
// the path counts as a straight line from its first point to its last.

type Point = { x: number; y: number }
type Measured = { length: number; at: (distance: number) => Point }

let measurer: SVGPathElement | null | undefined
function getMeasurer(): SVGPathElement | null {
  if (measurer !== undefined) return measurer
  measurer = null
  if (typeof document === 'undefined') return null
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  if (typeof path.getTotalLength !== 'function' || typeof path.getPointAtLength !== 'function') return null
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('aria-hidden', 'true')
  Object.assign(svg.style, { position: 'absolute', width: '0', height: '0', overflow: 'hidden', visibility: 'hidden' })
  svg.append(path)
  document.body.append(svg)
  return (measurer = path)
}

function straight(d: string): Measured {
  const n = (d.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number)
  const [x1, y1, x2, y2] = n.length >= 4 ? [n[0], n[1], n.at(-2)!, n.at(-1)!] : [0, 0, 0, 0]
  const length = Math.hypot(x2 - x1, y2 - y1)
  return { length, at: (s) => (length ? { x: x1 + ((x2 - x1) * s) / length, y: y1 + ((y2 - y1) * s) / length } : { x: x1, y: y1 }) }
}

const lengths = new Map<string, number>()

export function measurePath(d: string): Measured {
  const path = getMeasurer()
  // Measured in a real browser: getTotalLength works there; a path with nothing to measure is 0 long.
  if (!path || !d) return straight(d)
  const use = () => path.getAttribute('d') !== d && path.setAttribute('d', d)
  let length = lengths.get(d)
  if (length === undefined) {
    use()
    length = path.getTotalLength()
    if (lengths.size > 500) lengths.clear()
    lengths.set(d, length)
  }
  return {
    length,
    at: (s) => {
      use()
      const { x, y } = path.getPointAtLength(s)
      return { x, y }
    },
  }
}
