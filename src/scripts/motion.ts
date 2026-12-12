/**
 * One motion layer for the whole site: GSAP + ScrollTrigger drive every scroll-linked effect, Lenis only smooths the wheel
 * (so every effect follows the same scroll position, never its own clock). Hero and loader are untouched; Lenis simply waits for the loader.
 */
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

gsap.registerPlugin(ScrollTrigger, SplitText)
gsap.defaults({ ease: 'expo.out' })
ScrollTrigger.config({ ignoreMobileResize: true })

export { gsap, ScrollTrigger, SplitText }
export const reduced = matchMedia('(prefers-reduced-motion: reduce)')

/**
 * Line-by-line rise for a heading. autoSplit re-splits once the web fonts have loaded and whenever the width changes, so the lines always
 * follow the real layout (a split taken with fallback fonts, on a first visit, would lock in the wrong breaks). The reveal state survives a re-split.
 * No trigger: plays straight away. Returns a cleanup.
 */
export function revealLines(el: HTMLElement, o: { trigger?: Element | string; start?: string | (() => string | number); delay?: number; duration?: number; stagger?: number; invalidate?: boolean } = {}) {
  let shown = false, lines: HTMLElement[] = []
  const play = () => { shown = true; gsap.to(lines, { yPercent: 0, duration: o.duration ?? 1.3, stagger: o.stagger ?? 0.1, delay: o.delay ?? 0, ease: 'expo.out', overwrite: true }) }
  const split = SplitText.create(el, {
    type: 'lines', linesClass: 'ln', mask: 'lines', autoSplit: true,
    onSplit: (self) => { lines = self.lines as HTMLElement[]; gsap.set(lines, { yPercent: shown ? 0 : 108 }) },
  })
  const st = o.trigger ? ScrollTrigger.create({ trigger: o.trigger, start: o.start, once: true, invalidateOnRefresh: o.invalidate, onEnter: play }) : (play(), null)
  return () => { st?.kill(); split.revert() }
}

let lenis: Lenis | null = null
if (!reduced.matches) {
  lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 0.95, anchors: false })
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((t) => lenis!.raf(t * 1000))
  gsap.ticker.lagSmoothing(0)
  const html = document.documentElement
  const sync = () => (html.hasAttribute('data-loading') ? lenis!.stop() : lenis!.start())
  new MutationObserver(sync).observe(html, { attributes: true, attributeFilter: ['data-loading'] })
  sync()

  // moving between sections: one eased glide, its length following the distance (a short hop is quick, the whole page is a proper journey), never a jump.
  // The same travel serves the toolbar, the menu and any in-page link; the address bar keeps the hash without a second jump.
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
  for (const ev of ['wheel', 'touchstart', 'keydown']) addEventListener(ev, () => { delete document.documentElement.dataset.gliding }, { passive: true })   // the reader took over: the toolbar follows the page again
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest?.('a[href^="#"]') as HTMLAnchorElement | null
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return
    const id = a.getAttribute('href')!
    const el = id.length > 1 ? document.querySelector<HTMLElement>(id) : null
    if (id.length > 1 && !el) return
    e.preventDefault()
    const to = el ? el.getBoundingClientRect().top + scrollY : 0
    const d = Math.abs(to - scrollY)
    const html2 = document.documentElement; html2.dataset.gliding = '1'          // the toolbar names the destination at once and stays quiet on the way
    lenis!.scrollTo(to, { duration: Math.min(2.4, 0.85 + d / 5200), easing: ease, onComplete: () => { delete html2.dataset.gliding } })
    if (el) history.replaceState(null, '', id)
  })
}
export { lenis }

// images and fonts settle after first paint: re-measure once so every start/end is right
addEventListener('load', () => ScrollTrigger.refresh())
document.fonts?.ready.then(() => ScrollTrigger.refresh())

/** Section openings: the title rises letter by letter out of a clip, the subtitle and lede follow. */
export function initHeads(root: ParentNode = document) {
  const mm = gsap.matchMedia()
  root.querySelectorAll<HTMLElement>('.sh').forEach((sh) => {
    const pen = sh.querySelector('.pt'), sub = sh.querySelector<HTMLElement>('.sh-sub'), lede = sh.querySelector('.sh-lede')
    mm.add({ ok: '(prefers-reduced-motion: no-preference)' }, () => {
      gsap.set([sub, lede], { opacity: 0, y: 14 })
      const tl = gsap.timeline({ scrollTrigger: { trigger: sh, start: 'top 78%', once: true } })
      tl.call(() => pen?.classList.add('written'), [], 0)
        .to(sub, { opacity: 1, y: 0, duration: 1.1 }, 0.9)
        .to(lede, { opacity: 1, y: 0, duration: 1.1 }, 1.1)
    })
  })
}

/** Quiet entrance for anything marked [data-rise]; siblings that arrive together are staggered. */
export function initRises(selector = '[data-rise]') {
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    gsap.set(selector, { opacity: 0, y: 22 })
    ScrollTrigger.batch(selector, {
      start: 'top 90%', once: true, interval: 0.1,
      onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 1.3, stagger: 0.11, ease: 'expo.out', overwrite: true }),
    })
  })
}
