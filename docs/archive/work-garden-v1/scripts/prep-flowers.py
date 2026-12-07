"""Pavan's generated flower pieces (art-sources/exec-*.png, transparent, whole plants rooted at an edge of the file) -> sprites + growth maps.
Each file is cropped to its plant, scaled to 1100 px wide, written as public/art/garden/<name>.webp, plus <name>-g.png: R = growth time 0..1
(distance from the roots measured ALONG the plant, flowers delayed so stems and leaves come first), G = flower flag. Sizes go to src/data/garden.json.
Mapping (file mtime order): irises 0..3 (short wide clumps, then tall ones), almond 4..7 (branches from top-left / bottom-right). Roots: iris = the bottom edge, almond = the edge/corner the trunk leaves through."""
import numpy as np, glob, os, json
from PIL import Image
from scipy import ndimage as ndi
from skimage.graph import MCP_Geometric
sm = lambda a, b, t: (lambda u: u * u * (3 - 2 * u))(np.clip((t - a) / (b - a), 0, 1))
fs = sorted(glob.glob('art-sources/exec-*.png'), key=os.path.getmtime)
NAMES = {0: ('iris-a', 'bottom'), 1: ('iris-b', 'bottom'), 2: ('iris-c', 'bottom'), 3: ('iris-d', 'bottom'),     # a: wide clump, left   b: wide clump, right   c: tall, left   d: tall, right
         4: ('almond-a', 'tl'), 5: ('almond-b', 'br'), 6: ('almond-c', 'tl'), 7: ('almond-d', 'br')}
META = {}
def hsv(a):
    mx = a.max(-1); mn = a.min(-1); d = mx - mn + 1e-6; r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / np.maximum(mx, 1e-6), mx
for i, (name, root) in NAMES.items():
    im = Image.open(fs[i]).convert('RGBA'); a = np.asarray(im)
    al = a[..., 3]; ys, xs = np.nonzero(al > 8); b = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    im = im.crop(b); sc = 1100 / im.size[0]; im = im.resize((1100, max(2, int(im.size[1] * sc))), Image.LANCZOS)
    a = np.asarray(im); al = a[..., 3].astype(np.float32) / 255; rgb = a[..., :3].astype(np.float32) / 255; h, w = al.shape
    m = al > 0.12
    yy, xx = np.mgrid[0:h, 0:w]
    if root == 'bottom': src = m & (yy >= h - 6)
    elif root == 'tl': src = m & ((xx <= 6) | (yy <= 6)) & (xx + yy < 0.9 * max(w, h) * 0.7)
    else: src = m & ((xx >= w - 7) | (yy >= h - 7)) & ((w - xx) + (h - yy) < 0.9 * max(w, h) * 0.7)
    if not src.any(): src = m & (yy >= h - 6)
    cost = np.where(m, 1.0, np.inf); starts = list(zip(*np.nonzero(src)))[::3]
    dist, _ = MCP_Geometric(cost).find_costs(starts); dist[~np.isfinite(dist)] = 0
    g = dist / max(dist[m].max(), 1)
    hh, ss, vv = hsv(rgb)
    if name.startswith('iris'): flower = ((hh > 205) & (hh < 300) & (ss > 0.25)) | ((vv > 0.8) & (ss < 0.3))
    else: flower = ((vv > 0.78) & (ss < 0.35)) | (((hh > 330) | (hh < 22)) & (vv > 0.6) & (ss > 0.12))
    fl = ndi.gaussian_filter((flower & m).astype(np.float32), 2.0)
    gt = np.where(fl > 0.45, 0.32 + 0.68 * g, 0.74 * g); gt = ndi.gaussian_filter(np.where(m, gt, gt[m].max()), 1.0)
    im.save(f'public/art/garden/{name}.webp', quality=90, method=6)
    Image.fromarray(np.dstack([np.clip(gt, 0, 1) * 255, np.clip(fl, 0, 1) * 255, np.zeros_like(gt)]).astype(np.uint8), 'RGB').save(f'public/art/garden/{name}-g.png')
    META[name] = dict(w=int(w), h=int(h))
    print(name, os.path.basename(fs[i])[:13], (w, h), root)
old = json.load(open('src/data/garden.json')); old.update(META); json.dump(old, open('src/data/garden.json', 'w'))
