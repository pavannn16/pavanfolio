"""Plants cut out of Van Gogh's Irises (1889) and Almond Blossom (1890), both public domain, for the Work section's garden.
For every segment: <name>.webp (colour + alpha, the painter's own outline) and <name>-g.png (R: growth time 0..1, how far each pixel is from
the plant's root measured ALONG the plant, with blossoms/flowers delayed so stems come first; G: flower flag).
usage: python3 scripts/prep-garden.py <dir containing irises.jpg and almond.jpg>"""
import numpy as np, sys, json, colorsys
from PIL import Image
from scipy import ndimage as ndi
from skimage.graph import MCP_Geometric
D = sys.argv[1]; OUT = 'public/art/garden/'
sm = lambda a, b, t: (lambda u: u * u * (3 - 2 * u))(np.clip((t - a) / (b - a), 0, 1))
def disk(r):
    y, x = np.ogrid[-r:r + 1, -r:r + 1]; return x * x + y * y <= r * r
def hsv(a):
    mx = a.max(-1); mn = a.min(-1); d = mx - mn + 1e-6; r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / np.maximum(mx, 1e-6), mx
META = {}
def make(src, name, box, kind, root, maxw=1100, minarea=900):
    im = Image.open(f'{D}/{src}.jpg').convert('RGB'); W, H = im.size
    c = im.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)))
    sc = maxw / c.size[0]; c = c.resize((maxw, int(c.size[1] * sc)), Image.LANCZOS)
    a = np.asarray(c, dtype=np.float32) / 255; h, s, v = hsv(ndi.gaussian_filter(a, (1.2, 1.2, 0)))
    if kind == 'iris':
        alpha = sm(118, 142, h) * (1 - sm(292, 312, h)) * sm(0.16, 0.26, s) * sm(0.10, 0.20, v)
        flower = (h > 205) | ((h > 130) & (v < 0.34))
    else:   # almond: everything that is not the turquoise sky
        sky = sm(0.08, 0.17, s) * sm(158, 172, h) * (1 - sm(216, 232, h)) * sm(0.36, 0.48, v)
        alpha = 1 - sky
        flower = (v > 0.74) & (s < 0.32) | ((h > 330) | (h < 20)) & (v > 0.6)
    m = alpha > 0.5
    if kind == 'almond': m = ndi.binary_opening(m, structure=disk(2))      # sky left between petals goes
    m = ndi.binary_closing(m, structure=disk(2)); m = ndi.binary_opening(m, structure=disk(1)); m = ndi.binary_fill_holes(m)
    # one plant only: pieces within ~12 px of each other belong together; everything else (stray blossoms, sky specks) goes
    merged = ndi.binary_dilation(m, structure=disk(1), iterations=12); ml, mn = ndi.label(merged)
    if mn: msz = ndi.sum(merged, ml, range(1, mn + 1)); m = m & (ml == 1 + int(np.argmax(msz)))
    m = ndi.binary_erosion(m, structure=disk(1)); m = ndi.binary_dilation(m, structure=disk(1))              # a pixel off the edge: no blue sky fringe
    lab, n = ndi.label(m); sz = ndi.sum(m, lab, range(1, n + 1)); keep = [i + 1 for i, q in enumerate(sz) if q > minarea]
    m = np.isin(lab, keep); lab, n = ndi.label(m)
    al = ndi.gaussian_filter(np.where(m, np.maximum(alpha, 0.0), 0.0).astype(np.float32), 0.9)
    al = np.clip((al - 0.35) * 1.8, 0, 1) * ndi.gaussian_filter(m.astype(np.float32), 0.7)
    # feather the cut edges of the crop so a plant that continues past it simply thins out
    hh, ww = m.shape; yy, xx = np.mgrid[0:hh, 0:ww]; e = 0.13
    fe = sm(0, e * ww, xx) * sm(0, e * ww, ww - 1 - xx) * sm(0, e * hh, yy) * sm(0, e * hh, hh - 1 - yy)
    keep_root = {'bottom': yy < hh - 1, 'tl': (xx > 0) | (yy > 0), 'br': (xx < ww - 1) | (yy < hh - 1), 'tr': (xx < ww - 1) | (yy > 0), 'bl': (xx > 0) | (yy < hh - 1)}.get(root, True)
    al = al * np.where(keep_root, fe, 1.0)
    # growth: geodesic distance from each plant's root, along the plant
    tx, ty = {'bottom': (ww / 2, hh), 'tl': (0, 0), 'br': (ww, hh), 'tr': (ww, 0), 'bl': (0, hh), 'left': (0, hh / 2), 'right': (ww, hh / 2)}[root]
    starts = []
    for k in range(1, n + 1):
        ys, xs = np.nonzero(lab == k); i = np.argmin((xs - tx) ** 2 + (ys - ty) ** 2 * (4.0 if root == 'bottom' else 1.0)); starts.append((ys[i], xs[i]))
    cost = np.where(m, 1.0, np.inf); mcp = MCP_Geometric(cost); dist, _ = mcp.find_costs(starts); dist[~np.isfinite(dist)] = 0
    g = dist / max(dist[m].max(), 1)
    fl = ndi.gaussian_filter((flower & m).astype(np.float32), 2.0)
    gt = np.where(fl > 0.5, 0.30 + 0.70 * g, 0.78 * g)                 # stems and leaves first, flowers after, on top of them
    gt = ndi.gaussian_filter(np.where(m, gt, gt[m].max() if m.any() else 1), 1.0)
    ys, xs = np.nonzero(al > 0.02); b = (max(0, xs.min() - 2), max(0, ys.min() - 2), min(ww, xs.max() + 3), min(hh, ys.max() + 3))
    rgba = np.dstack([a * 255, al[..., None] * 255]).astype(np.uint8)
    gmap = np.dstack([np.clip(gt, 0, 1) * 255, np.clip(fl, 0, 1) * 255, np.zeros_like(gt)]).astype(np.uint8)
    Image.fromarray(rgba, 'RGBA').crop(b).save(f'{OUT}{name}.webp', quality=88, method=6)
    Image.fromarray(gmap, 'RGB').crop(b).save(f'{OUT}{name}-g.png')
    META[name] = dict(w=int(b[2] - b[0]), h=int(b[3] - b[1]), root=root)
    bg = Image.new('RGBA', (b[2] - b[0], b[3] - b[1]), (4, 6, 14, 255)); bg.alpha_composite(Image.fromarray(rgba, 'RGBA').crop(b)); bg.convert('RGB').save(f'/tmp/g_{name}.png')
    print(name, META[name], 'components', n)
# irises: standing clusters rooted at the bottom edge
make('irises', 'iris-a', (0.60, 0.00, 1.00, 0.66), 'iris', 'bottom')
make('irises', 'iris-b', (0.00, 0.30, 0.46, 0.82), 'iris', 'bottom')
make('irises', 'iris-c', (0.36, 0.00, 0.76, 0.56), 'iris', 'bottom')
make('irises', 'iris-d', (0.52, 0.58, 1.00, 1.00), 'iris', 'bottom')
# almond blossom: whole branches that cross the crop's edge at their root
make('almond', 'almond-a', (0.00, 0.00, 0.30, 0.52), 'almond', 'tl')         # the long thin branch hanging from the top-left corner
make('almond', 'almond-b', (0.58, 0.40, 1.00, 0.80), 'almond', 'right')       # the blossoming twigs entering from the right edge
make('almond', 'almond-e', (0.40, 0.44, 0.80, 0.80), 'almond', 'bl')
make('almond', 'almond-f', (0.54, 0.60, 1.00, 0.92), 'almond', 'right')
make('almond', 'almond-c', (0.52, 0.00, 1.00, 0.34), 'almond', 'tr')         # the blossoming branch entering from the top-right
make('almond', 'almond-d', (0.00, 0.58, 0.44, 1.00), 'almond', 'bl')         # the branch entering from the left edge near the bottom
json.dump(META, open('src/data/garden.json', 'w'))
