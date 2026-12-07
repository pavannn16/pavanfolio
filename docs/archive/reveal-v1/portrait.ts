/**
 * Portrait: the photograph rises out of a drifting cloud, the way the loader's figures do. Nothing behind him: the page is the ground.
 * One transparent WebGL2 plane. `progress` (0..1, scrubbed by the page) drives the emergence from his foot: a pale shape in the fog, a soft
 * block-in, then the detail arriving out of focus and settling. A low bank of mist keeps drifting at his base and swallows the lower body.
 */
const VERT = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uSub;
uniform vec2 uRes; uniform float uTime, uP;
const vec3 LUMA = vec3(0.299, 0.587, 0.114);
const vec3 MIST = vec3(0.60, 0.68, 0.86);
const float CX = 0.5, EY = 0.74, SW = 0.94;                              // the figure: centre, eye height, width (canvas units)

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
float cloud(vec2 q, float t) {
  vec2 p = q * 2.1 + vec2(t * 0.035, -t * 0.02);
  vec2 w = vec2(fbm(p), fbm(p + vec2(5.2, 1.3) - t * 0.03));
  return clamp((fbm(p + 2.2 * w) - 0.22) * 1.6, 0.0, 1.0);
}

void main() {
  float asp = uRes.x / uRes.y;
  vec2 q = vec2(uv.x * asp, uv.y);
  float ang = (fbm(q * 0.9 + 3.1) - 0.5) * 2.4 + 0.5;
  vec2 dir = vec2(cos(ang), sin(ang)), nrm = vec2(-dir.y, dir.x);
  float sx = dot(q, dir), sy = dot(q, nrm);
  float st = vn(vec2(sx * 2.2, sy * 26.0)) * 0.62 + vn(vec2(sx * 5.0, sy * 60.0) + 6.0) * 0.38;     // brush grain
  float cl = cloud(q, uTime);

  // the emergence: a front travelling up from his foot, billowy like a cloud, broken along the brushwork
  float hs = SW * 1.5 * asp;
  float top = EY + 0.23 * hs, bot = top - hs;
  vec2 org = vec2(CX * asp, 0.0);
  float qd = length(q - org) / (length(vec2(0.5 * asp, 1.0)) * 0.95);
  float ep = uP * uP * (3.0 - 2.0 * uP);
  float rv  = ep * 2.5 - qd * 1.5 - st * 0.55;
  float rvm = ep * 2.5 - qd * 1.5 - cl * 0.75;
  float front = smoothstep(-0.55, 0.0, rvm) * (1.0 - smoothstep(0.05, 0.85, rvm)) * smoothstep(0.0, 0.05, uP) * (1.0 - smoothstep(0.82, 1.0, uP));
  float rMist = smoothstep(-0.10, 0.28, rv) * smoothstep(0.0, 0.04, uP);
  float rBlock = smoothstep(0.02, 0.40, rv), rColour = smoothstep(0.12, 0.62, rv);
  float focus = (1.0 - smoothstep(0.0, 0.8, rv)) * 3.2;

  vec2 su = vec2((uv.x - (CX - SW * 0.5)) / SW, (uv.y - bot) / hs);
  vec2 cu = clamp(su, 0.001, 0.999);
  float inside = step(0.0, su.x) * step(su.x, 1.0) * step(0.0, su.y) * step(su.y, 1.0);
  float lod0 = max(0.0, log2(float(textureSize(uSub, 0).x) / (uRes.x * SW)));
  vec4 d = textureLod(uSub, cu, lod0 + focus), b = textureLod(uSub, cu, max(2.6, lod0)), g = textureLod(uSub, cu, max(3.8, lod0));
  vec3 dc = d.rgb / max(d.a, 1e-3), bc = b.rgb / max(b.a, 1e-3), gc = g.rgb / max(g.a, 1e-3);
  vec3 fog = (vec3(dot(gc, LUMA)) * 0.7 + 0.18) * MIST;
  vec3 sc = mix(fog, mix(vec3(dot(bc, LUMA)), bc, 0.7), rBlock);
  sc = mix(sc, dc, rColour);
  float sa = mix(g.a, b.a, rBlock); sa = mix(sa, d.a, rColour) * rMist * inside;
  // the lower body is taken by the mist: he ends in cloud, not at an edge
  float bank = smoothstep(0.02, 0.36, uv.y + (cl - 0.5) * 0.22 + (st - 0.5) * 0.05);
  sa *= bank;

  vec3 col = sc * sa;
  float a = sa;
  // the drifting bank of mist at his base, and the haze that travels with the front
  float mist = pow(cl, 1.6) * (1.0 - smoothstep(0.04, 0.42, uv.y)) * 0.45 * smoothstep(0.0, 0.25, uP) * smoothstep(0.0, 0.34, uv.x) * smoothstep(1.0, 0.66, uv.x);   // patchy, and thinning out toward the sides: never a band
  col += MIST * 0.5 * mist * (1.0 - a); a = a + mist * 0.5 * (1.0 - a);
  float near = smoothstep(0.02, 0.40, textureLod(uSub, cu, 5.0).a) * inside;                 // the haze only hugs him, it is never a box
  col += MIST * front * near * 0.24 * (1.0 - a * 0.5); a = min(1.0, a + front * near * 0.18);
  float side = smoothstep(0.0, 0.06, uv.x) * smoothstep(1.0, 0.94, uv.x) * smoothstep(0.0, 0.03, uv.y) * smoothstep(1.0, 0.97, uv.y);
  col *= side; a *= side;
  col += (h21(gl_FragCoord.xy) - 0.5) / 200.0 * a;
  o = vec4(col, a);
}`

export type Portrait = { progress: (v: number) => void; ready: Promise<boolean>; destroy: () => void }

/** Returns null when WebGL2 is unavailable (the plain photograph stays). `settled`: one still, finished frame, no animation. */
export function createPortrait(canvas: HTMLCanvasElement, subjectUrl: string, opts: { settled?: boolean } = {}): Portrait | null {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: true })
  if (!gl) return null
  const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || 'shader'); return o }
  let prog: WebGLProgram
  try { prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog) } catch { return null }
  gl.useProgram(prog)
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const U = (n: string) => gl.getUniformLocation(prog, n)
  gl.uniform1i(U('uSub'), 0)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)

  let tex: WebGLTexture | null = null
  let want = opts.settled ? 1 : 0, dirty = true, alive = true, loaded = false, visible = true, last = 0
  const ready = (async () => {
    const bmp = await createImageBitmap(await (await fetch(subjectUrl)).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' })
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

  const draw = (now: number) => {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.uniform2f(U('uRes'), canvas.width, canvas.height); gl.uniform1f(U('uTime'), opts.settled ? 4.0 : now / 1000); gl.uniform1f(U('uP'), want)
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const raf = (() => {
    let id = 0
    const loop = (now: number) => {
      id = requestAnimationFrame(loop)
      if (!alive || !loaded || !visible) return
      if (opts.settled) { if (dirty) { dirty = false; draw(now) } return }
      if (!dirty && now - last < 33) return                                // the mist drifts at 30 fps; a scroll-driven change draws at once
      dirty = false; last = now; draw(now)
    }
    id = requestAnimationFrame(loop); return () => cancelAnimationFrame(id)
  })()

  return {
    progress: (v) => { if (opts.settled) return; if (v !== want) { want = v; dirty = true } },
    ready,
    destroy: () => { alive = false; raf(); ro.disconnect(); io.disconnect(); if (tex) gl.deleteTexture(tex); gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
