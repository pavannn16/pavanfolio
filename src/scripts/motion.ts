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

let lenis: Lenis | null = null
if (!reduced.matches) {
  lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 1, anchors: true })
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((t) => lenis!.raf(t * 1000))
  gsap.ticker.lagSmoothing(0)
  const html = document.documentElement
  const sync = () => (html.hasAttribute('data-loading') ? lenis!.stop() : lenis!.start())
  new MutationObserver(sync).observe(html, { attributes: true, attributeFilter: ['data-loading'] })
  sync()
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
