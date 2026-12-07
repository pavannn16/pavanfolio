"""
Flow map for the painting: which way each brush stroke runs, and where paint is allowed to move.

  fine direction   structure tensor at the scale of ONE stroke  -> every stroke keeps its own axis
  coherent sense   a stroke axis has no sign, so the sign comes from a much smoother tensor (the scale of a swirl arm),
                   grown outward from the two big swirls (counter-rotating pair). Fine axis + coarse sign = each stroke
                   flows along itself, and neighbouring strokes never run against each other.
  motion mask      sky strokes only: not the land, the cypress or the star/moon cores, with a gradual ramp so flowing
                   sky can never drag a still pixel into the clouds.
Encoded as RGB: R,G = direction * speed (0.5 = still), B = motion mask.
"""
import heapq, numpy as np
from PIL import Image
from scipy import ndimage as ndi

SRC = 'src/assets/art/starry-night-src.jpg'
OUT = 'public/art/starry-flow.png'
DBG = '/private/tmp/claude-501/-Users-pavan-Portfoliov3/7cb0ade7-ff2c-4e6b-8b77-9b1af03b955a/scratchpad/'
W, H = 900, 713
rgb = np.asarray(Image.open(SRC).convert('RGB').resize((W, H), Image.LANCZOS), dtype=np.float32) / 255
lum = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)

gs = ndi.gaussian_filter(lum, 1.0)
gx = ndi.sobel(gs, axis=1) / 8
gy = ndi.sobel(gs, axis=0) / 8
def tensor(S):
    return tuple(ndi.gaussian_filter(a, S) for a in (gx * gx, gy * gy, gx * gy))
def axis(Jxx, Jyy, Jxy):                     # stroke axis (perpendicular to the dominant gradient), y-down image coordinates
    return 0.5 * np.arctan2(2 * Jxy, Jxx - Jyy) + np.pi / 2
def coherence(Jxx, Jyy, Jxy):
    return np.sqrt((Jxx - Jyy) ** 2 + 4 * Jxy ** 2) / (Jxx + Jyy + 1e-9)

Jf = tensor(2.5)                              # one stroke
thf = axis(*Jf)
cohf = coherence(*Jf)
Jc = tensor(11.0)                             # one swirl arm
Ec = Jc[0] + Jc[1]
cohc = coherence(*Jc)

# ---- coherent sense from the coarse tensor, grown outward from the two swirls -----------------------
F = 6
cw, ch = W // F, H // F
cJ = [ndi.zoom(a, 1 / F, order=1)[:ch, :cw] for a in Jc]
cth = axis(*cJ)
vx, vy = np.cos(cth), np.sin(cth)
score = ndi.zoom(cohc * np.sqrt(Ec / Ec.max()), 1 / F, order=1)[:ch, :cw]
sign = np.zeros((ch, cw), dtype=np.int8)
SWIRLS = [(0.500, 0.365, 108 / F, +1), (0.700, 0.449, 54 / F, -1)]   # centre (fractions), ring radius (coarse px), sense (+1 clockwise on screen)
heap, nb = [], [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]
def push(y, x):
    for dy, dx in nb:
        ny, nx = y + dy, x + dx
        if 0 <= ny < ch and 0 <= nx < cw and sign[ny, nx] == 0:
            heapq.heappush(heap, (-score[ny, nx], ny, nx, y, x))
for fx, fy, rad, sense in SWIRLS:
    cx, cy = fx * cw, fy * ch
    for ang in np.linspace(0, 2 * np.pi, 72, endpoint=False):
        px, py = int(round(cx + rad * np.cos(ang))), int(round(cy + rad * np.sin(ang)))
        if 0 <= py < ch and 0 <= px < cw and sign[py, px] == 0:
            tx, ty = -np.sin(ang) * sense, np.cos(ang) * sense          # clockwise tangent in y-down coordinates
            sign[py, px] = 1 if vx[py, px] * tx + vy[py, px] * ty >= 0 else -1
for y, x in zip(*np.nonzero(sign)):
    push(y, x)
while heap:
    _, y, x, py, px = heapq.heappop(heap)
    if sign[y, x] != 0:
        continue
    d = (vx[y, x] * vx[py, px] + vy[y, x] * vy[py, px]) * sign[py, px]
    sign[y, x] = 1 if d >= 0 else -1
    push(y, x)
Cx, Cy = ndi.gaussian_filter(vx * sign, 0.8), ndi.gaussian_filter(vy * sign, 0.8)
Cx, Cy = ndi.zoom(Cx, (H / ch, W / cw), order=1), ndi.zoom(Cy, (H / ch, W / cw), order=1)
Cx, Cy = Cx[:H, :W], Cy[:H, :W]
if Cx.shape != (H, W):
    Cx = np.pad(Cx, ((0, H - Cx.shape[0]), (0, W - Cx.shape[1])), mode='edge'); Cy = np.pad(Cy, ((0, H - Cy.shape[0]), (0, W - Cy.shape[1])), mode='edge')
cn = np.hypot(Cx, Cy) + 1e-6
Cx, Cy = Cx / cn, Cy / cn

# ---- the displacement field must be SMOOTH over a stroke, or sliding the paint shears the strokes ------------
# (a field that changes direction stroke-by-stroke makes every moved pixel see its neighbours go different ways: that is
#  the stretched, liquid look). So the flow follows the swirl arms the strokes are laid along, not each stroke on its own.
Vx, Vy = ndi.gaussian_filter(Cx, 2.5), ndi.gaussian_filter(Cy, 2.5)
vn = np.hypot(Vx, Vy) + 1e-6
Vx, Vy = Vx / vn, Vy / vn

gate = np.clip((ndi.gaussian_filter(cohf, 2) - 0.08) / 0.22, 0, 1)      # only where strokes are ordered

# ---- where the paint is allowed to move: sky strokes only -----------------------------------------------
yy, xx = np.mgrid[0:H, 0:W]
u, v = xx / W, yy / H
hx = [0.00, 0.18, 0.33, 0.45, 0.60, 0.72, 0.82, 0.90, 1.00]            # horizon, read off the painting
hy = [0.74, 0.73, 0.71, 0.68, 0.66, 0.63, 0.57, 0.53, 0.50]
sky_zone = 1 - np.clip((v - np.interp(u, hx, hy) + 0.02) / 0.05, 0, 1)
cand = (ndi.gaussian_filter(lum, 1.5) < 0.15) & (u < 0.55)              # the cypress: the dark connected mass holding its base
lab, _ = ndi.label(cand)
sl = lab[int(0.60 * H), int(0.22 * W)]
cyp = ndi.binary_dilation((lab == sl) if sl else np.zeros((H, W), bool), iterations=8)
dark = (1 - ndi.gaussian_filter(cyp.astype(np.float32), 3)) * np.clip((ndi.gaussian_filter(lum, 4) - 0.06) / 0.06, 0, 1)
STARS = [(0.105, 0.042, 0.050), (0.233, 0.031, 0.027), (0.344, 0.039, 0.040), (0.411, 0.063, 0.027),
         (0.611, 0.084, 0.052), (0.236, 0.175, 0.034), (0.706, 0.224, 0.046), (0.326, 0.327, 0.029),
         (0.044, 0.449, 0.024), (0.131, 0.477, 0.030), (0.356, 0.526, 0.070), (0.900, 0.161, 0.100)]
star_core = np.ones((H, W), dtype=np.float32)
for sx_, sy_, sr in STARS:
    d_ = np.sqrt(((u - sx_) * W) ** 2 + ((v - sy_) * H) ** 2) / (sr * W)
    star_core = np.minimum(star_core, np.clip((d_ - 0.55) / 0.35, 0, 1))
# Stars and moon are NOT masked here: their halos are exactly where we want motion. The shader keeps their cores
# still by construction (rotation only acts on a ring around each star).
# star discs and moon core stay still; the strokes circling them are free (speed ramps up over 24 px from the disc edge)
still = (sky_zone * dark * star_core) < 0.5
motion = np.clip(ndi.distance_transform_edt(~still) / 24.0, 0, 1)        # ramp to zero over 24 px toward anything still
motion = motion * motion * (3 - 2 * motion)
# where flows merge or collide the direction changes quickly: the paint slows there instead of tearing
gradV = np.sqrt(sum(g ** 2 for g in (*np.gradient(Vx), *np.gradient(Vy))))
calm = np.exp(-ndi.gaussian_filter(gradV, 2) * 14)
speed = ndi.gaussian_filter(gate, 1.5) * motion * calm
# stroke-by-stroke direction (fine axis + coherent sense). NOT used to move paint, only to shape the intro's brush edge.
_fx, _fy = np.cos(thf), np.sin(thf)
_dot = _fx * Cx + _fy * Cy
_a = np.clip((np.abs(_dot) - 0.15) / 0.40, 0, 1)
Fx, Fy = _a * np.where(_dot >= 0, 1.0, -1.0) * _fx + (1 - _a) * Cx, _a * np.where(_dot >= 0, 1.0, -1.0) * _fy + (1 - _a) * Cy
_n = np.hypot(Fx, Fy) + 1e-6
np.savez('scripts/.flow-cache.npz', Fx=(Fx / _n).astype(np.float32), Fy=(Fy / _n).astype(np.float32))
R = 0.5 + 0.5 * Vx * speed
G = 0.5 + 0.5 * (-Vy) * speed
out = np.stack([R, G, motion], -1)
Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((640, 507), Image.BILINEAR).save(OUT, optimize=True)
print('wrote', OUT)

