import type { Directive } from 'vue'
import { placePopup } from '@/lib/caret'

// Quick tooltips for every element with a `title` inside the element this directive is on. The browser's own title
// tip takes about a second and looks out of place; this one shows after a short pause on hover, at once on keyboard
// focus. The title moves to data-tip while it shows, so the browser does not show its own as well. An element that
// gets no pointer events (a disabled button, in some browsers) keeps its title and the browser's tip.

const DELAY = 350
let tip: HTMLElement | null = null
let owner: HTMLElement | null = null
let timer: ReturnType<typeof setTimeout> | undefined

function tipElement(): HTMLElement {
  if (tip?.isConnected) return tip
  tip = document.createElement('div')
  tip.id = 'ui-tooltip'
  tip.setAttribute('role', 'tooltip')
  tip.className = 'pointer-events-none fixed z-50 max-w-72 rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-md'
  document.body.append(tip)
  return tip
}

function show(el: HTMLElement) {
  const text = el.getAttribute('title') || el.dataset.tip
  if (!text) return
  if (el.hasAttribute('title')) {
    el.dataset.tip = text
    el.removeAttribute('title')
  }
  const t = tipElement()
  t.textContent = text
  t.hidden = false
  const r = el.getBoundingClientRect()
  const { left, top } = placePopup({ left: r.left, top: r.top, bottom: r.bottom }, { width: t.offsetWidth, height: t.offsetHeight }, { width: innerWidth, height: innerHeight })
  Object.assign(t.style, { left: `${left}px`, top: `${top}px` })
  el.setAttribute('aria-describedby', t.id)
}

export function hideTooltip() {
  clearTimeout(timer)
  if (tip) tip.hidden = true
  if (owner?.dataset.tip !== undefined) {
    // Back to the title, so the next hover (or a Vue update of the title) starts from it.
    if (!owner.hasAttribute('title')) owner.setAttribute('title', owner.dataset.tip)
    delete owner.dataset.tip
    owner.removeAttribute('aria-describedby')
  }
  owner = null
}

const titled = (target: EventTarget | null, root: HTMLElement) => {
  const el = target instanceof Element ? target.closest<HTMLElement>('[title], [data-tip]') : null
  return el && root.contains(el) ? el : null
}

/** On a container: the elements with a `title` inside it get quick tooltips. */
export const vTooltips: Directive<HTMLElement> = {
  mounted(root) {
    const enter = (e: Event, wait: number) => {
      const el = titled(e.target, root)
      if (!el || el === owner) return
      hideTooltip()
      owner = el
      timer = setTimeout(() => show(el), wait)
    }
    const leave = (e: Event) => {
      const next = (e as PointerEvent | FocusEvent).relatedTarget
      if (owner && !(next instanceof Node && owner.contains(next))) hideTooltip()
    }
    root.addEventListener('pointerover', (e) => e.pointerType !== 'touch' && enter(e, DELAY))
    root.addEventListener('pointerout', leave)
    root.addEventListener('focusin', (e) => (e.target as Element).matches?.(':focus-visible') && enter(e, 0))
    root.addEventListener('focusout', leave)
    root.addEventListener('pointerdown', hideTooltip)
    root.addEventListener('keydown', (e) => e.key === 'Escape' && hideTooltip())
  },
  beforeUnmount: hideTooltip,
}
