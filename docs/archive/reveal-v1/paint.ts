/**
 * paint.ts: pictures that are painted in, then simply are.
 *
 * One small WebGL2 plane per picture group. `progress` runs from 0 to n-1 across a list of images; between two neighbours the next picture is laid over the last by a brush front:
 * strokes follow a flowing field, the front drags the colour along each stroke (a few taps along the stroke direction) and carries a thin wet highlight. Where the paint has settled the
 * pixels are the picture's own, untouched, so figures stay exact. The pointer leaves a small swirl in the paint that settles back.
 * Driven by whatever sets `progress` (a scrubbed ScrollTrigger); renders only when something changed.
 */
const VERT = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uA, uB;
uniform vec4 uFitA, uFitB;           // texUV = uv * fit.xy + fit.zw
uniform float uT, uAsp, uPS;         // transition 0..1, canvas aspect, pointer strength
uniform vec2 uPtr, uRes;
uniform float uSeed;

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }

vec4 tap(sampler2D t, vec4 fit, vec2 q, float lod) { return textureLod(t, clamp(q * fit.xy + fit.zw, 0.001, 0.999), max(0.0, log2(float(textureSize(t, 0).x) * fit.x / uRes.x)) + lod); }   // lod: the detail arrives out of focus on the front and settles behind it

void main() {
  vec2 q = vec2(uv.x * uAsp, uv.y);                                   // square-ish space so strokes are not stretched
  // the direction of the brush: a slow flowing field (strokes curve like the sky's)
  float ang = (fbm(q * 0.7 + uSeed) - 0.5) * 1.1 + 0.45;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 nrm = vec2(-dir.y, dir.x);
  // stroke texture: long along the brush, thin across it
  float sx = dot(q, dir), sy = dot(q, nrm);
  float st = vn(vec2(sx * 2.2, sy * 26.0) + uSeed) * 0.62 + vn(vec2(sx * 5.0, sy * 60.0) + uSeed * 2.0) * 0.38;
  // the front sweeps from the lower left to the upper right
  float sweep = (uv.x * 0.62 + (1.0 - uv.y) * 0.38);
  float w = 0.10;
  float x = uT * (1.0 + 2.0 * w + 0.46) - w - 0.23 - sweep + (st - 0.5) * 0.46;
  float m = smoothstep(-w, w, x);                                   // 0 = old picture, 1 = new
  float front = m * (1.0 - m) * 4.0;                                // 1 on the front, 0 where settled
  // the pointer: a small swirl in the paint
  vec2 d = uv - uPtr; d.x *= uAsp; float fall = exp(-dot(d, d) * 22.0) * uPS;
  vec2 sw = vec2(-d.y, d.x) * fall * 0.55;
  sw.x /= uAsp;
  // drag the colour along the stroke on the front: a few taps along the brush direction
  vec2 drag = dir * front * 0.026; drag.x /= uAsp;
  vec4 a = vec4(0), b = vec4(0);
  for (int i = 0; i < 5; i++) {
    float k = float(i) / 4.0 - 0.5;
    vec2 qq = uv + sw + drag * k * 2.0;
    a += tap(uA, uFitA, qq, front * 3.2); b += tap(uB, uFitB, qq, front * 3.2);
  }
  a /= 5.0; b /= 5.0;
  vec4 c = mix(a, b, m);
  // the loader's mist: on the front the picture is a pale shape in the fog, then it takes its colour
  float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  float fogm = front * front * (0.45 + 0.55 * vn(vec2(sx * 3.0, sy * 38.0) + 3.7));
  c.rgb = mix(c.rgb, (vec3(lum) * 0.7 + 0.18 * c.a) * vec3(0.60, 0.68, 0.86), fogm * 0.32);
  o = c;
}`

type Fit = [number, number, number, number]
const cover = (iw: number, ih: number, cw: number, ch: number, px: number, py: number): Fit => {
  const ia = iw / ih, ca = cw / ch
  if (ia > ca) { const s = ca / ia; return [s, 1, (1 - s) * px, 0] }
  const s = ia / ca; return [1, s, 0, (1 - s) * (1 - py)]                   // py: 0 = top, as in CSS object-position
}

export type Paint = { progress: (v: number) => void; point: (u: number, v: number) => void; leave: () => void; ready: Promise<boolean>; destroy: () => void }

/** urls: the pictures in order. pos: CSS-style object-position per picture, as fractions [x, y]. Returns null when WebGL2 is unavailable. */
export function createPaint(canvas: HTMLCanvasElement, urls: string[], pos: [number, number][] = [], opts: { seed?: number; transparentFirst?: boolean } = {}): Paint | null {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: true })
  if (!gl) return null
  const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || 'shader'); return o }
  let prog: WebGLProgram
  try { prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog) } catch { return null }
  gl.useProgram(prog)
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const U = (n: string) => gl.getUniformLocation(prog, n)
  gl.uniform1i(U('uA'), 0); gl.uniform1i(U('uB'), 1); gl.uniform1f(U('uSeed'), opts.seed ?? 3.0)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)

  const tex: WebGLTexture[] = [], size: [number, number][] = []
  let want = 0, ptr: [number, number] = [0.5, 0.5], ps = 0, psTarget = 0, dirty = true, alive = true, loaded = false
  const mk = (img: ImageBitmap | null) => {
    const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t)
    if (img) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D) }
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, img ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  const ready = Promise.all(urls.map(async (u, i) => {
    if (i === 0 && opts.transparentFirst) { tex[0] = mk(null); size[0] = [1, 1]; return }
    const bmp = await createImageBitmap(await (await fetch(u)).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' })
    tex[i] = mk(bmp); size[i] = [bmp.width, bmp.height]; bmp.close?.()
  })).then(() => { loaded = true; dirty = true; return true }).catch(() => false)

  const fit = (i: number): Fit => { const [iw, ih] = size[i] ?? [1, 1], p = pos[i] ?? [0.5, 0.5]; return cover(iw, ih, canvas.width, canvas.height, p[0], p[1]) }
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.max(2, Math.round(canvas.clientWidth * dpr)), h = Math.max(2, Math.round(canvas.clientHeight * dpr))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); dirty = true }
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize()

  const draw = () => {
    if (!loaded) return
    const n = tex.length, v = Math.max(0, Math.min(n - 1, want)), a = Math.min(n - 2 < 0 ? 0 : n - 2, Math.floor(v)), t = n === 1 ? 1 : v - a, b = Math.min(n - 1, a + 1)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[a]); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[b])
    gl.uniform4fv(U('uFitA'), fit(a)); gl.uniform4fv(U('uFitB'), fit(b))
    gl.uniform2f(U('uRes'), canvas.width, canvas.height); gl.uniform1f(U('uT'), t); gl.uniform1f(U('uAsp'), canvas.width / canvas.height); gl.uniform2f(U('uPtr'), ptr[0], ptr[1]); gl.uniform1f(U('uPS'), ps)
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const tick = () => {
    if (!alive) return
    ps += (psTarget - ps) * 0.12; if (Math.abs(psTarget - ps) < 0.002) ps = psTarget
    if (ps !== psTarget) dirty = true
    if (dirty) { dirty = false; draw() }
  }
  const raf = (() => { let id = 0; const loop = () => { tick(); id = requestAnimationFrame(loop) }; id = requestAnimationFrame(loop); return () => cancelAnimationFrame(id) })()

  return {
    progress: (v) => { if (v !== want) { want = v; dirty = true } },
    point: (u, v) => { ptr = [u, 1 - v]; psTarget = 1; dirty = true },
    leave: () => { psTarget = 0 },
    ready,
    destroy: () => { alive = false; raf(); ro.disconnect(); tex.forEach(t => gl.deleteTexture(t)); gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
