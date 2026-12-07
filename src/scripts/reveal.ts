/**
 * reveal.ts: a picture laid in by brush, stroke by stroke, the way the hero's painting is.
 * A wave of strokes crosses the picture (up from the figure's foot, or corner to corner across a plate). Each stroke is a crisp, tapered dash that
 * is dragged on along its own length, first as ultramarine light-and-dark (the hero's ground), then in the picture's colour, then the detail arrives
 * out of focus and settles. Between strokes the picture fills in behind the wave until it is exact. No clouds, no props.
 * Two uses: a rectangular plate (cover-fit) and a cut-out figure (framed close, his lower body fading smoothly to the page).
 * One transparent WebGL2 plane; `progress` 0..1 is driven by the page (a scrubbed ScrollTrigger). It draws only when something changed.
 */
const VERT = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uSub;
uniform vec2 uRes; uniform float uP, uSeed, uDpr, uAng, uW;
uniform vec4 uRect;     // the picture's rect in canvas uv: x0, y0, w, h (y up)
uniform vec4 uFit;      // texture uv = su * fit.xy + fit.zw
uniform vec2 uOrg;      // where the wave starts (uv) ...
uniform vec2 uFdir;     // ... which way it travels (canvas-aspect space) ...
uniform float uReach;   // ... and how far it must go along that way
uniform float uCut;     // 1: a cut-out figure
const vec3 LUMA = vec3(0.299, 0.587, 0.114);
const vec3 INK = vec3(0.26, 0.38, 0.80);                              // the hero's ultramarine

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }

vec2 tex(vec2 puv) { vec2 su = (puv - uRect.xy) / uRect.zw; return clamp(su * uFit.xy + uFit.zw, 0.001, 0.999); }

// the wave: how far the front has travelled to a point (0 at its start, 1 at its far end)
float front(vec2 puv, float asp) {
  vec2 v = vec2(puv.x * asp, puv.y) - vec2(uOrg.x * asp, uOrg.y), pf = vec2(-uFdir.y, uFdir.x);
  return uCut > 0.5 ? length(vec2(dot(v, pf) * 0.55, dot(v, uFdir))) / uReach : max(-0.2, dot(v, uFdir) / uReach);   // a figure: opens from its chest; a plate: crosses
}

// One layer of brushwork: rows of leaf-shaped strokes (loaded at the head, tapering to a point, each a little arched, dry-brush at the edge).
// cover: the stroke's own shape; rv: this stroke's clock (the wave plus its own delay); uvc: its centre.
void layer(vec2 P, float W, float ang, float seed, float delay, float ep, float asp, out float cover, out float rv, out vec2 uvc, out float bs) {
  vec2 dir = vec2(cos(ang), sin(ang)), nrm = vec2(-dir.y, dir.x);
  float L = W * 4.6;
  float sx = dot(P, dir), sy = dot(P, nrm);
  sy += (6.0 * sin(sx / 110.0 + seed * 3.0) + 3.0 * sin(sx / 47.0 + seed)) * (W / 14.0);        // a hand, not a ruler
  float rowf = sy / W, r = floor(rowf), fy = fract(rowf);
  float u = sx / L + h21(vec2(r * 1.7, 3.7 + seed)) * 9.0, c = floor(u), fx = fract(u);
  float hs = h21(vec2(r * 1.37 + seed, c * 0.91 + 2.0));
  vec2 Pc = P + dir * ((0.5 - fx) * L) + nrm * ((0.5 - fy) * W);
  uvc = Pc * uDpr / uRes;
  float nC = vn(vec2(uvc.x * asp, uvc.y) * 2.2 + seed);
  rv = ep * 3.6 - front(uvc, asp) * 1.6 - nC * 0.25 - hs * 0.9 - delay;
  float lay = smoothstep(0.0, 0.60, rv);
  float draw = 1.0 - (1.0 - lay) * (1.0 - lay);                          // drawn fast, then it eases to rest
  // the leaf: wide where the brush was loaded, a point where it lifts
  float s = pow(fx, 0.7 + 0.5 * hs);
  float hw = 0.52 * pow(max(sin(3.14159 * s), 0.0), 0.42);
  float cy = (fy - 0.5) + 0.20 * (hs - 0.5) * sin(3.14159 * fx);          // a slight arch
  bs = vn(vec2(sx / 30.0, sy / 1.5) + hs * 7.0 + seed);                   // bristles: long along the stroke, fine across it
  float dn = abs(cy) / max(hw, 0.02) + (bs - 0.5) * 0.34;
  float aa = min(0.3, fwidth(abs(cy) / max(hw, 0.02)) * 1.1 + 0.03);
  float across = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, dn);
  float head = draw * 1.05;
  float along = (1.0 - smoothstep(head - 0.10, head, fx)) * smoothstep(0.0, 0.03, fx);
  cover = across * along * smoothstep(0.0, 0.22, rv);
}

void main() {
  float asp = uRes.x / uRes.y;
  vec2 P = gl_FragCoord.xy / uDpr;                                       // css pixels, y up
  float ep = mix(uP, uP * uP * (3.0 - 2.0 * uP), 0.4);
  // two layers, as a painter works: broad strokes block the picture in, then smaller ones refine it
  float cv1, rv1, bs1, cv2, rv2, bs2; vec2 c1, c2;
  layer(P, uW * 1.3, uAng, uSeed, 0.0, ep, asp, cv1, rv1, c1, bs1);
  layer(P, uW * 0.62, uAng - 0.24, uSeed + 5.0, 0.22, ep, asp, cv2, rv2, c2, bs2);
  float rvP = ep * 3.6 - front(uv, asp) * 1.6 - vn(vec2(uv.x * asp, uv.y) * 2.2 + uSeed) * 0.25;   // smooth, for what fills in between
  float fin = smoothstep(0.20, 1.10, rvP) * smoothstep(0.0, 0.04, uP);   // between the strokes, the picture fills in behind the wave
  fin = max(fin, smoothstep(0.92, 1.0, uP));
  float cover = max(cv1, cv2);
  float a = max(cover, fin);

  // ---- the paint ----
  vec2 su = (uv - uRect.xy) / uRect.zw;
  float pin = step(0.0, su.x) * step(su.x, 1.0) * step(0.0, su.y) * step(su.y, 1.0);
  float w2 = cv2 / (cv1 + cv2 + 1e-3);                                   // the fine strokes lie over the broad ones
  float rvS = mix(rv1, rv2, w2);
  float rvM = mix(rvP - 0.05, rvS, cover);
  float settle = max(smoothstep(0.05, 0.75, rvM), smoothstep(0.88, 1.0, uP));   // and exact at the end
  float lod0 = max(0.0, log2(float(textureSize(uSub, 0).x) * uFit.x / (uRes.x * uRect.z)));
  vec2 dir = vec2(cos(uAng), sin(uAng));
  vec2 sm = dir * (1.0 - settle) * 7.0 * uDpr / uRes;                    // the colour is dragged along the stroke while it lands
  float focus = (1.0 - settle) * 3.0;
  vec4 d = (textureLod(uSub, tex(uv - sm), lod0 + focus) + textureLod(uSub, tex(uv), lod0 + focus) + textureLod(uSub, tex(uv + sm), lod0 + focus)) / 3.0;
  vec4 f1 = textureLod(uSub, tex(uv), max(3.0, lod0)), f2 = textureLod(uSub, tex(uv), max(1.5, lod0));
  vec3 dc = d.rgb / max(d.a, 1e-3), k1 = f1.rgb / max(f1.a, 1e-3), k2 = f2.rgb / max(f2.a, 1e-3);
  vec3 base1 = mix(INK * (0.30 + dot(k1, LUMA) * 1.9), k1, smoothstep(0.02, 0.55, rv1)) * (0.86 + 0.28 * bs1);   // ultramarine light and dark, then colour, streaked by the bristles
  vec3 base2 = mix(INK * (0.30 + dot(k2, LUMA) * 1.9), k2, smoothstep(0.0, 0.45, rv2)) * (0.90 + 0.20 * bs2);
  vec3 base = mix(base1, base2, w2);
  vec3 col = mix(base, dc, settle);
  a *= mix(mix(f1.a, f2.a, w2), d.a, settle) * pin;
  if (uCut > 0.5) a *= smoothstep(0.0, 0.34, uv.y);                      // the figure ends smoothly in the page, not at an edge
  vec3 cc = col * a;
  cc += (h21(gl_FragCoord.xy) - 0.5) / 220.0 * a;                        // dither: dark gradients never band
  o = vec4(cc, a);
}`


export type Reveal = { progress: (v: number) => void; ready: Promise<boolean>; destroy: () => void }
type Opts = { cutout?: boolean; pos?: [number, number]; seed?: number; settled?: boolean; stroke?: number }

/** Returns null when WebGL2 is unavailable (the plain picture stays). `settled`: one still, finished frame. */
export function createReveal(canvas: HTMLCanvasElement, subjectUrl: string, opts: Opts = {}): Reveal | null {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: true })
  if (!gl) return null
  const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || 'shader'); return o }
  let prog: WebGLProgram
  try { prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog) } catch { return null }
  gl.useProgram(prog)
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const U = (n: string) => gl.getUniformLocation(prog, n)
  gl.uniform1i(U('uSub'), 0); gl.uniform1f(U('uSeed'), opts.seed ?? 0)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)

  const cutout = !!opts.cutout
  let tex: WebGLTexture | null = null, size: [number, number] = [1, 1]
  let locked = false, shown = opts.settled ? 1 : 0, want = opts.settled ? 1 : 0, last = performance.now(), dirty = true, alive = true, loaded = false, visible = true
  const ready = (async () => {
    const bmp = await createImageBitmap(await (await fetch(subjectUrl)).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' })
    size = [bmp.width, bmp.height]
    tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp); gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    bmp.close?.(); loaded = true; dirty = true; return true
  })().catch(() => false)

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.max(2, Math.round(canvas.clientWidth * dpr)), h = Math.max(2, Math.round(canvas.clientHeight * dpr))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); dirty = true }
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize()
  const io = new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; if (visible) dirty = true }, { rootMargin: '10% 0px' }); io.observe(canvas)

  const draw = () => {
    const cw = canvas.width, ch = canvas.height, asp = cw / ch
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex)
    // a cut-out figure is framed close (eyes a little above the middle); a plate is cover-fitted to the canvas
    let rect: number[], fit: number[], org: number[]
    if (cutout) {
      const CX = 0.5, EY = 0.74, SW = 0.94, hs = SW * 1.5 * asp, top = EY + 0.23 * hs
      rect = [CX - SW / 2, top - hs, SW, hs]; fit = [1, 1, 0, 0]; org = [0.5, 0.56]
    } else {
      const [iw, ih] = size, ia = iw / ih, ca = asp, p = opts.pos ?? [0.5, 0.5]
      rect = [0, 0, 1, 1]; fit = ia > ca ? [ca / ia, 1, (1 - ca / ia) * p[0], 0] : [1, ia / ca, 0, (1 - ia / ca) * (1 - p[1])]; org = [0.04, 0.05]
    }
    const fd = cutout ? [0, 1] : [0.88, 0.48], on = [org[0] * asp, org[1]]
    const ext = Math.max(...[[0, 0], [asp, 0], [0, 1], [asp, 1]].map(c => { const dx = c[0] - on[0], dy = c[1] - on[1], al = dx * fd[0] + dy * fd[1], pe = -dx * fd[1] + dy * fd[0]; return cutout ? Math.hypot(pe * 0.55, al) : al }))
    gl.uniform4fv(U('uRect'), rect); gl.uniform4fv(U('uFit'), fit); gl.uniform2fv(U('uOrg'), org); gl.uniform2fv(U('uFdir'), fd)
    gl.uniform1f(U('uReach'), ext); gl.uniform1f(U('uCut'), cutout ? 1 : 0)
    gl.uniform1f(U('uDpr'), cw / Math.max(1, canvas.clientWidth)); gl.uniform1f(U('uAng'), 0.42); gl.uniform1f(U('uW'), opts.stroke ?? (cutout ? 17 : 14))
    gl.uniform2f(U('uRes'), cw, ch); gl.uniform1f(U('uP'), shown)
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const raf = (() => {
    let id = 0
    const loop = (now: number) => {
      id = requestAnimationFrame(loop)
      const dt = Math.min(0.1, (now - last) / 1000); last = now
      if (Math.abs(want - shown) > 0.0004) { shown += (want - shown) * (1 - Math.exp(-dt * 7)); dirty = true } else if (shown !== want) { shown = want; dirty = true }   // the page's scroll is steppy; the paint eases toward it
      if (!alive || !loaded || !visible || !dirty) return
      dirty = false; draw()
    }
    id = requestAnimationFrame(loop); return () => cancelAnimationFrame(id)
  })()

  if (import.meta.env.DEV) ((window as any).__rv ||= []).push({ canvas, set: (v: number) => { locked = true; want = v; shown = v; dirty = true } })   // dev only: inspect any instant
  return {
    progress: (v) => { if (opts.settled || locked) return; if (v !== want) { want = v; dirty = true } },
    ready,
    destroy: () => { alive = false; raf(); ro.disconnect(); io.disconnect(); if (tex) gl.deleteTexture(tex); gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
