/**
 * Work: the hero's painting as a world, and a camera that flies between four of its bodies.
 * Scroll is the camera: it settles on a star, the project's figure appears in the star's halo (painted outward, its edge broken along the painter's strokes), and the
 * camera then swoops to the next body: it pulls back a little and the paint speeds along its own strokes, outward, so the move is carried by the brushwork.
 * The same maps as the hero (starry-flow.png: stroke directions oriented outward from each swirl; starry-strokes.png: stroke-aligned noise).
 */
const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex, uFlow, uStroke, uFA, uFB;
uniform vec2  uRes, uFocus, uFS, uFigAsp;       // canvas px; focus point in the painting (u, v up); where that point sits on screen (px, y up); figure aspects
uniform float uTime, uAsp, uZoom, uBoost, uGlaze, uShow;
uniform vec4  uLenA, uLenB;                      // star on screen (px, y up), lens radius (px), grow 0..1
out vec4 o;
const vec3 LUMA = vec3(0.299, 0.587, 0.114);
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

// the figure, as a band across the star: the picture's full width in the lens, its top and bottom dissolving into the painted sky
vec4 lens(sampler2D F, float fa, vec4 L, vec2 px, vec2 uv, vec3 sky, float n) {
  float R = L.z, g = L.w;
  if (g <= 0.001) return vec4(0.0);
  vec2 q = (px - L.xy) / R;                       // -1..1 across the lens
  float d = length(q);
  float rv = g * 1.55 - d * 1.25 - n * 0.22;      // painted outward from the star's centre, the edge broken along the strokes
  float m = smoothstep(0.0, 0.30, rv);
  vec2 fu = vec2(0.5 + q.x * 0.5 * 0.9, 0.5 + q.y * 0.5 * 0.9 * fa);
  float band = 1.0 - smoothstep(0.34, 0.5, abs(fu.y - 0.5));
  vec3 c = textureLod(F, clamp(fu, 0.0, 1.0), 0.0 + (1.0 - smoothstep(0.0, 0.5, rv)) * 1.6).rgb;
  c = mix(c, vec3(dot(c, LUMA)), 0.08) * 0.92;
  c = mix(c, sky, 0.10);                          // a little of the painting's own light over the picture
  float edge = 1.0 - smoothstep(0.78, 1.0, d);
  return vec4(c, m * band * edge);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 sp = (px - uFS) / (uRes.y * uZoom);        // painting-height units from the focus, y up
  vec2 uv = uFocus + vec2(sp.x / uAsp, sp.y);
  // the paint flows along its strokes, outward from each swirl; during a flight it speeds up
  vec2 f = texture(uFlow, uv).rg * 2.0 - 1.0;
  vec2 dir = vec2(f.x / uAsp, f.y) * (0.034 * (1.0 + uBoost));
  float cyc = uTime / 3.2 + 0.35 * (uv.x + uv.y);
  float p0 = fract(cyc), p1 = fract(cyc + 0.5), wB = 0.5 + 0.5 * cos(6.2832 * p0);
  vec2 uA = uv - dir * p0, uB = uv - dir * p1;
  float lodB = max(0.0, log2(941.0 / (uRes.y * uZoom))) - 0.12;   // the painting's texel size against the screen's: as sharp as the texture allows
  vec3 src = mix(textureLod(uTex, uA, lodB).rgb, textureLod(uTex, uB, lodB).rgb, wB);
  vec3 srcS = mix(textureLod(uTex, uA, lodB + 1.7).rgb, textureLod(uTex, uB, lodB + 1.7).rgb, wB);
  src = clamp(src + (src - srcS) * 0.22, 0.0, 1.0);
  vec2 sk = texture(uStroke, uv).rg;
  float n = 0.7 * sk.r + 0.3 * sk.g;
  // light: dimmer overall so the words read, brightest around the star the camera is on
  float dA = length(px - uLenA.xy) / max(uLenA.z, 1.0), dB = length(px - uLenB.xy) / max(uLenB.z, 1.0);
  float lit = max(exp(-dA * dA * 0.16) * smoothstep(0.0, 0.25, uLenA.w + 0.35), exp(-dB * dB * 0.16) * smoothstep(0.0, 0.25, uLenB.w));
  vec3 col = src * mix(0.55, 1.0, lit);
  // room for the words: the same ink-blue glaze as the hero, deep at the base and lifting toward the sky, across the right of the screen
  vec2 s = px / uRes;
  float gz = smoothstep(uGlaze - 0.16, uGlaze + 0.10, s.x);
  vec3 ink = vec3(0.008, 0.020, 0.075), teal = vec3(0.014, 0.095, 0.165);
  vec3 glaze = mix(ink, teal, smoothstep(0.0, 1.0, s.y)) + src * 0.10;
  col = mix(col, glaze, gz * 0.90);
  // the figures
  vec4 la = lens(uFA, uFigAsp.x, uLenA, px, uv, src, n);
  vec4 lb = lens(uFB, uFigAsp.y, uLenB, px, uv, src, n);
  col = mix(col, la.rgb, la.a); col = mix(col, lb.rgb, lb.a);
  // frame: soft vignette, and the stage comes up from the page
  float r = length((s - 0.5) * vec2(1.0, 1.15));
  col *= 1.0 - smoothstep(0.62, 1.15, r) * 0.55;
  col *= uShow;
  col += (h21(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
  o = vec4(col, 1.0);
}`

export type Stop = { u: number; v: number; z: number; R: number }
export type View = { focus: [number, number]; zoom: number; fs: [number, number]; boost: number; show: number; glaze: number; a: Stop | null; ga: number; b: Stop | null; gb: number; ia: number; ib: number }

export function mountSkyWork(canvas: HTMLCanvasElement, figs: string[]) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' })
  if (!gl) return null
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s }
  const prog = gl.createProgram()!
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return null }
  gl.useProgram(prog)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const U = (n: string) => gl.getUniformLocation(prog, n)

  const coarse = matchMedia('(pointer: coarse)').matches
  let maxPx = coarse ? 1.1e6 : 2.0e6, ready = false, W = 2, H = 2, asp = 1.7767
  const figTex: WebGLTexture[] = [], figAsp: number[] = []
  const up = (unit: number, img: HTMLImageElement, mirror: boolean) => {
    gl.activeTexture(gl.TEXTURE0 + unit); const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    const mip = unit === 0 || unit >= 3; if (mip) gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    const w = mirror ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w)
    return t
  }
  const load = (src: string) => { const i = new Image(); i.decoding = 'async'; i.src = src; return i.decode().then(() => i) }
  Promise.all([load('/art/starry-night.webp'), load('/art/starry-flow.png'), load('/art/starry-strokes.png'), ...figs.map(load)]).then(([p, f, s, ...fg]) => {
    up(0, p, true); up(1, f, true); up(2, s, true); asp = p.naturalWidth / p.naturalHeight
    fg.forEach(i => { figTex.push(up(3, i, false)); figAsp.push(i.naturalWidth / i.naturalHeight) })
    gl.uniform1i(U('uTex'), 0); gl.uniform1i(U('uFlow'), 1); gl.uniform1i(U('uStroke'), 2); gl.uniform1i(U('uFA'), 3); gl.uniform1i(U('uFB'), 4)
    gl.uniform1f(U('uAsp'), asp)
    ready = true; size(); canvas.dataset.ready = 'true'
  }).catch(() => { canvas.dataset.failed = 'true' })

  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2), vw = canvas.clientWidth || innerWidth, vh = canvas.clientHeight || innerHeight
    const k = Math.min(1, Math.sqrt(maxPx / (vw * vh * dpr * dpr)))
    W = Math.max(2, Math.round(vw * dpr * k)); H = Math.max(2, Math.round(vh * dpr * k))
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
    gl.viewport(0, 0, W, H)
  }
  addEventListener('resize', () => { size() })
  let slow = 0, last = 0
  return {
    ready: () => ready, aspect: () => asp, size,
    draw(v: View, time: number) {
      if (!ready) return
      const now = performance.now(); if (last) { if (now - last > 26) { if (++slow > 45 && maxPx > 6e5) { maxPx *= 0.8; slow = 0; size() } } else slow = Math.max(0, slow - 1) } last = now
      gl.uniform2f(U('uRes'), W, H); gl.uniform1f(U('uTime'), time)
      gl.uniform2f(U('uFocus'), v.focus[0], v.focus[1]); gl.uniform1f(U('uZoom'), v.zoom); gl.uniform2f(U('uFS'), v.fs[0] * W, (1 - v.fs[1]) * H)   // fs: screen fractions, y down
      gl.uniform1f(U('uBoost'), v.boost); gl.uniform1f(U('uShow'), v.show); gl.uniform1f(U('uGlaze'), v.glaze)
      const lenv = (s: Stop | null, g: number): number[] => {
        if (!s) return [0, 0, 1, 0]
        const sx = v.fs[0] * W + (s.u - v.focus[0]) * asp * v.zoom * H, sy = (1 - v.fs[1]) * H + (s.v - v.focus[1]) * v.zoom * H
        return [sx, sy, s.R * H, g]
      }
      gl.uniform4fv(U('uLenA'), lenv(v.a, v.ga)); gl.uniform4fv(U('uLenB'), lenv(v.b, v.gb))
      gl.uniform2f(U('uFigAsp'), figAsp[v.ia] || 1.8, figAsp[v.ib] || 1.8)
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, figTex[v.ia]); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, figTex[v.ib])
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    destroy() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
