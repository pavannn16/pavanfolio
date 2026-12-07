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

SRC = 'src/assets/art/starry-night-wide-src.png'
OUT = 'public/art/starry-flow.png'
DBG = '/private/tmp/claude-501/-Users-pavan-Portfoliov3/dd1b6bf4-a403-45c3-be1b-dda12c9e5423/scratchpad/'
W, H = 900, 506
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
# The paint must travel OUTWARD from the middle of every spiral, along the arms (the way the strokes were laid down). So each swirl's strokes are oriented by
# their radial component: where an arm leaves the centre, the sign is "away from it". Those confident pixels seed the same coherent growth as before.
SPIRALS = [(0.538, 0.344, 0.20), (0.653, 0.456, 0.115), (0.963, 0.390, 0.10)]       # centre (fractions of width, height) and reach (fraction of width)
yyc, xxc = np.mgrid[0:ch, 0:cw]
best = np.full((ch, cw), np.inf); bi = np.zeros((ch, cw), int)
for i, (fx, fy, fr) in enumerate(SPIRALS):
    dn = np.hypot(xxc - fx * cw, yyc - fy * ch) / (fr * cw)
    m = dn < best; best[m] = dn[m]; bi[m] = i
heap, nb = [], [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]
def push(y, x):
    for dy, dx in nb:
        ny, nx = y + dy, x + dx
        if 0 <= ny < ch and 0 <= nx < cw and sign[ny, nx] == 0:
            heapq.heappush(heap, (-score[ny, nx], ny, nx, y, x))
for i, (fx, fy, fr) in enumerate(SPIRALS):
    rx, ry = xxc - fx * cw, yyc - fy * ch
    rr = np.hypot(rx, ry) + 1e-6
    ur_, uq_ = rx / rr, ry / rr                                              # away from the centre
    tx_, ty_ = -uq_, ur_                                                     # around it
    rad_, tan_ = vx * ur_ + vy * uq_, vx * tx_ + vy * ty_
    ring = (bi == i) & (best > 0.25) & (best < 0.9)
    hand = 1 if (rad_ * tan_)[ring].mean() > 0 else -1                       # which way this spiral winds (the same for every arm of it)
    pitch = float(np.clip(np.degrees(np.arctan2(np.abs(tan_[ring]), np.abs(rad_[ring])).mean()), 35, 75))
    print('spiral', i, 'handedness', hand, 'pitch', round(pitch))
    c0, s0 = np.cos(np.radians(pitch)), np.sin(np.radians(pitch))            # an arm leaves the centre at about this angle to the radius
    Dx, Dy = c0 * ur_ + hand * s0 * tx_, c0 * uq_ + hand * s0 * ty_          # the way an outward-travelling stroke runs, everywhere in this swirl
    agree = vx * Dx + vy * Dy
    sel = (bi == i) & (best < 1.0) & (best > 0.10) & (np.abs(agree) > 0.25)
    sign[sel] = np.where(agree[sel] > 0, 1, -1).astype(np.int8)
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
hx = [0.00, 0.05, 0.12, 0.20, 0.30, 0.45, 0.55, 0.62, 0.69, 0.75, 0.80, 0.83, 0.90, 0.94, 1.00]            # horizon, read off the painting
hy = [0.57, 0.56, 0.60, 0.69, 0.72, 0.69, 0.64, 0.62, 0.60, 0.55, 0.51, 0.49, 0.52, 0.55, 0.58]
sky_zone = 1 - np.clip((v - np.interp(u, hx, hy) + 0.02) / 0.05, 0, 1)
cand = (ndi.gaussian_filter(lum, 1.5) < 0.15) & (u < 0.60)              # the cypress: the dark connected mass holding its base
lab, _ = ndi.label(cand)
sl = lab[int(0.75 * H), int(0.38 * W)]
cyp = ndi.binary_dilation((lab == sl) if sl else np.zeros((H, W), bool), iterations=8)
dark = (1 - ndi.gaussian_filter(cyp.astype(np.float32), 3)) * np.clip((ndi.gaussian_filter(lum, 4) - 0.06) / 0.06, 0, 1)
STARS = [(0.248, 0.044, 0.030), (0.334, 0.028, 0.016), (0.411, 0.037, 0.019), (0.459, 0.063, 0.018),
         (0.338, 0.167, 0.025), (0.399, 0.313, 0.019), (0.206, 0.433, 0.016), (0.273, 0.456, 0.020),
         (0.418, 0.508, 0.044), (0.591, 0.078, 0.034), (0.660, 0.222, 0.028), (0.794, 0.167, 0.088)]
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
Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((768, 432), Image.BILINEAR).save(OUT, optimize=True)
print('wrote', OUT)

