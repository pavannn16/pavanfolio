/**
 * Intro artwork: Adam (bottom-left), God (top-right) and the sun (centre), painted in the way the hero is painted.
 * Each figure emerges from a drifting cloud of mist travelling outward from its own origin (a corner, or the middle): first a pale
 * shape in the fog, then a soft block-in, then the detail arriving out of focus and settling. On the way out each figure is withdrawn
 * toward its origin the same way. One draw call; transparent canvas over the page's black gradient.
 */
import art from '../data/intro-art.json'
const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uAdam, uGod, uSun, uStroke, uCL, uCR, uNoise;
uniform vec2  uRes;
uniform float uTime;
uniform vec4  uRA, uRG, uRS, uRL, uRR;      // rect in px (y down): x, y, w, h
uniform vec3  uOA, uOG, uOS, uOL, uOR;      // origin px (xy), distance scale (z)
uniform vec3  uPA, uPG, uPS, uPL, uPR;      // x: build-up 0..1, y: withdrawal 0..1, z: strength of this element
out vec4 o;
const vec3 LUMA = vec3(0.299, 0.587, 0.114);
const vec3 MIST = vec3(0.60, 0.68, 0.86);

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
// the cloud field comes from a noise picture baked once (a 4-octave value-noise fbm that tiles every 4 units): a lookup instead of a dozen hashed lattices per pixel
float nz(vec2 p) { return texture(uNoise, p * 0.25).r; }
// drifting cloud: domain-warped, 0..1, slowly carried across the screen
float cloud(vec2 px) {
  vec2 p = px / uRes.y * 2.1 + vec2(uTime * 0.035, -uTime * 0.02);
  vec2 q = vec2(nz(p), nz(p + vec2(5.2, 1.3) - uTime * 0.03));
  return clamp((nz(p + 2.2 * q) - 0.22) * 1.6, 0.0, 1.0);
}

// a figure: front = the haze travelling ahead of it
vec4 layer(sampler2D t, vec4 R, vec3 O, vec3 P, vec2 px, float n, float nc, out float front, vec3 fogc) {
  front = 0.0;
  float q = length(px - O.xy) / O.z;
  float ep = P.x * P.x * (3.0 - 2.0 * P.x);
  float rv = ep * 2.5 - q * 1.5 - n * 0.55;                         // the edge: billowy like a cloud, broken up along the brushwork
  float ep2 = P.y * P.y * (3.0 - 2.0 * P.y);
  float keep = smoothstep(0.0, 0.40, (1.0 - ep2) * 2.0 - q * 0.9 - n * 0.45);
  float rvm = ep * 2.5 - q * 1.5 - nc * 0.75;                      // the haze follows the cloud only, so it stays smooth
  front = smoothstep(-0.55, 0.0, rvm) * (1.0 - smoothstep(0.05, 0.85, rvm)) * keep * P.z * smoothstep(0.0, 0.05, P.x) * (1.0 - smoothstep(0.78, 1.0, P.x));
  vec2 uv = (px - R.xy) / R.zw;
  float rMist   = smoothstep(-0.10, 0.28, rv) * smoothstep(0.0, 0.04, P.x);
  if (rMist <= 0.0 || P.z < 0.001 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);      // nothing here yet (or outside the picture): no texture reads at all
  float rBlock  = smoothstep(0.02, 0.40, rv);
  float rColour = smoothstep(0.12, 0.62, rv);
  float focus   = (1.0 - smoothstep(0.0, 0.8, rv)) * 3.2;
  vec2 cu = clamp(uv, 0.0, 1.0);
  float lod0 = max(0.0, log2(float(textureSize(t, 0).x) / R.z));
  vec4 d = textureLod(t, cu, lod0 + focus);
  vec4 b = rColour < 1.0 ? textureLod(t, cu, max(2.6, lod0)) : d;
  vec4 g = rBlock < 1.0 ? textureLod(t, cu, max(3.8, lod0)) : b;
  vec3 dc = d.rgb / max(d.a, 1e-3), bc = b.rgb / max(b.a, 1e-3), gc = g.rgb / max(g.a, 1e-3);
  vec3 fog = (vec3(dot(gc, LUMA)) * 0.7 + 0.18) * fogc;               // the figure as a pale shape in the cloud
  vec3 col = mix(fog, mix(vec3(dot(bc, LUMA)), bc, 0.7), rBlock);
  col = mix(col, dc, rColour);
  float a = mix(g.a, b.a, rBlock);
  a = mix(a, d.a, rColour) * rMist;
  a *= keep * P.z;
  return vec4(col * a, a);
}

// the sun is painted in like everything else: from its centre outward in strokes (ground, block-in, detail out of focus then settling),
// then it brightens and its glow swells. The painted horizon is broken along the brushwork.
vec4 sunLayer(vec4 R, vec3 O, vec3 P, vec2 px, float ns, float cl) {
  float fr;
  vec4 c = layer(uSun, R, O, P, px, ns, cl, fr, vec3(0.78, 0.52, 0.16));
  float p = P.x;
  float bright = mix(0.55, 1.0, smoothstep(0.30, 0.95, p));
  float glow = smoothstep(0.35, 1.0, p);
  // the painted sun dissolves smoothly at its own edge (alpha); the light it gives off is one soft, even bloom of the same gold, with no
  // spokes and no border, brightening as the sun rises
  vec2 gc = vec2(R.x + R.z * 0.5, R.y + R.w * 0.5);
  vec2 dv = (px - gc) / (R.z * 0.5);
  float d = length(dv);
  float out_ = 1.0 - P.y * P.y * (3.0 - 2.0 * P.y);
  float lit = glow * out_ * P.z;
  // painted light, not a CG blur: a gold that cools through amber toward the hero's ultramarine as it travels out, broken up a little by the
  // stroke noise so the halo has the grain of the brushwork; much milder than before
  float near = exp(-d * d * 0.9) * 0.46, mid = exp(-d * d * 0.30) * 0.19, far = exp(-d * d * 0.09) * 0.10;
  float grain = 0.78 + 0.44 * ns;
  vec3 gold = vec3(0.98, 0.78, 0.32), amber = vec3(0.86, 0.50, 0.20), dusk = vec3(0.30, 0.38, 0.72);
  vec3 halo = (gold * near + amber * mid + dusk * far) * grain;
  c.rgb *= bright * (1.0 + 0.30 * glow);
  c.rgb += halo * lit * 0.62 * (1.0 - 0.6 * c.a);
  c.a = clamp(c.a + (near + mid + far) * lit * 0.08 * (1.0 - c.a), 0.0, 1.0);          // almost pure light, so the fingers and clouds still show through it
  // a soft dark scrim under the name, drawn here (not in the page) so it has no box and no edge: a wide gaussian, darkest at the middle
  vec2 nv = (px - gc) / vec2(R.z * 0.46, R.z * 0.15);
  float scrim = exp(-dot(nv, nv) * 1.25) * smoothstep(0.30, 0.75, p) * out_ * P.z * 0.42;
  c.rgb *= 1.0 - scrim;
  return c;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 sk = texture(uStroke, px / uRes.y * vec2(1.0 / 1.7767, 1.0)).rg;
  float cl = cloud(px);
  float n = 0.5 * cl + 0.5 * (0.65 * sk.r + 0.35 * sk.g);
  float fa, fg, fl, fr;
  // the two corner clouds (Van Gogh-style cloud banks) come first, in from the screen corners; the figures stand in them; the sun is on top
  vec4 c = layer(uCL, uRL, uOL, uPL, px, n, cl, fl, MIST);
  vec4 cr = layer(uCR, uRR, uOR, uPR, px, n, cl, fr, MIST);  c = cr + c * (1.0 - cr.a);
  vec4 a = layer(uAdam, uRA, uOA, uPA, px, n, cl, fa, MIST);  c = a + c * (1.0 - a.a);
  vec4 g = layer(uGod, uRG, uOG, uPG, px, n, cl, fg, MIST);  c = g + c * (1.0 - g.a);
  vec4 sn = sunLayer(uRS, uOS, uPS, px, 0.2 * cl + 0.8 * (0.65 * sk.r + 0.35 * sk.g), cl);   // the sun is always the top layer
  c = sn + c * (1.0 - sn.a);
  // a thin haze that travels ahead of each figure and is gone once it has resolved
  float mist = clamp(max(max(fa, fg), max(fl, fr) * 0.8) * (0.25 + 0.75 * cl) * 0.22, 0.0, 0.3);
  vec4 m = vec4(MIST * mist, mist);
  c = c + m * (1.0 - c.a);
  o = c;
}`

// timeline, ms from play()
export const T = { cl: [0, 3000], cr: [250, 3000], adam: [450, 2900], god: [750, 2900], sun: [1000, 2300], name: 3000, hand: 5000, out: 1800 }

type Fig = { img: HTMLImageElement; tip: [number, number]; w: number; hr: number; k: number }

export function mountIntroArt(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' })
  if (!gl) return null
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s }
  const prog = gl.createProgram()!
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return null }
  gl.useProgram(prog)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const U = (n: string) => gl.getUniformLocation(prog, n)

  const figs: Record<string, Fig> = {
    adam: { img: new Image(), tip: art.adam_c.tip as [number, number], w: 46, hr: art.adam_c.hr, k: art.adam_c.k },
    cl: { img: new Image(), tip: [0, 0], w: 0, hr: 0.5625, k: 1 },
    cr: { img: new Image(), tip: [0, 0], w: 0, hr: 0.5625, k: 1 },
    god: { img: new Image(), tip: art.god_c.tip as [number, number], w: 56, hr: art.god_c.hr, k: art.god_c.k },
    sun: { img: new Image(), tip: [0.5, 0.5], w: 29, hr: 1, k: 1 },
  }
  const files: Record<string, string> = { adam: '/art/intro/adam.webp', god: '/art/intro/god.webp', cl: '/art/intro/cloud_bl.webp', cr: '/art/intro/cloud_tr.webp', sun: '/art/intro/sun.webp', stroke: '/art/starry-strokes.png' }
  const units: Record<string, number> = { adam: 0, god: 1, sun: 2, stroke: 3, cl: 4, cr: 5 }
  // baked cloud noise (unit 6): 256 px, tiles every 4 units; octave o has 4*2^o lattice cells
  {
    const N = 256, data = new Uint8Array(N * N), L = [4, 8, 16, 32], lat = L.map((c, o) => Float32Array.from({ length: c * c }, () => Math.random()))
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = 0, amp = 0.5
      for (let o = 0; o < 4; o++) {
        const c = L[o], fx = (x / N) * c, fy = (y / N) * c, ix = Math.floor(fx), iy = Math.floor(fy)
        let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty)
        const a = lat[o][(iy % c) * c + (ix % c)], b = lat[o][(iy % c) * c + ((ix + 1) % c)], d = lat[o][(((iy + 1) % c)) * c + (ix % c)], e = lat[o][((iy + 1) % c) * c + ((ix + 1) % c)]
        v += amp * (a + (b - a) * tx + (d - a) * ty + (a - b - d + e) * tx * ty); amp *= 0.5
      }
      data[y * N + x] = Math.min(255, Math.round(v * 255))
    }
    gl.activeTexture(gl.TEXTURE0 + 6); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, N, N, 0, gl.RED, gl.UNSIGNED_BYTE, data); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
    gl.uniform1i(U('uNoise'), 6)
  }
  const tex = (unit: number, img: HTMLImageElement, premul: boolean) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    const w = premul ? gl.CLAMP_TO_EDGE : gl.MIRRORED_REPEAT
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w)
  }
  const sImg = new Image()
  const ready = Promise.all([...Object.keys(figs).map(k => { const im = figs[k].img; im.decoding = 'async'; im.src = files[k]; return im.decode() }),
    (sImg.src = files.stroke, sImg.decode())]).then(() => {
    for (const k of Object.keys(figs)) { tex(units[k], figs[k].img, true); figs[k].hr = figs[k].img.naturalHeight / figs[k].img.naturalWidth }
    tex(3, sImg, false)
    gl.uniform1i(U('uStroke'), 3); gl.uniform1i(U('uAdam'), 0); gl.uniform1i(U('uGod'), 1); gl.uniform1i(U('uSun'), 2); gl.uniform1i(U('uCL'), 4); gl.uniform1i(U('uCR'), 5)
    return true
  })

  // layout: figures sit relative to the middle of the screen, so the name stays between the two fingertips
  let W = 1, H = 1, budget = 1.5e6
  const layout = () => {
    const dpr = Math.min(devicePixelRatio || 1, 1.5)
    const vw = innerWidth, vh = innerHeight
    const k = Math.min(1, Math.sqrt(budget / (vw * vh * dpr * dpr)))
    W = Math.max(2, Math.round(vw * dpr * k)); H = Math.max(2, Math.round(vh * dpr * k))
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
    gl.viewport(0, 0, W, H)
    const cx = W / 2, cy = H / 2, diag = Math.hypot(W, H)
    // Two compositions, both drawn for their own shape and both proportional to the window: a tall one (phones: the figures sit toward the top-right and
    // bottom-left corners, tips at 26% and 74% of the height, sized by the width) and a wide one (16:9). Every window gets a blend of the two in pixel space,
    // weighted by its aspect ratio, so nothing jumps between sizes and any window in between (tablets, near-square panes, half-screen browsers) stays balanced.
    const compose = (portrait: boolean) => {
      const u = (portrait ? Math.min(vw, 0.58 * vh) / 30 : Math.min(vw / 100, vh / 53)) * dpr * k
      const oy = 0.26 * H / u
      const spec = portrait
        ? { adam: { w: 21, o: [3.4, oy] }, god: { w: 30, o: [-4.2, -oy - 3] }, sun: { w: 22, o: [0, 0] } }
        : { adam: { w: 46, o: [-14.5, 9.5] }, god: { w: 62, o: [11.5, -12.5] }, sun: { w: 34, o: [0, 0] } }
      const rect = (f: Fig, s: { w: number; o: number[] }) => {
        const w = s.w * f.k * u, h = w * f.hr
        return [cx + s.o[0] * u - f.tip[0] * w, cy + s.o[1] * u - f.tip[1] * h, w, h]
      }
      const cw = portrait ? W * 1.3 : 82 * u            // corner clouds: a 16:9 picture each, in its own corner
      return { a: rect(figs.adam, spec.adam), g: rect(figs.god, spec.god), s: rect(figs.sun, spec.sun), cw }
    }
    const t = Math.min(1, Math.max(0, (vw / vh - 0.8) / (1.5 - 0.8))), s = t * t * (3 - 2 * t)      // 0: the tall composition, 1: the wide one
    const P = compose(true), Wd = compose(false)
    const mix = (p: number[], w: number[]) => p.map((v, i) => v + (w[i] - v) * s)
    const ra = mix(P.a, Wd.a), rg = mix(P.g, Wd.g), rs = mix(P.s, Wd.s)
    const cw = P.cw + (Wd.cw - P.cw) * s, ch = cw * 9 / 16
    gl.uniform4f(U('uRL'), 0, H - ch, cw, ch); gl.uniform4f(U('uRR'), W - cw, 0, cw, ch)
    gl.uniform3f(U('uOL'), 0, H, Math.hypot(cw, ch) * 0.55); gl.uniform3f(U('uOR'), W, 0, Math.hypot(cw, ch) * 0.55)
    gl.uniform2f(U('uRes'), W, H)
    gl.uniform4f(U('uRA'), ra[0], ra[1], ra[2], ra[3]); gl.uniform4f(U('uRG'), rg[0], rg[1], rg[2], rg[3]); gl.uniform4f(U('uRS'), rs[0], rs[1], rs[2], rs[3])
    gl.uniform3f(U('uOA'), 0, H, diag * 0.62); gl.uniform3f(U('uOG'), W, 0, diag * 0.62); gl.uniform3f(U('uOS'), cx, cy, rs[2] * 0.5)
  }

  let t0 = -1, dissolveAt = -1, pinned: [number, number] | null = null, raf = 0, stopped = false
  const prog01 = (t: number, [s, d]: number[]) => Math.min(1, Math.max(0, (t - s) / d))
  const draw = () => {
    const now = performance.now()
    const t = pinned ? pinned[0] : t0 < 0 ? -1 : now - t0
    const od = pinned ? pinned[1] : dissolveAt < 0 ? 0 : Math.min(1, (now - dissolveAt) / T.out)
    const on = t >= 0 ? 1 : 0
    gl.uniform1f(U('uTime'), (pinned ? t : now) / 1000)
    gl.uniform3f(U('uPL'), prog01(t, T.cl), od, on); gl.uniform3f(U('uPR'), prog01(t, T.cr), od, on)
    gl.uniform3f(U('uPA'), prog01(t, T.adam), od, on)
    gl.uniform3f(U('uPG'), prog01(t, T.god), od, on)
    gl.uniform3f(U('uPS'), prog01(t, T.sun), od, on)
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return od
  }
  // adaptive quality: if frames run long, the pixel budget shrinks a little (the art is soft, so the loss is invisible)
  let lastF = 0, slow = 0
  const loop = () => { raf = 0; if (stopped) return; const od = draw(); const now = performance.now(); if (lastF && t0 >= 0) { if (now - lastF > 24) { if (++slow > 20 && budget > 6e5) { budget *= 0.8; slow = 0; layout() } } else slow = Math.max(0, slow - 1) } lastF = now; if (od < 1 || dissolveAt < 0) raf = requestAnimationFrame(loop) }
  const start = () => { if (!raf && !stopped) raf = requestAnimationFrame(loop) }
  addEventListener('resize', () => { layout(); if (pinned || t0 >= 0) draw() })

  return {
    ready: ready.then(() => { layout(); return true }),
    play() { t0 = performance.now(); start() },
    dissolve() { dissolveAt = performance.now(); start() },
    pin(t: number, out = 0) { pinned = [t, out]; draw() },
    destroy() { stopped = true; cancelAnimationFrame(raf); gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
