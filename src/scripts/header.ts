/**
 * Header: on the hero only the centred name; the first 300px of scroll glide it to the left gutter and bring the toolbar in (one scrubbed ScrollTrigger drives the one CSS
 * variable --p). Beyond that: a gold hairline along the bar that is the page's progress, and one marker that slides under the chapter you are in.
 */
import { gsap, ScrollTrigger, reduced } from './motion'

const RANGE = 300

let setMenu: (open: boolean) => void = () => {}

export function mountHeader(nav: HTMLElement, brand: HTMLElement) {
  // the small-screen selector: opens a list, closes on a choice, outside press, Escape, or any real scroll
  const menu = nav.querySelector<HTMLElement>('#menu'), btn = menu?.querySelector<HTMLButtonElement>('.menu-btn'), lab = menu?.querySelector<HTMLElement>('.menu-cur')
  let scrollAt = 0
  setMenu = (open) => {
    if (!menu || !btn || (menu.dataset.state === 'open') === open) return
    menu.dataset.state = open ? 'open' : 'closed'; btn.setAttribute('aria-expanded', String(open)); scrollAt = scrollY
  }
  if (menu && btn) {
    btn.addEventListener('click', () => setMenu(menu.dataset.state !== 'open'))
    menu.addEventListener('click', (e) => { const a = (e.target as HTMLElement).closest('a'); if (a) { setMenu(false); const l = links.find(x => x.getAttribute('href') === a.getAttribute('href')); if (l) go(l) } })
    document.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target as Node)) setMenu(false) })
    menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { setMenu(false); btn.focus() } })
    menu.addEventListener('focusout', (e) => { if (!menu.contains(e.relatedTarget as Node | null)) setMenu(false) })
    addEventListener('scroll', () => { if (menu.dataset.state === 'open' && Math.abs(scrollY - scrollAt) > 90) setMenu(false) }, { passive: true })
    addEventListener('resize', () => setMenu(false))
  }
  const measure = () => {
    // the brand's layout position is its place at --p = 1 (the transform is only the glide); centre it at --p = 0. Layout values never depend on the transform or on --dx.
    // The middle is the middle of the intro's own box (the fixed layer the sun is drawn in), so on a phone whose address bar moves the name still sits on the sun.
    const intro = document.getElementById('intro'), w = intro?.clientWidth || document.documentElement.clientWidth, h = intro?.clientHeight || 0
    nav.style.setProperty('--dx', `${Math.round(w / 2 - (brand.offsetLeft + brand.offsetWidth / 2))}px`)
    if (h) nav.style.setProperty('--cy', `${Math.round(h / 2)}px`)
  }
  measure()
  addEventListener('resize', measure); visualViewport?.addEventListener('resize', measure)
  document.fonts?.ready.then(measure)

  const set = (p: number) => { nav.style.setProperty('--p', p.toFixed(4)); const open = p > 0.55; nav.dataset.open = String(open); if (!open) setMenu(false) }
  if (reduced.matches) set(scrollY > 20 ? 1 : 0)
  const s = { p: 0 }
  gsap.to(s, { p: 1, ease: 'none', onUpdate: () => set(s.p), scrollTrigger: { start: 0, end: RANGE, scrub: 0.3 } })

  // the page's progress, as a hairline along the bottom of the bar
  const bar = document.createElement('i'); bar.className = 'prog'; bar.setAttribute('aria-hidden', 'true'); nav.appendChild(bar)
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (st) => nav.style.setProperty('--sp', st.progress.toFixed(4)) })

  // the chapter you are in: one marker slides under its link
  const links = [...nav.querySelectorAll<HTMLAnchorElement>('.links a[href^="#"]')]
  const wrap = nav.querySelector<HTMLElement>('.links')!
  const mark = document.createElement('i'); mark.className = 'mark'; mark.setAttribute('aria-hidden', 'true'); wrap.appendChild(mark)
  gsap.set(mark, { opacity: 0 })
  let cur: HTMLAnchorElement | null = null
  const go = (l: HTMLAnchorElement | null) => {
    if (l === cur) return
    const first = cur === null; cur = l
    links.forEach(x => x.toggleAttribute('aria-current', x === l))
    menu?.querySelectorAll<HTMLAnchorElement>('.menu-list a[href^="#"]').forEach(x => x.toggleAttribute('aria-current', x.getAttribute('href') === l?.getAttribute('href')))
    if (lab) { lab.textContent = l ? (l.querySelector('.t')?.textContent ?? 'Menu') : 'Menu'; lab.dataset.on = String(!!l); btn?.setAttribute('aria-label', l ? `Sections, now in ${lab.textContent}` : 'Sections') }
    if (!l) { gsap.to(mark, { opacity: 0, duration: 0.5 }); return }
    const t = l.querySelector<HTMLElement>('.t') ?? l
    const x = l.offsetLeft + t.offsetLeft, w = t.offsetWidth
    if (first) gsap.set(mark, { x, width: w })
    gsap.to(mark, { x, width: w, opacity: 1, duration: 0.7, ease: 'expo.out', overwrite: true })
  }
  links.forEach((l) => {
    l.addEventListener('click', () => go(l))
    const sec = document.querySelector(l.getAttribute('href')!)
    if (!sec) return
    ScrollTrigger.create({ trigger: sec, start: 'top 55%', end: 'bottom 55%', onToggle: (st) => { if (document.documentElement.dataset.gliding) return; if (st.isActive) go(l); else if (cur === l && scrollY < innerHeight * 0.5) go(null) } })
  })
  ScrollTrigger.create({ start: 0, end: () => innerHeight * 0.5, onLeaveBack: () => { if (!document.documentElement.dataset.gliding) go(null) } })
  addEventListener('resize', () => { const c = cur; cur = null; if (c) go(c) })
}
