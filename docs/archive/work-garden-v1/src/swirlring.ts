/**
 * Work section: the living halo around the pinned project image, painted from The Starry Night itself.
 * Around the arched image, an animated ring of the painting's own swirl (its strokes flow along the painter's directions, same flow map
 * as the hero). Each project borrows a different heavenly body from the painting. While you scroll between two projects the ring gathers
 * speed, widens into a vortex that swallows the old project, hands over to the next body of the painting at the middle, then draws back
 * to a ring around the new image.
 */
const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex, uFlow;
uniform vec2  uRes;
uniform float uTime;
uniform vec4  uRect;          // the arch: x, y, w, h in canvas px (y down)
uniform vec3  uA, uB;         // painting centre uv (y up) and size, for the project leaving and the one arriving
uniform vec2  uT;             // x: transition 0..1 (0 and 1 = at rest), y: ring strength 0..1
out vec4 o;

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }

// signed distance to the arch (round top, flat bottom), negative inside
float sdArch(vec2 px, vec4 R) {
  float hw = R.z * 0.5, cx = R.x + hw, topc = R.y + hw, bot = R.y + R.w;
  if (px.y < topc) return length(px - vec2(cx, topc)) - hw;
  return max(abs(px.x - cx) - hw, px.y - bot);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float hw = uRect.z * 0.5;
  vec2 ctr = vec2(uRect.x + hw, uRect.y + uRect.w * 0.5);
  float t = uT.x, w = sin(3.14159 * t);                         // w: how far the vortex has opened (0 at rest, 1 when it has swallowed the screen)
  float eased = t * t * (3.0 - 2.0 * t);

  // the ring: a band of paint hugging the arch, its edge broken up like a brush edge, widening into the vortex
  float d = sdArch(px, uRect);
  float n = fbm(px / hw * 2.2 + vec2(uTime * 0.05, 0.0));
  d += (n - 0.5) * hw * 0.55;
  float R = hw * 0.50 + w * length(uRes) * 0.95;
  float band = (1.0 - smoothstep(0.10 * R, R, d)) * smoothstep(-0.08 * hw, 0.04 * hw, d + w * R * 0.9);
  float engulf = smoothstep(0.0, 0.85, w) * (1.0 - 0.35 * smoothstep(0.55, 1.0, length(px - ctr) / length(uRes)) * (1.0 - smoothstep(0.85, 1.0, w)));
  float cover = max(band * uT.y, engulf);

  // which body of the painting we are looking at: the leaving one first half, the arriving one second half
  vec3 C = t < 0.5 ? uA : uB;
  // sample the painting in a frame that turns around the image (faster mid-transition: the whirl)
  float ang = uTime * 0.035 + (t < 0.5 ? eased * 2.8 : (eased - 1.0) * 2.8);     // turns one way as it swallows, and unwinds as it gives birth
  vec2 q = (px - ctr) / hw;
  float cs = cos(ang), sn = sin(ang);
  q = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
  float zoom = 1.0 + w * 1.6;
  vec2 uv = C.xy + vec2(q.x / 1.263, -q.y) * C.z / zoom;

  // flow: the strokes slide along the painter's own directions, two phases half a cycle apart
  vec2 f = texture(uFlow, uv).rg * 2.0 - 1.0;
  vec2 dir = vec2(f.x / 1.263, f.y) * 0.05;
  float cyc = uTime / 3.4 + 0.35 * (uv.x + uv.y);
  float p0 = fract(cyc), p1 = fract(cyc + 0.5), wB = 0.5 + 0.5 * cos(6.2832 * p0);
  vec3 col = mix(texture(uTex, uv - dir * p0).rgb, texture(uTex, uv - dir * p1).rgb, wB);

  // light: brightest at the arch, falling off outward, with a pulse of gold as the vortex turns
  float g = 1.0 - smoothstep(0.0, R, max(d, 0.0));
  col = col * (0.46 + 0.62 * g) * 1.02;
  col += vec3(0.95, 0.74, 0.30) * g * g * (0.05 + 0.22 * w);
  float a = clamp(cover * (0.50 + 0.50 * g + 0.45 * w), 0.0, 0.97);
  o = vec4(col * a, a);
}`

export const BODIES: [number, number, number][] = [
  [0.500, 0.635, 0.17],    // I   the great swirl
  [0.900, 0.839, 0.15],    // II  the moon
  [0.356, 0.474, 0.15],    // III the big star by the cypress
  [0.706, 0.776, 0.14],    // IV  the star over the village
]

export function mountSwirl(canvas: HTMLCanvasElement) {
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

  let ready = false
  const tex = (unit: number, img: HTMLImageElement, mip: boolean) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img)
    if (mip) gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT)
  }
  const a = new Image(), b = new Image(); a.src = '/art/starry-night.webp'; b.src = '/art/starry-flow.png'
  Promise.all([a.decode(), b.decode()]).then(() => { tex(0, a, true); tex(1, b, false); gl.uniform1i(U('uTex'), 0); gl.uniform1i(U('uFlow'), 1); ready = true })

  let W = 2, H = 2
  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 1.5), vw = innerWidth, vh = innerHeight
    const k = Math.min(1, Math.sqrt(1.15e6 / (vw * vh * dpr * dpr)))
    W = Math.max(2, Math.round(vw * dpr * k)); H = Math.max(2, Math.round(vh * dpr * k))
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
    gl.viewport(0, 0, W, H)
    return W / vw
  }
  let scale = size()
  addEventListener('resize', () => { scale = size() })

  return {
    /** rect: the arch in CSS px relative to the canvas; from/to: indexes into BODIES; t: transition 0..1; strength: ring opacity 0..1 */
    draw(rect: { x: number; y: number; w: number; h: number }, from: number, to: number, t: number, strength: number, time: number) {
      if (!ready) return
      gl.uniform2f(U('uRes'), W, H); gl.uniform1f(U('uTime'), time)
      gl.uniform4f(U('uRect'), rect.x * scale, rect.y * scale, rect.w * scale, rect.h * scale)
      const A = BODIES[from], B = BODIES[to]
      gl.uniform3f(U('uA'), A[0], A[1], A[2]); gl.uniform3f(U('uB'), B[0], B[1], B[2])
      gl.uniform2f(U('uT'), t, strength)
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    destroy() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
