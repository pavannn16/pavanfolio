/**
 * The thread down the left margin of Work (variant B). Six treatments of one idea: a line that is drawn as you read down the section, with a mark for each project that wakes up
 * as its project takes the screen. Everything is SVG, redrawn only when the scroll moves; `build` returns update(prog, lit): prog 0..1 is how far down the section the reading line is,
 * lit[i] 0..1 is how much project i is in focus.
 */
const NS = 'http://www.w3.org/2000/svg'
const el = (tag: string, attrs: Record<string, string | number> = {}, parent?: Element) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, String(attrs[k])); parent?.appendChild(e); return e as SVGElement }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const THREADS = ['Ribbon', 'Constellation', 'Spiral', 'Moon', 'Wind', 'Ink', 'Brush and stars']
export type Thread = { update: (prog: number, lit: number[]) => void; setActive?: (on: boolean) => void }


const linePath = (ys: number[], H: number, X: number, amp: number) => {
  let d = `M ${X} 0 L ${X} ${(ys[0] - 40).toFixed(1)}`
  ys.forEach((y, i) => {
    const s = i % 2 ? -1 : 1, y0 = i === 0 ? ys[0] - 40 : ys[i - 1] + 40, y1 = y - 40
    if (i > 0) d += ` C ${X + amp * s} ${lerp(y0, y1, 0.33)}, ${X - amp * s} ${lerp(y0, y1, 0.66)}, ${X} ${y1}`
    d += ` L ${X} ${y + 40}`
  })
  return d + ` C ${X + amp} ${lerp(ys[ys.length - 1] + 40, H, 0.4)}, ${X - amp} ${lerp(ys[ys.length - 1] + 40, H, 0.7)}, ${X} ${H}`
}

// 7. Brush and stars: one continuous brush stroke, made the way the painting is made (many short strokes laid along the flow, in the sky's own blues, cream where the paint is freshest),
// with a Van Gogh moon-star at each project: concentric rings of strokes that turn, a core that breathes, and a crescent that grows from one project to the next.
function buildStarry(host: HTMLElement, ys: number[], H: number): Thread {
  const W = 96, X = 48
  host.style.width = `${W}px`; host.style.left = '-5.5rem'
  const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` }); svg.style.overflow = 'visible'; host.appendChild(svg)
  const defs = el('defs', {}, svg), d = linePath(ys, H, X, 14)
  const clip = el('clipPath', { id: 'sc-base' }, defs), clipRect = el('rect', { x: -60, y: 0, width: W + 120, height: 0 }, clip)
  const hot = el('clipPath', { id: 'sc-hot' }, defs), hotRect = el('rect', { x: -60, y: 0, width: W + 120, height: 0 }, hot)
  const hg = el('linearGradient', { id: 'sc-hg', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 0, y2: 10 }, defs)
  el('stop', { offset: '0', 'stop-color': '#000' }, hg); el('stop', { offset: '1', 'stop-color': '#fff' }, hg)
  const hm = el('mask', { id: 'sc-hm', maskUnits: 'userSpaceOnUse', x: -60, y: 0, width: W + 120, height: H }, defs); el('rect', { x: -60, y: 0, width: W + 120, height: H, fill: 'url(#sc-hg)' }, hm)
  const glowG = el('radialGradient', { id: 'sc-gl' }, defs); el('stop', { offset: '0', 'stop-color': '#ffe7a0', 'stop-opacity': 0.5 }, glowG); el('stop', { offset: '0.5', 'stop-color': '#c9b46a', 'stop-opacity': 0.12 }, glowG); el('stop', { offset: '1', 'stop-color': '#c9b46a', 'stop-opacity': 0 }, glowG)
  const period = (dash: string) => { const a = dash.split(' ').map(Number); const sum = a.reduce((x, y) => x + y, 0); return a.length % 2 ? sum * 2 : sum }
  const strand = (parent: Element, off: number, w: number, dash: string, color: string, dur: number, clipId: string, extra: Record<string, string | number> = {}) => {
    const p = el('path', { d, fill: 'none', stroke: color, 'stroke-width': w, 'stroke-dasharray': dash, 'stroke-linecap': 'round', transform: `translate(${off} 0)`, 'clip-path': `url(#${clipId})`, ...extra }, parent)
    el('animate', { attributeName: 'stroke-dashoffset', from: 0, to: -period(dash), dur: `${dur}s`, repeatCount: 'indefinite' }, p)
  }
  // the unpainted course, barely there
  el('path', { d, fill: 'none', stroke: 'rgba(120,150,230,0.10)', 'stroke-width': 14, 'stroke-linecap': 'round' }, svg)
  const base = el('g', {}, svg)
  const B = [[-7, 2.2, '13 9', '#1f3a85', 11], [-3.5, 3, '9 6 20 8', '#3b62b5', 8.5], [0, 3.6, '22 7 8 9', '#5f86d2', 9.5], [3.5, 2.8, '11 10', '#9db3e6', 7], [7, 2.2, '16 8 6 12', '#22408f', 10]] as const
  B.forEach(([o, w, dash, c, dur]) => strand(base, o, w, dash, c, dur, 'sc-base'))
  const hotG = el('g', { mask: 'url(#sc-hm)' }, svg)             // the freshest paint: cream, only just behind the point you have read to
  ;([[-4.5, 2.2, '10 11', '#efe3b0', 6.5], [-1, 3, '17 7 7 10', '#f6e7ac', 5.5], [3, 2.6, '12 9', '#fff1c8', 6], [6.5, 1.8, '8 12', '#d9cf9c', 7.5]] as const).forEach(([o, w, dash, c, dur]) => strand(hotG, o, w, dash, c, dur, 'sc-hot'))
  // moon-stars
  const marks = ys.map((y, i) => {
    const g = el('g', { transform: `translate(${X} ${y})` }, svg), id = `sm${i}`, r = 9
    const glow = el('circle', { r: 36, fill: 'url(#sc-gl)' }, g); el('animate', { attributeName: 'opacity', values: '0.65;1;0.65', dur: `${5 + i * 0.7}s`, repeatCount: 'indefinite' }, glow)
    const rings = [[14, 1.9, '2.2 2.4', '#f4dd96', 0.95, 38], [20, 1.6, '3 2.2', '#d6defa', 0.8, -52], [26, 1.4, '2 2.8', '#9db3e6', 0.65, 70], [32, 1.2, '1.6 3.4', '#6f8ad0', 0.5, -90]]
    const ringG = rings.map(([rr, w, dash, c, op, dur]) => {
      const rg = el('g', { opacity: op as number }, g)
      el('circle', { r: rr as number, fill: 'none', stroke: c as string, 'stroke-width': w as number, 'stroke-dasharray': dash as string, 'stroke-linecap': 'round' }, rg)
      el('animateTransform', { attributeName: 'transform', type: 'rotate', from: '0 0 0', to: `${(dur as number) > 0 ? 360 : -360} 0 0`, dur: `${Math.abs(dur as number)}s`, repeatCount: 'indefinite' }, rg)
      return rg
    })
    const m = el('mask', { id, maskUnits: 'userSpaceOnUse', x: -14, y: -14, width: 28, height: 28 }, defs)
    el('circle', { r, fill: '#fff' }, m); const shade = el('circle', { r: r * 1.04, cx: r * 1.9, fill: '#000' }, m)
    const core = el('g', { mask: `url(#${id})` }, g)
    el('circle', { r, fill: '#f0d98a', opacity: 0.55 }, core)
    ;[[2.4, '1.6 1.2', '#fff6d0', 8], [4.6, '2.4 1.6', '#f7e4a0', -11], [6.8, '3 1.8', '#e9cf82', 14], [8.7, '3.4 2', '#d4b96a', -17]].forEach(([rr, dash, c, dur]) => {
      const cg = el('g', {}, core); el('circle', { r: rr as number, fill: 'none', stroke: c as string, 'stroke-width': 1.7, 'stroke-dasharray': dash as string, 'stroke-linecap': 'round' }, cg)
      el('animateTransform', { attributeName: 'transform', type: 'rotate', from: '0 0 0', to: `${(dur as number) > 0 ? 360 : -360} 0 0`, dur: `${Math.abs(dur as number)}s`, repeatCount: 'indefinite' }, cg)
    })
    el('animate', { attributeName: 'opacity', values: '0.85;1;0.85', dur: `${3.2 + i * 0.5}s`, repeatCount: 'indefinite' }, core)
    const ph = [0.3, 0.52, 0.78, 1][i] ?? 1
    return { g, glow, ringG, shade, ph, y, r }
  })
  return {
    setActive(on) { on ? svg.unpauseAnimations() : svg.pauseAnimations() },
    update(prog, lit) {
      const y = Math.max(0, Math.min(1, prog)) * H
      clipRect.setAttribute('height', y.toFixed(1)); hotRect.setAttribute('height', y.toFixed(1))
      hg.setAttribute('y1', (y - 190).toFixed(1)); hg.setAttribute('y2', y.toFixed(1))
      marks.forEach((m, i) => {
        const l = Math.max(0, Math.min(1, lit[i] ?? 0))
        m.g.setAttribute('transform', `translate(${X} ${m.y}) scale(${(0.78 + 0.3 * l).toFixed(3)})`)
        m.g.setAttribute('opacity', String((0.42 + 0.58 * l).toFixed(3)))
        m.shade.setAttribute('cx', String(((1 - m.ph * l) * m.r * 1.9).toFixed(2)))
      })
    },
  }
}

export function buildThread(host: HTMLElement, variant: number, ys: number[], H: number): Thread {
  host.innerHTML = ''; host.style.width = ''; host.style.left = ''
  if (variant === 7) return buildStarry(host, ys, H)
  const W = 64, X = 32
  const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` }); svg.style.overflow = 'visible'; host.appendChild(svg)
  const defs = el('defs', {}, svg)
  // the line: down the centre, swaying between the marks (not for the plain one)
  const amp = variant === 6 ? 0 : variant === 4 ? 9 : 15
  let d = `M ${X} 0 L ${X} ${(ys[0] - 40).toFixed(1)}`; let cy = ys[0] - 40, cx = X
  ys.forEach((y, i) => {
    const s = i % 2 ? -1 : 1, y0 = i === 0 ? ys[0] - 40 : ys[i - 1] + 40, y1 = y - 40
    if (i > 0) d += ` C ${X + amp * s} ${lerp(y0, y1, 0.33)}, ${X - amp * s} ${lerp(y0, y1, 0.66)}, ${X} ${y1}`
    d += ` L ${X} ${y + 40}`
  })
  d += ` C ${X + amp} ${lerp(ys[ys.length - 1] + 40, H, 0.4)}, ${X - amp} ${lerp(ys[ys.length - 1] + 40, H, 0.7)}, ${X} ${H}`
  const probe = el('path', { d, fill: 'none' }, svg); const L = (probe as unknown as SVGPathElement).getTotalLength()
  const P = probe as unknown as SVGPathElement
  // y -> length (the line runs downward only), so the reading line can be placed on it
  const lenAtY = (y: number) => { let lo = 0, hi = L; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (P.getPointAtLength(m).y < y) lo = m; else hi = m } return (lo + hi) / 2 }
  const clipId = `tc${variant}`, clip = el('clipPath', { id: clipId }, defs), clipRect = el('rect', { x: -40, y: 0, width: W + 80, height: 0 }, clip)
  const grad = el('linearGradient', { id: `tg${variant}`, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 0, y2: H }, defs)
  ;[[0, '#243a86'], [0.45, '#4d74c4'], [1, '#eadfa8']].forEach(([o, c]) => el('stop', { offset: String(o), 'stop-color': String(c) }, grad))
  const star = (cxs: number, cys: number, r: number, parent: Element) => {      // a Van Gogh star: concentric rings of short strokes round a bright core
    const g = el('g', { transform: `translate(${cxs} ${cys})` }, parent)
    const halo = el('circle', { r: r * 1.9, fill: `url(#sg${variant})` }, g)
    const rings = [1, 0.62, 0.34].map((k, i) => el('circle', { r: r * k, fill: 'none', stroke: i === 0 ? '#9fb2e6' : '#efe3b0', 'stroke-width': i === 0 ? 1 : 1.3, 'stroke-dasharray': i === 0 ? '1.6 2.6' : i === 1 ? '2.2 2' : '1.6 1.4', 'stroke-linecap': 'round', opacity: 0.85 - i * 0.1 }, g))
    const core = el('circle', { r: r * 0.2, fill: '#fff6d4' }, g)
    return { g, halo, rings, core }
  }
  const sg = el('radialGradient', { id: `sg${variant}` }, defs); el('stop', { offset: '0', 'stop-color': '#ffe9a8', 'stop-opacity': 0.55 }, sg); el('stop', { offset: '1', 'stop-color': '#ffe9a8', 'stop-opacity': 0 }, sg)
  const rough = el('filter', { id: `tr${variant}`, x: '-50%', y: '-5%', width: '200%', height: '110%' }, defs)   // brush edge
  el('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.8, numOctaves: 2, seed: 4 }, rough); el('feDisplacementMap', { in: 'SourceGraphic', scale: 3.2 }, rough)

  const track = (w: number, color: string, extra: Record<string, string | number> = {}) => el('path', { d, fill: 'none', stroke: color, 'stroke-width': w, 'stroke-linecap': 'round', ...extra }, svg)
  const filled = (w: number, color: string, extra: Record<string, string | number> = {}) => { const p = el('path', { d, fill: 'none', stroke: color, 'stroke-width': w, 'stroke-linecap': 'round', 'clip-path': `url(#${clipId})`, ...extra }, svg); return p }
  const at = (prog: number) => { const l = lenAtY(prog * H), pt = P.getPointAtLength(l); return pt }
  let head: ReturnType<typeof star> | null = null
  const nodes: { g: SVGElement; set: (lit: number) => void }[] = []

  if (variant === 1) {                                              // Ribbon: a brush-stroke ribbon of the painting's blues turning to cream, with a star riding its head
    track(4, 'rgba(110,140,220,0.16)', { filter: `url(#tr1)` })
    filled(6.5, `url(#tg1)`, { filter: `url(#tr1)` }); filled(1.4, 'rgba(255,255,255,0.35)', { 'stroke-dasharray': '2 6', transform: 'translate(1.5 0)' })
    head = star(X, 0, 7.5, svg)
    ys.forEach(y => { const g = el('g', { transform: `translate(${X} ${y})` }, svg); const ring = el('circle', { r: 5, fill: '#05070f', stroke: '#e9dca0', 'stroke-width': 1.2 }, g); const dot = el('circle', { r: 2.2, fill: '#f4dd96', opacity: 0 }, g); nodes.push({ g, set: l => { dot.setAttribute('opacity', String(l)); ring.setAttribute('opacity', String(0.4 + 0.6 * l)) } }) })
  } else if (variant === 2) {                                       // Constellation: one Van Gogh star per project, joined by a dotted line that is laid down as you read
    track(1.6, 'rgba(160,180,240,0.22)', { 'stroke-dasharray': '0.1 6' }); filled(1.8, '#efe3b0', { 'stroke-dasharray': '0.1 6' })
    const seed = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5; return s - Math.floor(s) }
    for (let i = 0; i < 26; i++) el('circle', { cx: 6 + seed(i) * 52, cy: seed(i + 40) * H, r: 0.7 + seed(i + 9) * 0.9, fill: '#cdd6f5', opacity: 0.16 + seed(i + 70) * 0.2 }, svg)
    ys.forEach(y => { const s = star(X, y, 11, svg); nodes.push({ g: s.g, set: l => { s.g.setAttribute('opacity', String(0.4 + 0.6 * l)); s.halo.setAttribute('opacity', String(l)); s.rings.forEach((r, k) => r.setAttribute('transform', `rotate(${(k % 2 ? -1 : 1) * l * 140})`)); s.g.setAttribute('transform', `translate(${X} ${y}) scale(${0.78 + 0.32 * l})`) } }) })
  } else if (variant === 3) {                                       // Spiral: the painting's own spiral turns at each mark as it comes into view
    track(1, 'rgba(180,200,255,0.18)'); filled(1.5, 'rgba(244,221,150,0.8)')
    ys.forEach((y, i) => { const g = el('g', { transform: `translate(${X} ${y})` }, svg); const im = el('image', { href: '/art/work-star.webp', x: -22, y: -22, width: 44, height: 44 }, g); nodes.push({ g, set: l => { im.setAttribute('opacity', String(0.25 + 0.75 * l)); im.setAttribute('transform', `rotate(${(i * 40 + l * 200).toFixed(1)}) scale(${(0.7 + 0.4 * l).toFixed(3)})`) } }) })
  } else if (variant === 4) {                                       // Moon: the four marks are one moon, a thin crescent growing to full as the projects go by
    track(1, 'rgba(180,200,255,0.2)'); filled(1.5, 'rgba(244,221,150,0.85)')
    ys.forEach((y, i) => {
      const g = el('g', { transform: `translate(${X} ${y})` }, svg), r = 9, cp = el('clipPath', { id: `mc${i}` }, defs); el('circle', { r }, cp)
      el('circle', { r, fill: '#070a16', stroke: 'rgba(233,236,232,0.35)', 'stroke-width': 1 }, g)
      const lit = el('circle', { r, fill: '#f4dd96', 'clip-path': `url(#mc${i})`, opacity: 0.95 }, g)
      const shade = el('circle', { r: r * 1.05, fill: '#070a16', 'clip-path': `url(#mc${i})` }, g)
      const ph = [0.2, 0.45, 0.75, 1][i] ?? 1
      nodes.push({ g, set: l => { const f = ph * l; shade.setAttribute('cx', String(((1 - f) * r * 1.9).toFixed(2))); lit.setAttribute('opacity', String((0.15 + 0.85 * Math.min(1, l * 1.4)).toFixed(2))) } })
    })
  } else if (variant === 5) {                                       // Wind: three strands of the painting's flow run down the margin; a star rides the head
    ;[-7, 0, 7].forEach((o, k) => { const t = { transform: `translate(${o} 0)`, 'stroke-dasharray': k === 1 ? '38 12' : '24 18' }; track(1, 'rgba(120,150,230,0.12)', { transform: `translate(${o} 0)` }); const f = filled(k === 1 ? 1.8 : 1.2, k === 1 ? '#e6dba6' : '#7f9bdc', t as Record<string, string | number>); f.setAttribute('class', 'wb-flow'); f.style.animationDuration = `${4 + k * 1.3}s`; if (k === 2) f.style.animationDirection = 'reverse' })
    head = star(X, 0, 6.5, svg)
    ys.forEach(y => { const g = el('g', { transform: `translate(${X} ${y})` }, svg); const dot = el('circle', { r: 3, fill: '#f4dd96' }, g); nodes.push({ g, set: l => { dot.setAttribute('opacity', String(0.25 + 0.75 * l)); dot.setAttribute('r', String((2.4 + 1.8 * l).toFixed(2))) } }) })
  } else {                                                          // Ink: one hairline, a small bead at the reading point, a hollow ring per project that fills
    track(1, 'rgba(233,236,232,0.14)'); filled(1.3, 'rgba(244,221,150,0.9)')
    const bead = el('circle', { r: 3, fill: '#fff3cf' }, svg); const glow = el('circle', { r: 11, fill: `url(#sg6)` }, svg)
    ys.forEach(y => { const g = el('g', { transform: `translate(${X} ${y})` }, svg); const ring = el('circle', { r: 5.5, fill: '#05070f', stroke: 'rgba(233,236,232,0.7)', 'stroke-width': 1 }, g); const dot = el('circle', { r: 3, fill: '#f4dd96', opacity: 0 }, g); nodes.push({ g, set: l => { dot.setAttribute('opacity', String(l)); ring.setAttribute('stroke', l > 0.5 ? '#f4dd96' : 'rgba(233,236,232,0.7)') } }) })
    ;(head as unknown) = { g: bead, halo: glow }
  }

  return {
    update(prog, lit) {
      const p = Math.max(0, Math.min(1, prog)), pt = at(p)
      clipRect.setAttribute('height', String(Math.max(0, pt.y).toFixed(1)))
      if (head) { head.g.setAttribute('transform', variant === 6 ? '' : `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)}) rotate(${(p * 540).toFixed(1)})`); if (variant === 6) { (head.g).setAttribute('cx', pt.x.toFixed(1)); (head.g).setAttribute('cy', pt.y.toFixed(1)); head.halo.setAttribute('cx', pt.x.toFixed(1)); head.halo.setAttribute('cy', pt.y.toFixed(1)) } }
      nodes.forEach((n, i) => n.set(Math.max(0, Math.min(1, lit[i] ?? 0))))
    },
  }
}
