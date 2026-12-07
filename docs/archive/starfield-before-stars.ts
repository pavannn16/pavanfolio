/**
 * Hero: Vincent van Gogh, "The Starry Night" (1889, public domain), full-bleed.
 *
 *  - The painting keeps its own colours. Its brush strokes flow along a flow map computed from the
 *    painting itself (scripts/prep-flow.py), two-phase advected so the motion is endless and one-way.
 *  - The copy (quote + name) stays crisp DOM text, untouched. The painting makes room for it: a soft
 *    pool of shade under each block, and the strokes part around them, so type and paint sit together.
 *  - The pointer stirs the paint.
 *
 * Perf: one draw call, two textures, no libraries; adaptive pixel budget; paused off-screen/hidden.
 */

const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;    // the painting
uniform sampler2D uFlow;   // stroke direction * speed, motion mask
uniform sampler2D uStroke; // stroke-aligned noise: dashes along the painter's strokes (R) and long sweeps (G)
uniform vec2  uRes;
uniform float uTime;
uniform vec2  uMouse;      // -1..1, eased (parallax)
uniform vec2  uPtr;        // pointer in screen uv (y up)
uniform float uPtrV;       // pointer speed 0..1, decays when still
uniform float uScroll;     // 0..1 across the hero
uniform vec4  uPoolA;      // shade pool under the quote: centre xy, radius xy (screen uv)
uniform vec4  uPoolB;      // shade pool under the name
uniform vec4  uCrop;       // cover-fit window into the texture: u0, v0, du, dv
uniform float uReveal;     // 0..1: the painting is revealed outward from the name
uniform vec2  uFlowCfg;    // x: slide length (texture-height units), y: cycle seconds
out vec4 o;

const vec3 LUMA = vec3(0.299, 0.587, 0.114);
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
// soft elliptical pool, 1 at the centre, 0 outside, smooth in between
float pool(vec2 s, vec4 P) {
  vec2 d = (s - P.xy) / max(P.zw, vec2(1e-4));
  return 1.0 - smoothstep(0.35, 1.0, length(d));
}
// direction pointing away from the pool, fading with distance
vec2 away(vec2 s, vec4 P) {
  vec2 d = (s - P.xy) / max(P.zw, vec2(1e-4));
  float r = length(d);
  return d / (r + 0.05) * (1.0 - smoothstep(0.5, 1.4, r));
}

void main() {
  vec2 s = gl_FragCoord.xy / uRes;
  float asp = uRes.x / uRes.y;
  float t = uTime;

  vec2 lc = (s - 0.5) / (1.0 + 0.03 * uScroll) + 0.5 + uMouse * vec2(0.005, -0.004);
  vec2 uv = uCrop.xy + lc * uCrop.zw;

  // ---- intro: painted in outward from the name, the way a painter works --------------------------------
  // a ground of ultramarine first, then the colour; every stroke lands as a crisp dash along its own direction
  // (stroke-aligned noise), and slides a little way along that direction into its place.
  vec2 sk = texture(uStroke, uv).rg;
  float rd = length((s - vec2(0.5, 0.92)) * vec2(asp, 1.0)) / (1.0 + 0.5 * asp);
  float ur = uReveal * uReveal * (3.0 - 2.0 * uReveal);                                // eased clock
  float rvv = ur * 1.9 - rd - (0.70 * sk.r + 0.30 * sk.g) * 0.50;
  float rGround = smoothstep(0.0, 0.18, rvv + 0.34) * smoothstep(0.0, 0.03, uReveal);
  float rColour = smoothstep(0.0, 0.20, rvv);
  float rFocus = clamp((0.34 - rvv) * 11.0, 0.0, 4.2);                                   // a blur gradient: freshly laid paint is soft, then comes into focus
  float rEdge = smoothstep(0.0, 0.05, rvv) * (1.0 - smoothstep(0.05, 0.22, rvv));

  // ---- the paint flows ---------------------------------------------------------------------
  // The sky strokes run along themselves: flow map = direction of the painter's own strokes (sign-coherent, so strokes
  // merge and collide where the painter's did), slowed where flows meet. Two copies of the painting slid along the flow
  // half a cycle apart, handed over with a smooth cosine: one phase wave travelling across the picture, no pulse, no pop.
  vec2 f = texture(uFlow, uv).rg * 2.0 - 1.0;
  vec2 dir = vec2(f.x / 1.263, f.y) * uFlowCfg.x;                // texture-height units
  float cyc = t / uFlowCfg.y + 0.35 * (uv.x + uv.y);
  float p0 = fract(cyc), p1 = fract(cyc + 0.5);
  float wB = 0.5 + 0.5 * cos(6.2832 * p0);
  vec2 uvS = uv + vec2(f.x / 1.263, f.y) * (1.0 - rColour) * 0.05;                     // strokes glide into place along the flow
  vec3 src = mix(texture(uTex, uvS - dir * p0, rFocus).rgb, texture(uTex, uvS - dir * p1, rFocus).rgb, wB);
  float l = dot(src, LUMA);

  // stars and moon twinkle: brightness only, hue untouched
  float tw = 0.5 + 0.5 * sin(t * 0.9 + 18.85 * vn(uv * 9.0));
  float glow = smoothstep(0.55, 0.92, l);
  vec3 col = src * (1.0 + 0.16 * tw * glow);
  vec3 halo = textureLod(uTex, uv, 3.6).rgb;
  col += halo * smoothstep(0.45, 0.80, dot(halo, LUMA)) * (0.07 + 0.10 * tw);
  // the painting as it is: real colours and tone. Only a touch of clarity, so brushwork stays crisp when scaled up.
  vec3 soft = textureLod(uTex, uv, 2.2).rgb;
  float detail = l - dot(soft, LUMA);                           // local brushwork contrast, reused below
  // vibrance, not contrast: lift the quieter colours, leave the vivid ones alone; a little more light overall
  float lm = dot(col, LUMA);
  float satur = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
  col = mix(vec3(lm), col, 1.0 + 0.30 * (1.0 - satur));
  col = pow(col, vec3(1.0)) * 1.03;

  // ---- room for the copy: a soft colour-field glaze, a smooth tonal gradient (no black, no hard edge) ----
  vec2 dA = (s - uPoolA.xy) / (uPoolA.zw * 1.35), dB = (s - uPoolB.xy) / (uPoolB.zw * 1.35);
  float gA = exp(-dot(dA, dA) * 1.7), gB = exp(-dot(dB, dB) * 1.7);
  float gl2 = clamp(max(gA * 0.95, gB * 0.78) + detail * 0.30, 0.0, 1.0);
  gl2 = 1.0 - (1.0 - gl2) * (1.0 - (1.0 - smoothstep(0.0, 0.58, s.x)) * 0.42);      // and a long, soft fall of tone from the left edge          // brushwork roughens the edge a little
  vec3 inkBlue = vec3(0.008, 0.020, 0.075), teal = vec3(0.014, 0.095, 0.165);
  vec3 glaze = mix(inkBlue, teal, smoothstep(-1.1, 1.1, dA.x * 0.55 + dA.y * 0.9)) + col * 0.12;   // deep at the base, lifting toward the sky
  col = mix(col, glaze, gl2);

  // ---- frame: soft vignette, bottom melts into the page ------------------------------------
  float r = length((s - 0.5) * vec2(1.0, 1.15));
  float vig = 1.0 - smoothstep(0.60, 1.20, r) * 0.5;
  float bottom = smoothstep(0.0, 0.20, s.y);
  col *= vig * bottom * (1.0 - 0.5 * uScroll);
  col += vec3(0.01, 0.30, 0.22) * exp(-length((s - vec2(0.10, 0.02)) * vec2(1.0, 1.5)) * 2.6) * 0.06;

  // intro, part two: the ground of ultramarine, then the colour, over the same strokes (see the reveal block above)
  vec3 painted = col;
  vec3 ground = vec3(dot(painted, LUMA)) * vec3(0.17, 0.30, 0.78) * 0.9;
  col = mix(vec3(0.0), ground, rGround);
  col = mix(col, painted, rColour);
  col += vec3(0.96, 0.84, 0.52) * rEdge * 0.08;
  col += (h21(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;       // dither: no banding in the dark
  o = vec4(col, 1.0);
}`

export function mountStarfield(canvas: HTMLCanvasElement, host: HTMLElement, textureUrl: string) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' })
  if (!gl) { host.dataset.fallback = 'true'; return () => {} }

  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s))
    return s
  }
  const prog = gl.createProgram()!
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); host.dataset.fallback = 'true'; return () => {} }
  gl.useProgram(prog)

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW) // one fullscreen triangle
  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

  const U = (n: string) => gl.getUniformLocation(prog, n)
  const uRes = U('uRes'), uTime = U('uTime'), uMouse = U('uMouse'), uPtr = U('uPtr'), uPtrV = U('uPtrV'), uScroll = U('uScroll'),
        uPoolA = U('uPoolA'), uPoolB = U('uPoolB'), uCrop = U('uCrop'), uReveal = U('uReveal')

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const coarse = matchMedia('(pointer: coarse)').matches
  const FPS = coarse ? 30 : 60
  let maxPx = coarse ? 1.3e6 : 2.8e6 // pixel budget; adapts down if frames run long

  // ---- textures: the painting and its flow map ---------------------------------------
  const FLOW = { length: 0.03, cycle: 4.2 }   // how far a stroke slides per cycle (texture-height units), and how long a cycle lasts
  let texAspect = 1.263, ready = false, loaded = 0
  let revealWanted = false, revealAt = -1                     // the intro asks for the reveal; it starts once the painting can be drawn
  const texs: (WebGLTexture | null)[] = []
  const upload = (unit: number, img: HTMLImageElement, mip: boolean) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    if (texs[unit]) gl.deleteTexture(texs[unit])
    texs[unit] = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texs[unit])
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img)
    if (mip) gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT)
  }
  const load = (url: string, unit: number, mip: boolean) => {
    const img = new Image(); img.decoding = 'async'
    img.onload = () => {
      upload(unit, img, mip)
      if (unit === 0) texAspect = img.naturalWidth / img.naturalHeight
      window.dispatchEvent(new CustomEvent('sky:progress', { detail: (loaded + 1) / 3 }))
      if (++loaded === 3) {
        gl.uniform1i(U('uTex'), 0); gl.uniform1i(U('uFlow'), 1); gl.uniform1i(U('uStroke'), 2)
        gl.uniform2f(U('uFlowCfg'), FLOW.length, FLOW.cycle)
        ready = true; layout(); draw(0)
        host.dataset.ready = 'true'
        // then swap in the sharper scan (skipped on data-saver / touch devices)
        const nav = navigator as any
        if (!coarse && !nav.connection?.saveData) {
          const hd = new Image(); hd.decoding = 'async'
          hd.onload = () => { upload(0, hd, true); if (ready) draw(clock()) }
          hd.src = textureUrl.replace(/starry-night\.webp$/, 'starry-night-hd.webp')
        }
      }
    }
    img.onerror = () => { host.dataset.fallback = 'true' }
    img.src = url
  }
  load(textureUrl, 0, true)
  load(textureUrl.replace(/starry-night\.webp$/, 'starry-flow.png'), 1, false)
  load(textureUrl.replace(/starry-night\.webp$/, 'starry-strokes.png'), 2, false)

  // ---- layout: full-bleed cover-fit crop, plus where the copy sits -------------------------
  let crop = [0, 0, 1, 1]
  let poolA = [0.2, 0.5, 0.3, 0.3], poolB = [0.5, 0.95, 0.15, 0.06]
  const pools = () => {
    const H = host.getBoundingClientRect(), W = H.width, Hh = H.height
    const quote = host.querySelector('#quote')?.getBoundingClientRect()
    if (quote) poolA = [((quote.left + quote.right) / 2 - H.left) / W, 1 - ((quote.top + quote.bottom) / 2 - H.top) / Hh, (quote.width / W) * 0.78 + 0.05, (quote.height / Hh) * 0.78 + 0.05]
    // the name rests centred at the top of the hero (width is layout-only, so the glide transform does not matter)
    const brand = document.getElementById('brand') as HTMLElement | null
    if (brand) {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      const cy = 1 - (3.2 * rem) / Hh                                // final resting centre line (3.2rem), not the loader's
      poolB = [0.5, cy, (brand.offsetWidth / W) * 0.75 + 0.05, (brand.offsetHeight / Hh) * 1.5 + 0.03]
    }
  }
  const layout = () => {
    const ra = host.clientWidth / host.clientHeight
    if (ra > texAspect) { const dv = texAspect / ra; crop = [0, (1 - dv) * 0.5, 1, dv] }      // wide: trim sky/village evenly
    else { const du = ra / texAspect; crop = [(1 - du) * 0.58, 0, du, 1] }                    // tall: keep swirl + moon
    pools()
  }

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2)
    let w = host.clientWidth * dpr, h = host.clientHeight * dpr
    const k = Math.min(1, Math.sqrt(maxPx / (w * h)))
    w = Math.max(2, Math.round(w * k)); h = Math.max(2, Math.round(h * k))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    gl.viewport(0, 0, w, h)
    layout()
    if (ready) draw(clock())
  }

  // ---- pointer: parallax + a stirring vortex ----------------------------------------
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 }
  const ptr = { x: 0.5, y: 0.5, px: 0.5, py: 0.5, v: 0 }
  const onMove = (e: PointerEvent) => {
    mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1
    const r = host.getBoundingClientRect()
    ptr.x = (e.clientX - r.left) / r.width
    ptr.y = 1 - (e.clientY - r.top) / r.height
  }
  if (!coarse && !reduce) addEventListener('pointermove', onMove, { passive: true })

  // ---- loop ----------------------------------------------------------------------------
  let visible = true, running = false, raf = 0, last = 0, slow = 0
  const t0 = performance.now()
  const clock = () => (performance.now() - t0) / 1000
  let devReveal = -1                                          // dev only: pin the reveal to inspect a frame
  const onReveal = () => { revealWanted = true }
  window.addEventListener('sky:reveal', onReveal)
  const draw = (sec: number) => {
    if (revealWanted && revealAt < 0 && ready) revealAt = performance.now()
    const reveal = devReveal >= 0 ? devReveal : reduce ? 1 : revealAt < 0 ? 0 : Math.min(1, (performance.now() - revealAt) / 3200)
    gl.uniform1f(uReveal, reveal)
    mouse.x += (mouse.tx - mouse.x) * 0.05
    mouse.y += (mouse.ty - mouse.y) * 0.05
    const moved = Math.hypot(ptr.x - ptr.px, ptr.y - ptr.py)
    ptr.v += (Math.min(1, moved * 14) - ptr.v) * 0.12 - ptr.v * 0.02   // rises while moving, settles when still
    ptr.px = ptr.x; ptr.py = ptr.y
    gl.uniform2f(uRes, canvas.width, canvas.height)
    gl.uniform1f(uTime, reduce ? 20 : sec)
    gl.uniform2f(uMouse, mouse.x, mouse.y)
    gl.uniform2f(uPtr, ptr.x, ptr.y)
    gl.uniform1f(uPtrV, Math.max(0, ptr.v))
    gl.uniform1f(uScroll, Math.min(1, Math.max(0, scrollY / Math.max(1, host.clientHeight))))
    gl.uniform4f(uPoolA, poolA[0], poolA[1], poolA[2], poolA[3])
    gl.uniform4f(uPoolB, poolB[0], poolB[1], poolB[2], poolB[3])
    gl.uniform4f(uCrop, crop[0], crop[1], crop[2], crop[3])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  if (import.meta.env.DEV) (window as any).__sky = { draw, pinReveal: (v: number) => { devReveal = v; draw(clock()) } }   // dev only: render any instant, for frame inspection

  const ro = new ResizeObserver(resize); ro.observe(host); resize()
  document.fonts?.ready.then(() => { layout(); if (ready) draw(clock()) })

  const frame = (now: number) => {
    raf = 0
    if (!visible || document.hidden) { running = false; return }
    const dt = now - last
    if (ready && dt >= 1000 / FPS - 1) {
      last = now; draw((now - t0) / 1000)
      // adaptive quality: sustained long frames lower the pixel budget
      if (dt > 26) { if (++slow > 45 && maxPx > 1.0e6) { maxPx *= 0.78; slow = 0; resize() } } else slow = Math.max(0, slow - 1)
    }
    if (!reduce) raf = requestAnimationFrame(frame)
  }
  const start = () => { if (!running) { running = true; raf = requestAnimationFrame(frame) } }

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start() })
  io.observe(host)
  const onVis = () => { if (!document.hidden) start() }
  document.addEventListener('visibilitychange', onVis)
  start()

  return () => {
    cancelAnimationFrame(raf); ro.disconnect(); io.disconnect()
    window.removeEventListener('sky:reveal', onReveal); removeEventListener('pointermove', onMove); document.removeEventListener('visibilitychange', onVis)
  }
}
