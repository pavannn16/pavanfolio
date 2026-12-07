"""
Hero assets: the night sky without its moon (so the moon can be picked up and carried), the moon and the sun as loose sprites, and the day painting
(Van Gogh, "Wheat Field with Reaper and Sun", 1889, public domain) without its sun, with its own flow map. Run from the project root.
"""
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi

OUT = 'public/art/hero/'
SCR = '/private/tmp/claude-501/-Users-pavan-Portfoliov3/dd1b6bf4-a403-45c3-be1b-dda12c9e5423/scratchpad/'

# ---------- night: remove the moon and its halo ----------
night = np.asarray(Image.open('public/art/starry-night.webp').convert('RGB'))
H, W = night.shape[:2]
cx, cy, R = 1320, 140, 132
yy, xx = np.mgrid[0:H, 0:W]
d = np.hypot(xx - cx, yy - cy)
hole = (d < R).astype(np.uint8) * 255
fill = cv2.inpaint(night, hole, 18, cv2.INPAINT_TELEA)
# brushwork: quilt the hole from real patches of blue sky whose low-frequency colour matches the smooth fill (no mirrored copies, no repeats), blended with soft windows
rng = np.random.default_rng(7)
PS = 84
lum = night.astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32) / 255
cands = []
for _ in range(6000):
    x = int(rng.integers(560, W - PS)); y = int(rng.integers(0, 300))
    if np.hypot(x + PS / 2 - cx, y + PS / 2 - cy) < R + 40: continue
    pl = lum[y:y + PS, x:x + PS]
    if pl.mean() < 0.42 and pl.max() < 0.80 and pl.std() > 0.04: cands.append((x, y))
fill_f = fill.astype(np.float32); fill_lo = ndi.gaussian_filter(fill_f, (PS / 4, PS / 4, 0))
win = np.outer(np.hanning(PS), np.hanning(PS))[..., None].astype(np.float32) + 1e-3
acc = np.zeros((H, W, 3), np.float32); wsum = np.zeros((H, W, 1), np.float32)
for gy in range(cy - R - PS // 2, cy + R, PS // 2):
    for gx in range(cx - R - PS // 2, cx + R, PS // 2):
        if gy < 0 or gx < 0 or gy + PS > H or gx + PS > W: continue
        target = fill_lo[gy:gy + PS, gx:gx + PS]
        best, bs = None, 1e18
        for (x, y) in (cands[i] for i in rng.integers(0, len(cands), 160)):
            pp = night[y:y + PS, x:x + PS].astype(np.float32)
            sc = ((ndi.gaussian_filter(pp, (PS / 4, PS / 4, 0)) - target) ** 2).mean()
            if sc < bs: bs, best = sc, pp
        acc[gy:gy + PS, gx:gx + PS] += best * win; wsum[gy:gy + PS, gx:gx + PS] += win
quilt = np.where(wsum > 0.01, acc / np.maximum(wsum, 1e-3), fill_f)
open_sky = np.clip(quilt, 0, 255).astype(np.uint8)
# feather the patch into the original
f = np.clip((R + 4 - d) / 18, 0, 1)[..., None]
night_open = (night * (1 - f) + open_sky * f).astype(np.uint8)
Image.fromarray(night_open).save(OUT + 'night-open.webp', quality=92)

# moon sprite: what the painting had that the open sky does not (the crescent and its halo), with its own soft alpha
S = 150
crop = lambda a: np.pad(a, ((S, S), (S, S), (0, 0)), mode='edge')[cy:cy + 2 * S, cx:cx + 2 * S]      # padded: the moon sits near the top edge
orig, op = crop(night).astype(np.float32), crop(night_open).astype(np.float32)
diff = ndi.gaussian_filter(np.abs(orig - op).sum(2), 7) / 255
a = np.clip((diff - 0.16) / 0.45, 0, 1)
dm = np.hypot(*np.mgrid[-S:S, -S:S])
a *= np.clip((S * 0.92 - dm) / 45, 0, 1)
Image.fromarray(np.dstack([orig.astype(np.uint8), (a * 255).astype(np.uint8)]), 'RGBA').resize((256, 256), Image.LANCZOS).save(OUT + 'moon.webp', quality=92)

# ---------- day ----------
day = Image.open(SCR + 'sun.jpg').convert('RGB')
dw, dh = day.size
arr = np.asarray(day.resize((2400, round(2400 * dh / dw)), Image.LANCZOS))
h2, w2 = arr.shape[:2]
scx, scy, sr = round(1298 / dw * w2), round(660 / dh * h2), round(200 / dw * w2)
yy, xx = np.mgrid[0:h2, 0:w2]
ds = np.hypot(xx - scx, yy - scy)
hole = (ds < sr).astype(np.uint8) * 255
fill = cv2.inpaint(arr, hole, 12, cv2.INPAINT_TELEA)
sx = scx + int(sr * 2.4)                                      # a clean stretch of sky to the right, high-passed
patch = arr[scy - sr:scy + sr, sx - sr:sx + sr].astype(np.float32)
hp = patch - ndi.gaussian_filter(patch, (5, 5, 0))
b2 = np.concatenate([hp, hp[::-1]], 0); b2 = np.concatenate([b2, b2[:, ::-1]], 1)
det = np.tile(b2, (h2 // b2.shape[0] + 2, w2 // b2.shape[1] + 2, 1))[:h2, :w2]
w = np.clip((sr + 4 - ds) / 12, 0, 1)[..., None]
sky = np.clip(fill.astype(np.float32) + det * w, 0, 255)
f = np.clip((sr + 3 - ds) / 16, 0, 1)[..., None]
day_open = (arr * (1 - f) + sky * f).astype(np.uint8)
Image.fromarray(day_open).save(OUT + 'day.webp', quality=88)

# sun sprite: the disc and its ring of strokes
P = int(sr * 1.35)
sp = arr[scy - P:scy + P, scx - P:scx + P]
dm = np.hypot(*np.mgrid[-P:P, -P:P])
al = np.clip((sr * 0.97 - dm) / (sr * 0.12), 0, 1)
Image.fromarray(np.dstack([sp, (al * 255).astype(np.uint8)]), 'RGBA').resize((256, 256), Image.LANCZOS).save(OUT + 'sun.webp', quality=92)
print('sun centre (fraction):', scx / w2, scy / h2, 'sun radius (fraction of width):', sr / w2)

# day flow: the way each stroke runs, with its sign chosen so neighbours never oppose; sky and field move, the hills and the house barely
FW = 900
g = np.asarray(Image.fromarray(day_open).convert('L').resize((FW, round(FW * h2 / w2)), Image.LANCZOS), np.float32) / 255
g = ndi.gaussian_filter(g, 1.0)
gx, gy = ndi.sobel(g, axis=1) / 8, ndi.sobel(g, axis=0) / 8
J = [ndi.gaussian_filter(a_, 2.4) for a_ in (gx * gx, gy * gy, gx * gy)]
th = 0.5 * np.arctan2(2 * J[2], J[0] - J[1]) + np.pi / 2
vx, vy = np.cos(th), np.sin(th)
s = np.where(vx < 0, -1, 1)                                   # rightward
vx, vy = vx * s, vy * s
vx, vy = ndi.gaussian_filter(vx, 3), ndi.gaussian_filter(vy, 3)
n = np.hypot(vx, vy) + 1e-6; vx, vy = vx / n, vy / n
coh = np.clip(np.sqrt((J[0] - J[1]) ** 2 + 4 * J[2] ** 2) / (J[0] + J[1] + 1e-9) * 1.6, 0, 1)
speed = 0.35 + 0.65 * coh
rgb = np.dstack([vx * speed * 0.5 + 0.5, vy * speed * 0.5 + 0.5, np.ones_like(vx)])
Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(OUT + 'day-flow.png')
Image.fromarray(day_open).resize((1000, round(1000 * h2 / w2))).save(SCR + 'day_open_small.jpg')
Image.fromarray(night_open).crop((800, 0, 1672, 480)).save(SCR + 'night_open_crop.png')
