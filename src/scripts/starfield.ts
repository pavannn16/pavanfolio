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
uniform float uExt;        // fraction of the canvas that lies BELOW the hero: the painting bleeds into the next section there
uniform vec4  uCrop;       // cover-fit window into the texture: u0, v0, du, dv
uniform float uTexAsp;     // the painting's width / height
uniform float uReveal;     // 0..1: the painting is built up outward from the great swirl
uniform vec2  uFlowCfg;    // x: slide length (texture-height units), y: cycle seconds
out vec4 o;

const vec3 LUMA = vec3(0.299, 0.587, 0.114);
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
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
  vec2 sc = gl_FragCoord.xy / uRes;
  vec2 s = vec2(sc.x, (sc.y - uExt) / (1.0 - uExt));        // hero-relative: 0..1 across the hero, below 0 in the bleed under it
  float asp = uRes.x / uRes.y;
  float t = uTime;

  vec2 lc = (s - 0.5) / (1.0 + 0.03 * uScroll) + 0.5 + uMouse * vec2(0.005, -0.004);
  vec2 uv = uCrop.xy + lc * uCrop.zw;
  float below = max(0.0, -s.y);                                  // how far under the hero this pixel is (hero heights)

  // ---- intro ------------------------------------------------------------------------------------------
  // After the hand-off the sky is built up from the great swirl in the middle of the painting, as the name leaves the centre:
  // a ground in the painting's own tones, then a soft block-in, then the detail, which arrives slightly out of focus and settles.
  // Stroke-aligned noise only roughens the edge a little, so it follows the brushwork and stays clean.
  float rdS = min(0.62, max(0.0, length((uv - vec2(0.531, 0.667)) * vec2(uTexAsp, 1.0)) - 0.07));   // capped, so the build-up is complete everywhere at the end
  vec2 sk = texture(uStroke, uv).rg;
  float ur = uReveal * uReveal * (3.0 - 2.0 * uReveal);                                // eased clock
  float rvv = ur * 2.05 - rdS * 2.3 - (0.7 * sk.r + 0.3 * sk.g) * 0.16;
  float rGround = smoothstep(0.0, 0.34, rvv + 0.34) * smoothstep(0.0, 0.03, uReveal);
  float rBlock  = smoothstep(0.0, 0.34, rvv + 0.14) * smoothstep(0.0, 0.03, uReveal);   // nothing of the painting before the reveal begins
  float rColour = smoothstep(0.0, 0.40, rvv);
  float rFocus = (1.0 - smoothstep(0.0, 0.45, rvv)) * 1.7 + smoothstep(0.0, 0.04, below) * 7.5;          // blurred hard right under the hero, so the rows it carries on from become a smooth atmosphere, not streaks                             // the newest paint is out of focus, then settles

  // ---- the paint flows ---------------------------------------------------------------------
  // The sky strokes run along themselves: flow map = direction of the painter's own strokes (sign-coherent, so strokes
  // merge and collide where the painter's did), slowed where flows meet. Two copies of the painting slid along the flow
  // half a cycle apart, handed over with a smooth cosine: one phase wave travelling across the picture, no pulse, no pop.
  vec2 f = texture(uFlow, uv).rg * 2.0 - 1.0;
  vec2 dir = vec2(f.x / uTexAsp, f.y) * uFlowCfg.x;                // texture-height units; the map itself is oriented so the paint travels outward along each swirl's arms, from its centre
  float cyc = t / uFlowCfg.y + 0.35 * (uv.x + uv.y);
  float p0 = fract(cyc), p1 = fract(cyc + 0.5);
  float wB = 0.5 + 0.5 * cos(6.2832 * p0);
  vec2 uvS = uv;
  vec2 uA = uvS - dir * p0, uB = uvS - dir * p1;
  float bias = rFocus - 0.12;                                    // as the mip chain gives it, a hair crisper
  vec3 src = mix(texture(uTex, uA, bias).rgb, texture(uTex, uB, bias).rgb, wB);
  // two copies of the paint, half a cycle apart, average to a slightly softer picture mid-cycle: put back exactly what the average loses (unsharp, on the blend itself)
  vec3 srcSoft = mix(textureLod(uTex, uA, 1.6 + rFocus).rgb, textureLod(uTex, uB, 1.6 + rFocus).rgb, wB);
  src = clamp(src + (src - srcSoft) * (0.22 * (1.0 - smoothstep(0.0, 0.5, rFocus))), 0.0, 1.0);
  // under the hero: no mirror and no smeared last row, but a heavily softened read of the painting's own lowest band that changes slowly with depth
  float seam = -s.y + (fbm(vec2(s.x * 5.0 + 7.0, 2.0 + t * 0.01)) - 0.5) * 0.14;          // an irregular, cloud-shaped seam, not a ruled line
  vec2 hz = vec2(uv.x + (fbm(vec2(s.x * 3.5, below * 7.0 + 3.0)) - 0.5) * 0.22, 0.02 + below * 0.85 + (fbm(vec2(s.x * 6.0 + 9.0, below * 5.0)) - 0.5) * 0.08);
  vec3 haze = textureLod(uTex, hz, 5.5).rgb * 1.05;
  src = mix(src, haze, smoothstep(-0.07, 0.11, seam));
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
  float r = length((vec2(s.x, clamp(s.y, 0.0, 1.0)) - 0.5) * vec2(1.0, 1.15));
  float vig = 1.0 - smoothstep(0.60, 1.20, r) * 0.5;
  float leftW = 1.0 - smoothstep(0.30, 0.78, s.x);                                  // the dark base belongs to the bottom left, under the copy
  // Inside the hero the painting is whole (nothing is trimmed). Below the hero it carries on and thins out along a billowing, cloud-shaped edge:
  // slow lumps and smaller curls, broken up along the brushwork, drifting very slowly. Under the copy (left) it still ends in the long soft dark.
  float depth = max(0.0, -s.y);                                                     // in hero heights
  float E = uExt / (1.0 - uExt);
  float lump = fbm(vec2(s.x * 3.1 + t * 0.012, 3.0)), curl = fbm(vec2(s.x * 6.5 - t * 0.02, depth * 5.0 + 11.0));
  float reach = E * (0.30 + 0.62 * lump + 0.18 * curl);
  float tb = (reach - depth) / (E * 0.30) + (texture(uStroke, uv).r - 0.5) * 0.6 + (curl - 0.45) * 0.6;
  float bleed = smoothstep(0.0, 1.0, tb);
  float leftDark = smoothstep(0.0, 0.20, s.y);
  float bottom = mix(1.0, leftDark, leftW) * (s.y >= 0.0 ? 1.0 : bleed);
  float frame = vig * bottom * (1.0 - 0.5 * uScroll);
  col *= frame;
  col += vec3(0.01, 0.30, 0.22) * exp(-length((s - vec2(0.10, 0.02)) * vec2(1.0, 1.5)) * 2.6) * 0.06;

  // intro, build-up: ground, block-in, detail. Black until the reveal begins.
  vec3 painted = col;
  vec3 ground = vec3(dot(painted, LUMA)) * vec3(0.17, 0.30, 0.78) * 0.9;     // (already framed: it is made from the framed painting)
  vec3 block = textureLod(uTex, uv, 1.3).rgb * 0.94 * frame;       // the build-up layers obey the same frame, so the painting leaves along the cloud edge in every stage
  col = mix(vec3(0.0), ground, rGround);
  col = mix(col, block, rBlock);
  col = mix(col, painted, rColour);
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
        uPoolA = U('uPoolA'), uPoolB = U('uPoolB'), uCrop = U('uCrop'), uTexAsp = U('uTexAsp'), uExt = U('uExt'), uReveal = U('uReveal')

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const coarse = matchMedia('(pointer: coarse)').matches
  const BLEED = 0.34                      // how far the painting may carry on below the hero, in hero heights
  canvas.style.height = `${(1 + BLEED) * 100}%`
  const FPS = coarse ? 30 : 60
  let maxPx = coarse ? 1.3e6 : 2.8e6 // pixel budget; adapts down if frames run long

  // ---- textures: the painting and its flow map ---------------------------------------
  const FLOW = { length: 0.03, cycle: 4.2 }   // how far a stroke slides per cycle (texture-height units), and how long a cycle lasts
  let texAspect = 1.7767, ready = false, loaded = 0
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
    // the painting is 16:9 (a wide version made for this page), so ordinary screens show nearly all of it; only the extremes are trimmed
    if (ra > texAspect) { const dv = texAspect / ra; crop = [0, (1 - dv) * 0.22, 1, dv] }     // ultra-wide: keep the sky and the moon, trim the village
    else { const du = ra / texAspect; crop = [(1 - du) * 0.5, 0, du, 1] }                     // tall: the middle, with the swirls
    pools()
  }

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2)
    let w = host.clientWidth * dpr, h = host.clientHeight * (1 + BLEED) * dpr          // the canvas runs on below the hero (see BLEED)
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
  let waiting = !reduce && !!document.documentElement.dataset.loading      // the intro is on top: the sky is black until it asks for the reveal, so it does not draw (two heavy shaders at once made the intro stutter)
  const onReveal = () => { revealWanted = true; if (waiting) { waiting = false; start() } }
  setTimeout(() => { if (waiting) { waiting = false; start() } }, 12000)
  window.addEventListener('sky:reveal', onReveal)
  const draw = (sec: number) => {
    if (revealWanted && revealAt < 0 && ready) revealAt = performance.now()
    const reveal = devReveal >= 0 ? devReveal : reduce ? 1 : revealAt < 0 ? 0 : Math.min(1, (performance.now() - revealAt) / 4200)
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
    gl.uniform1f(uTexAsp, texAspect)
    gl.uniform1f(uExt, BLEED / (1 + BLEED))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  if (import.meta.env.DEV) (window as any).__sky = { draw, pinReveal: (v: number) => { devReveal = v; draw(clock()) } }   // dev only: inspect any instant

  const ro = new ResizeObserver(resize); ro.observe(host); resize()
  document.fonts?.ready.then(() => { layout(); if (ready) draw(clock()) })

  const frame = (now: number) => {
    raf = 0
    if (!visible || document.hidden || waiting) { running = false; return }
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
