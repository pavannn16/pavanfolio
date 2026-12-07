/**
 * window.ts: a window onto the night sky, for About. The same painting as the hero (strokes sliding along their own flow, two phases handed over with a cosine),
 * cropped to the moon and the stars on the right, and painted in from the bottom upward as `reveal` goes 0 to 1 (a brush front along the strokes).
 */
const VERT = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`
const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uTex, uFlow;
uniform vec4 uCrop;
uniform float uT, uR, uAsp, uTexAsp;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 tu = uCrop.xy + uv * uCrop.zw;
  vec2 f = texture(uFlow, tu).rg * 2.0 - 1.0;
  vec2 dir = vec2(f.x / uTexAsp, f.y) * 0.03;
  float cyc = uT / 4.2 + 0.35 * (tu.x + tu.y);
  float p0 = fract(cyc), p1 = fract(cyc + 0.5), wB = 0.5 + 0.5 * cos(6.2832 * p0);
  vec3 c = mix(texture(uTex, tu - dir * p0).rgb, texture(uTex, tu - dir * p1).rgb, wB);
  // paint in from the bottom: the front runs along the brush, edge broken by stroke-long noise
  vec2 q = vec2(uv.x * uAsp, uv.y);
  float st = vn(vec2(q.x * 3.0 + q.y * 1.2, q.y * 28.0)) * 0.6 + vn(vec2(q.x * 8.0, q.y * 60.0)) * 0.4;
  float x = uR * 1.5 - 0.25 - (uv.y + 0.25 * (1.0 - uv.x)) * 0.8 + (st - 0.5) * 0.42;
  float m = smoothstep(-0.1, 0.1, x);
  float ridge = smoothstep(-0.08, 0.0, x) * (1.0 - smoothstep(0.0, 0.1, x));
  c += vec3(0.95, 0.86, 0.6) * ridge * 0.10;
  c *= 1.0 - 0.35 * smoothstep(0.55, 1.1, length(uv - 0.5) * 1.5);   // a quiet vignette so the figure stands out
  o = vec4(c * m, m);
}`

export function mountWindow(canvas: HTMLCanvasElement, texUrl: string, flowUrl: string, crop: [number, number, number, number]) {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false })
  if (!gl) return null
  const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || ''); return o }
  let prog: WebGLProgram
  try { prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog) } catch { return null }
  gl.useProgram(prog)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const U = (n: string) => gl.getUniformLocation(prog, n)
  let texAsp = 1.78, loaded = 0, reveal = 0, visible = false, raf = 0, alive = true
  const t0 = performance.now()
  const up = (unit: number, img: HTMLImageElement, mip: boolean) => {
    gl.activeTexture(gl.TEXTURE0 + unit); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); if (mip) gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT)
  }
  const load = (u: string, unit: number, mip: boolean) => { const im = new Image(); im.onload = () => { up(unit, im, mip); if (unit === 0) texAsp = im.naturalWidth / im.naturalHeight; if (++loaded === 2) { gl.uniform1i(U('uTex'), 0); gl.uniform1i(U('uFlow'), 1); start() } }; im.src = u }
  load(texUrl, 0, true); load(flowUrl, 1, false)
  const size = () => { const d = Math.min(devicePixelRatio || 1, 1.75), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h) } }
  const draw = () => {
    raf = 0; if (!visible || !alive || loaded < 2) return
    size()
    gl.uniform4f(U('uCrop'), crop[0], crop[1], crop[2], crop[3]); gl.uniform1f(U('uT'), (performance.now() - t0) / 1000); gl.uniform1f(U('uR'), reveal)
    gl.uniform1f(U('uAsp'), canvas.width / canvas.height); gl.uniform1f(U('uTexAsp'), texAsp)
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3)
    raf = requestAnimationFrame(draw)
  }
  const start = () => { if (visible && !raf && alive) raf = requestAnimationFrame(draw) }
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; start() }, { rootMargin: '10% 0px' }); io.observe(canvas)
  return { reveal: (v: number) => { reveal = v }, destroy: () => { alive = false; cancelAnimationFrame(raf); io.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext() } }
}
