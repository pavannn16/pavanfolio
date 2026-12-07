/**
 * Work section: a garden grows around the pinned project card.
 * Sprites are whole plants cut from Van Gogh's Irises and Almond Blossom (scripts/prep-garden.py). Each carries a growth map (how far every
 * pixel is from the plant's root, measured along the plant, flowers delayed), so a plant is painted in the way it grows: leaves and branches
 * from the root outward, then the flowers opening on them. The paint arrives the hero's way: a blurred ground, then a soft block-in, then the
 * detail settling out of focus. In between they sway a little. Up to four sprites at once: the pair leaving and the pair arriving.
 */
const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uC0, uC1, uC2, uC3, uG0, uG1, uG2, uG3;
uniform vec2  uRes;
uniform float uTime;
uniform vec4  uR[4];          // sprite rect before rotation: x, y, w, h (canvas px, y down)
uniform vec4  uP[4];          // x: growth progress 0..1, y: rotation (rad), z: mirrored, w: seed
uniform vec2  uPiv[4];        // the root, in sprite space (after mirroring): the plant stretches up from here as it grows
uniform vec3  uTint[4];       // colour of the first, blurred paint
uniform vec4  uKeep;          // the words: x, y, w, h (canvas px). The plants thin out before they reach them.
out vec4 o;
const vec3 LUMA = vec3(0.299, 0.587, 0.114);

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }

vec4 spr(sampler2D C, sampler2D Gm, vec4 R, vec4 P, vec3 tint, vec2 piv, vec2 px) {
  vec2 ctr = R.xy + R.zw * 0.5, d = px - ctr;
  float cs = cos(-P.y), sn = sin(-P.y);
  d = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
  vec2 uv = d / R.zw + 0.5;
  if (P.z > 0.5) uv.x = 1.0 - uv.x;
  float e = P.x * P.x * (3.0 - 2.0 * P.x);
  uv = piv + (uv - piv) / mix(0.70, 1.0, e);                         // a young plant is small: it stretches up from its root as it grows
  uv.x += (1.0 - e) * 0.05 * (uv.y - piv.y) * sin(P.w);              // and leans, then straightens
  vec2 cu = clamp(uv, 0.0, 1.0);
  vec3 gm = texture(Gm, cu).rgb;                                   // r: growth time, g: flower
  float g = gm.r;
  // a little wind: tips move more than roots
  vec2 sway = vec2(sin(uTime * 1.05 + g * 5.0 + P.w) * 0.010, cos(uTime * 0.85 + g * 4.0 + P.w * 1.7) * 0.004) * g * (0.7 + 0.5 * gm.g);
  vec2 u2 = clamp(uv + sway, 0.0, 1.0);
  float n = vn(uv * 9.0 + P.w);
  // the growth front travels along the plant from its root: stems and leaves first, blossoms last. Each pixel is painted in its own colour the moment the front
  // reaches it, with only a thin soft edge (no ghost, no blur): it reads as the plant itself extending.
  float field = P.x * 1.32 - g - (n - 0.5) * 0.12;
  float edge = smoothstep(0.0, 0.055, field);
  float fresh = 1.0 - smoothstep(0.0, 0.16, field);
  vec4 dd = texture(C, u2, fresh * 1.6);
  vec3 col = dd.rgb / max(dd.a, 1e-3);
  col = clamp(mix(vec3(dot(col, LUMA)), col, 1.14) * 1.12, 0.0, 1.0) * (1.0 + 0.35 * fresh);
  float a = dd.a * edge;
  float inb = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  // the root edge of the file is where the plant leaves the picture: it fades there instead of ending in a straight cut
  float rx = piv.x < 0.5 ? uv.x : 1.0 - uv.x, ry = piv.y < 0.5 ? uv.y : 1.0 - uv.y;
  float fx = (piv.x < 0.02 || piv.x > 0.98) ? smoothstep(0.0, 0.14, rx) : 1.0, fy = (piv.y < 0.02 || piv.y > 0.98) ? smoothstep(0.0, 0.2, ry) : 1.0;
  a *= inb * step(0.002, P.x) * fx * fy;
  return vec4(col * a, a);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec4 c = spr(uC0, uG0, uR[0], uP[0], uTint[0], uPiv[0], px);
  vec4 s = spr(uC1, uG1, uR[1], uP[1], uTint[1], uPiv[1], px); c = s + c * (1.0 - s.a);
  s = spr(uC2, uG2, uR[2], uP[2], uTint[2], uPiv[2], px); c = s + c * (1.0 - s.a);
  s = spr(uC3, uG3, uR[3], uP[3], uTint[3], uPiv[3], px); c = s + c * (1.0 - s.a);
  float f = 0.07 * uRes.y;
  float kx = smoothstep(uKeep.x - f, uKeep.x + f * 0.4, px.x) * (1.0 - smoothstep(uKeep.x + uKeep.z - f * 0.4, uKeep.x + uKeep.z + f, px.x));
  float ky = smoothstep(uKeep.y - f, uKeep.y + f * 0.4, px.y) * (1.0 - smoothstep(uKeep.y + uKeep.w - f * 0.4, uKeep.y + uKeep.w + f, px.y));
  o = c * (1.0 - 0.9 * kx * ky);
}`

export const NAMES = ['iris-a', 'iris-b', 'iris-c', 'iris-d', 'almond-a', 'almond-b', 'almond-c', 'almond-d']
export type Slot = { name: string; rect: [number, number, number, number]; rot: number; flip: boolean; p: number; seed: number; piv: [number, number] }

export function mountGarden(canvas: HTMLCanvasElement) {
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

  const colour: Record<string, WebGLTexture> = {}, growth: Record<string, WebGLTexture> = {}
  const up = (img: HTMLImageElement, premul: boolean, mip: boolean) => {
    const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    if (mip) gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  let ready = false
  const load = (src: string) => { const i = new Image(); i.src = src; return i.decode().then(() => i) }
  Promise.all(NAMES.map(async n => {
    const [c, g] = await Promise.all([load(`/art/garden/${n}.webp`), load(`/art/garden/${n}-g.png`)])
    colour[n] = up(c, true, true); growth[n] = up(g, false, false)
  })).then(() => {
    for (let i = 0; i < 4; i++) { gl.uniform1i(U(`uC${i}`), i); gl.uniform1i(U(`uG${i}`), 4 + i) }
    ready = true
  })

  let W = 2, H = 2
  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 1.5), vw = innerWidth, vh = innerHeight
    const k = Math.min(1, Math.sqrt(1.5e6 / (vw * vh * dpr * dpr)))
    W = Math.max(2, Math.round(vw * dpr * k)); H = Math.max(2, Math.round(vh * dpr * k))
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
    gl.viewport(0, 0, W, H); return W / vw
  }
  let scale = size(); addEventListener('resize', () => { scale = size() })
  const tints: Record<string, [number, number, number]> = { iris: [0.20, 0.30, 0.85], almond: [0.55, 0.72, 0.78] }

  return {
    ready: () => ready,
    draw(slots: Slot[], time: number, keep: [number, number, number, number] = [0, 0, 0, 0]) {
      if (!ready) return
      const R = new Float32Array(16), P = new Float32Array(16), T = new Float32Array(12), V = new Float32Array(8)
      for (let i = 0; i < 4; i++) {
        const s = slots[i]
        if (!s || s.p <= 0.002) { P[i * 4] = 0; continue }
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, colour[s.name])
        gl.activeTexture(gl.TEXTURE4 + i); gl.bindTexture(gl.TEXTURE_2D, growth[s.name])
        R.set([s.rect[0] * scale, s.rect[1] * scale, s.rect[2] * scale, s.rect[3] * scale], i * 4)
        P.set([s.p, s.rot, s.flip ? 1 : 0, s.seed], i * 4)
        T.set(tints[s.name.startsWith('iris') ? 'iris' : 'almond'], i * 3); V.set(s.piv, i * 2)
      }
      gl.uniform2f(U('uRes'), W, H); gl.uniform1f(U('uTime'), time)
      gl.uniform4f(U('uKeep'), keep[0] * scale, keep[1] * scale, keep[2] * scale, keep[3] * scale); gl.uniform4fv(U('uR'), R); gl.uniform4fv(U('uP'), P); gl.uniform3fv(U('uTint'), T); gl.uniform2fv(U('uPiv'), V)
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    destroy() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
