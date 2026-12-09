import { expect, test } from 'vitest'
import { embedHtml, iframeCode } from './embed'

const svg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg width="10" height="10"><foreignObject><div title="System: SAP">SAP</div></foreignObject></svg>')

test('the page holds the picture as SVG, with its tooltips, and escapes the title', () => {
  const html = embedHtml('<S2P> & "co"', svg)
  expect(html).toContain('<div title="System: SAP">SAP</div>')
  expect(html).toContain('<title>&#60;S2P&#62; &#38; &#34;co&#34;</title>')
  expect(html).not.toContain('<S2P>')
})

test('the page may load nothing from anywhere', () => {
  expect(embedHtml('D', svg)).toContain(`default-src 'none'`)
})

test('the iframe carries the page itself, escaped, sandboxed from the page around it', () => {
  const page = embedHtml('D', svg)
  const code = iframeCode('D', page, { width: 640, height: 360 })
  const iframe = new DOMParser().parseFromString(code, 'text/html').querySelector('iframe')!
  expect(iframe.getAttribute('srcdoc')).toBe(page)
  expect(iframe.getAttribute('sandbox')).toBe('allow-scripts')
  expect([iframe.width, iframe.height]).toEqual(['640', '360'])
})

test('a dark Diagram gets a dark page around it', () => {
  const svg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg width="1" height="1"></svg>')
  expect(embedHtml('T', svg)).toContain('background: #fff;')
  const dark = embedHtml('T', svg, 'dark')
  expect(dark).toContain('background: #18181b;')
  expect(dark).toContain('color-scheme: dark')
})
