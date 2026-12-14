import { expect, test } from 'vitest'
import { parseAnimation, resolve } from './animation'
import { embedHtml, iframeCode } from './embed'
import { embedSchedule } from './embed-animation'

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

test('a Diagram without an Animation gets a page without any of its script', () => {
  expect(embedHtml('D', svg)).not.toContain('id="animation"')
})

test('an animated Diagram carries its Schedules, the sampler and how it plays; nothing in them can close the script', () => {
  const schedule = embedSchedule(resolve(parseAnimation([{ id: '1', target: { kind: 'node', id: '</script>' }, effect: 'appear' }])), 'light')
  const page = embedHtml('D', svg, 'light', { schedule, reduced: schedule, autoplay: false, loop: true })
  const json = page.slice(page.indexOf('id="animation">') + 15, page.indexOf('</script>', page.indexOf('id="animation">')))
  expect(JSON.parse(json)).toMatchObject({ autoplay: false, loop: true, schedule: { total: 0.5 } })
  expect(json).not.toContain('</script>')
  expect(page).toContain('function sample(')
  expect(page).not.toMatch(/^export /m)
  expect(page).toContain(`default-src 'none'`)
})

test('the embed Schedule names colors as the theme shows them: fills by shade, lines, glows and tokens as CSS', () => {
  const animation = parseAnimation([
    { id: '1', target: { kind: 'node', id: '1' }, effect: 'color', color: 'green' },
    { id: '2', target: { kind: 'node', id: '1' }, effect: 'glow', color: 'red' },
    { id: '3', target: { kind: 'edge', id: '1' }, effect: 'color', color: 'blue' },
    { id: '4', target: { kind: 'edge', id: '1' }, effect: 'token', color: '#123456' },
    { id: '5', target: { kind: 'node', id: '9' }, effect: 'color', color: 'red' },
  ])
  const isLine = (key: string) => key === 'n:9'
  const props = (theme: 'light' | 'dark') => embedSchedule(resolve(animation), theme, isLine).segments.map((s) => [s.key, s.prop, 'to' in s ? s.to : undefined])
  expect(props('light')).toEqual([
    ['n:1', 'fill', '#bbf7d0'],
    ['n:1', 'glow:2', undefined],
    ['e:1', 'color', '#3b82f6'],
    ['e:1', 'token:4', undefined],
    // A Divider changes its line color.
    ['n:9', 'color', '#ef4444'],
  ])
  expect(props('dark')[0][2]).toBe('#166534')
  // Glows and tokens keep their colors, as CSS, with their Cue; a token's symbol comes as its path.
  const styled = parseAnimation([...animation, { id: '6', target: { kind: 'edge', id: '1' }, effect: 'token', symbol: 'star', color: 'green' }])
  const { styles, ink, paper } = embedSchedule(resolve(styled), 'dark', isLine)
  expect(styles['2']).toEqual({ color: '#ef4444' })
  expect(styles['6']).toMatchObject({ color: '#22c55e', symbol: 'star', d: expect.stringMatching(/^M.*Z$/) })
  expect([ink, paper]).toEqual(['#fafafa', '#18181b'])
})
