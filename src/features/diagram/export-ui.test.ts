import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '@/App.vue'
import { openRecord } from '@/app/navigation'
import { closeNotebook } from '@/core/notebook'
import { createRecord } from '@/core/records'
import { memoryFolder, memoryStorage } from '@/core/storage-memory'

// Drawing the PNG needs a real browser; here it is a stand-in, and the tests are about where the PNG goes.
const png = new Blob(['png'], { type: 'image/png' })
// The theme each SVG was drawn in, as the canvas's classes said at the time.
const drawn = vi.hoisted(() => [] as string[])
const theme = (canvas: HTMLElement) => {
  const c = canvas.closest('.diagram-canvas')!.classList
  return c.contains('export-dark') ? 'dark' : c.contains('export-light') ? 'light' : 'none'
}
vi.mock('html-to-image', () => ({
  toBlob: async (canvas: HTMLElement) => (drawn.push(theme(canvas)), png),
  toSvg: async (canvas: HTMLElement) => {
    drawn.push(theme(canvas))
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg width="10" height="10"></svg>')
  },
}))

let app: VueWrapper
const downloads: string[] = []
const realClick = HTMLAnchorElement.prototype.click

beforeEach(async () => {
  closeNotebook()
  downloads.length = 0
  drawn.length = 0
  HTMLAnchorElement.prototype.click = function () {
    downloads.push(this.download)
  }
  const folder = memoryFolder()
  app = mount(App, {
    props: { storage: memoryStorage(async () => folder) },
    attachTo: document.body,
  })
  await flushPromises()
  await app.findAll('button').find((b) => b.text() === 'Create new Notebook')!.trigger('click')
  await expect.poll(() => app.find('[data-testid="sidebar"]').exists()).toBe(true)
  openRecord('diagram', createRecord('diagram', 'S2P overview'))
  await expect.poll(() => app.find('[data-testid="diagram-canvas"]').attributes('data-ready')).toBe('true')
})
afterEach(() => {
  app.unmount()
  HTMLAnchorElement.prototype.click = realClick
  vi.unstubAllGlobals()
})

const notice = () => app.find('[data-testid="diagram-notice"]')
const copy = () => app.get('button[aria-label="Copy PNG"]').trigger('click')

test('Copy PNG puts the picture on the clipboard and says so', async () => {
  const written: unknown[] = []
  vi.stubGlobal('ClipboardItem', class { constructor(public items: object) {} })
  vi.stubGlobal('navigator', { ...navigator, platform: navigator.platform, clipboard: { write: async (items: unknown[]) => void written.push(...items) } })

  await copy()
  await expect.poll(() => notice().exists()).toBe(true)

  expect(notice().text()).toBe('Copied to the clipboard')
  expect(await (written[0] as { items: Record<string, Promise<Blob>> }).items['image/png']).toBe(png)
  expect(downloads).toEqual([])
})

test('when the clipboard refuses, the PNG is downloaded instead and the toolbar says so', async () => {
  vi.stubGlobal('ClipboardItem', class {})
  vi.stubGlobal('navigator', { ...navigator, platform: navigator.platform, clipboard: { write: async () => Promise.reject(new Error('NotAllowedError')) } })

  await copy()
  await expect.poll(() => downloads).toEqual(['S2P overview.png'])
  expect(notice().text()).toContain('downloaded instead')
})

test('a browser without a clipboard for this page downloads too', async () => {
  vi.stubGlobal('navigator', { platform: navigator.platform })

  await copy()
  await expect.poll(() => downloads).toEqual(['S2P overview.png'])
  expect(notice().text()).toContain('downloaded instead')
})

test('Export PNG downloads the picture under the Diagram\'s title', async () => {
  await app.get('button[aria-label="Export PNG"]').trigger('click')
  await expect.poll(() => downloads).toEqual(['S2P overview.png'])
  expect(notice().exists()).toBe(false)
})

test('Embed shows iframe code of the chosen size, and Copy code puts it on the clipboard', async () => {
  const written: string[] = []
  vi.stubGlobal('navigator', { ...navigator, platform: navigator.platform, clipboard: { writeText: async (t: string) => void written.push(t) } })

  await app.get('button[aria-label="Embed"]').trigger('click')
  await expect.poll(() => app.find('[data-testid="embed-dialog"]').exists()).toBe(true)
  await app.get('[data-testid="embed-width"]').setValue(640)
  await app.get('[data-testid="embed-height"]').setValue(360)
  const code = (app.get('[data-testid="embed-code"]').element as HTMLTextAreaElement).value
  expect(code).toMatch(/^<iframe title="S2P overview" width="640" height="360" .*srcdoc="&#60;!doctype html&#62;/)

  await app.get('[data-testid="dialog-confirm"]').trigger('click')
  await expect.poll(() => written).toEqual([code])
  expect(app.find('[data-testid="embed-dialog"]').exists()).toBe(false)
  expect(notice().text()).toBe('Embed code copied to the clipboard')
  expect(downloads).toEqual([])
})

test('the Embed opens in the theme the app is in, and the dialog draws it again in the other', async () => {
  document.documentElement.classList.add('dark')
  try {
    await app.get('button[aria-label="Embed"]').trigger('click')
    await expect.poll(() => app.find('[data-testid="embed-dialog"]').exists()).toBe(true)
    const code = () => (app.get('[data-testid="embed-code"]').element as HTMLTextAreaElement).value
    const pressed = () => app.get('[role="group"][aria-label="Theme"] [aria-pressed="true"]').text()
    expect([drawn, pressed()]).toEqual([['dark'], 'Dark'])
    expect(code()).toContain('background: #18181b')

    await app.findAll('[role="group"][aria-label="Theme"] button').find((b) => b.text() === 'Light')!.trigger('click')
    await expect.poll(() => pressed()).toBe('Light')
    expect(drawn).toEqual(['dark', 'light'])
    expect(code()).toContain('background: #fff')
    // Once drawn, the canvas is back in the app's colors.
    expect(app.get('.diagram-canvas').classes()).not.toContain('export-light')
  } finally {
    document.documentElement.classList.remove('dark')
  }
})

test("PNGs are drawn in the theme the button beside them shows, which starts as the app's", async () => {
  const toggle = () => app.get('button[aria-label^="PNG theme"]')
  expect(toggle().attributes('aria-label')).toBe('PNG theme: light')
  await app.get('button[aria-label="Export PNG"]').trigger('click')
  await expect.poll(() => downloads.length).toBe(1)

  await toggle().trigger('click')
  expect(toggle().attributes('aria-label')).toBe('PNG theme: dark')
  await app.get('button[aria-label="Export PNG"]').trigger('click')
  await expect.poll(() => downloads.length).toBe(2)
  expect(drawn).toEqual(['light', 'dark'])
})
