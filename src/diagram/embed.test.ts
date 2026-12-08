import { expect, test } from 'vitest'
import { embedHtml } from './embed'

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
