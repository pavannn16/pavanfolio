/**
 * Intro, on every load (`html[data-loading]` is set by an inline script in <head>, so nothing flashes).
 *   black     a deep ultramarine-black gradient while the painting and the artworks load. Nothing else.
 *   painting  once everything is ready, Adam is painted in from the bottom-left corner and God from the top-right, the way the
 *             hero is painted (ground, block-in, detail out of focus then settling, edges following the brushwork); the sun
 *             comes up between them, and the name unfolds in the space between the two fingertips.
 *   hand-off  the figures withdraw toward their corners, the name glides up, and the sky is painted in from the great swirl.
 * Reduced motion skips straight to the hero. Earlier versions: docs/archive/.
 */
import { mountIntroArt, T } from './introart'

const MIN_BLACK = 450    // never flash the art in before the page has settled
const FAILSAFE = 9000    // never hold the page longer than this

export function runLoader() {
  const root = document.documentElement
  if (!root.dataset.loading) { window.dispatchEvent(new Event('sky:reveal')); return }
  scrollTo(0, 0)                                                    // the intro always plays from the top, whatever section the reload happened in
  const intro = document.getElementById('intro')
  const art = mountIntroArt(document.getElementById('introart') as HTMLCanvasElement)
  let started = false, done = false

  // dev only (?hold): freeze the intro and inspect any instant. t in seconds: 0..4.8 painting, then the hand-off.
  if (import.meta.env.DEV && location.search.includes('hold')) {
    ;(window as any).__intro = {
      async stage(t: number) {
        await art?.ready
        const ms = t * 1000, hand = T.hand / 1000
        root.dataset.loading = '1'                                   // reset so the pen transitions restart from the start
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
        root.dataset.loading = ms >= T.name ? 'bloom' : '1'
        if (t >= hand + 0.1) delete root.dataset.loading
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
        const after = Math.max(0, t - hand)
        document.getAnimations().forEach(a => { try { a.pause(); a.currentTime = (a instanceof CSSTransition ? (t >= hand + 0.1 ? Math.max(0, after - 0.1) : Math.max(0, t - T.name / 1000)) : t) * 1000 } catch {} })
        art?.pin(ms, Math.min(1, after / (T.out / 1000)))
        ;(window as any).__sky?.pinReveal(Math.max(0, (after - 0.12) / 4.2))
      },
    }
    return
  }

  const handOff = () => {
    if (done) return
    done = true
    art?.dissolve()
    setTimeout(() => { delete root.dataset.loading }, 100)                      // name glides up, tagline begins to focus
    setTimeout(() => window.dispatchEvent(new Event('sky:reveal')), 220)        // the sky is painted in from the great swirl
    setTimeout(() => document.getElementById('brand')?.classList.add('settled'), 4400)
    setTimeout(() => { intro?.classList.add('gone'); art?.destroy() }, 5600)
  }
  const play = () => {
    if (started) return
    started = true
    if (art) art.play()
    setTimeout(() => { root.dataset.loading = 'bloom' }, art ? T.name : 0)     // the name unfolds between the fingertips
    setTimeout(handOff, art ? T.hand : 2400)
  }

  const t0 = performance.now()
  let sky = false
  window.addEventListener('sky:progress', (e) => { if ((e as CustomEvent).detail >= 1) sky = true })
  const ready = art ? art.ready : Promise.resolve(true)
  let artOk = false
  ready.then(() => { artOk = true }).catch(() => { artOk = true })
  const poll = setInterval(() => {
    if (!sky || !artOk || performance.now() - t0 < MIN_BLACK) return
    clearInterval(poll); play()
  }, 40)
  setTimeout(() => { clearInterval(poll); play() }, FAILSAFE - T.hand)
}
