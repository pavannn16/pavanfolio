"""Round, soft-edged, irregular patches of the artworks used as plates in the Work section (natural colours, no grading).
usage: python3 scripts/prep-work.py <dir with cajal.jpg hands.jpg bird.jpg melencolia.jpg sower.jpg>"""
import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
D = sys.argv[1]; OUT = 'public/art/work/'
sm = lambda a, b, t: (lambda u: u * u * (3 - 2 * u))(np.clip((t - a) / (b - a), 0, 1))
N = 900
yy, xx = np.mgrid[0:N, 0:N]; x = (xx - N / 2) / (N / 2); y = (yy - N / 2) / (N / 2); rr = np.hypot(x, y); th = np.arctan2(y, x)
def patch(src, cx, cy, size, name, seed, inner=0.52):
    im = Image.open(f'{D}/{src}.jpg').convert('RGB'); W, H = im.size
    s = int(size * W); X = int(cx * W - s / 2); Y = int(cy * H - s / 2); X = max(0, min(W - s, X)); Y = max(0, min(H - s, Y))
    a = np.asarray(im.crop((X, Y, X + s, Y + s)).resize((N, N), Image.LANCZOS), dtype=np.float32) / 255
    rg = np.random.default_rng(seed); ph = rg.uniform(0, 6.28, 4)
    warp = sum(q * np.sin((i + 2) * th + p) for i, (q, p) in enumerate(zip((0.05, 0.035, 0.022, 0.014), ph)))
    f = ndi.gaussian_filter(rg.standard_normal((N, N)), 30); f /= f.std()
    al = 1 - sm(inner, 0.99, rr * (1 + warp + 0.04 * f))
    Image.fromarray(np.dstack([a * 255, al[..., None] * 255]).astype(np.uint8), 'RGBA').save(f'{OUT}{name}.webp', quality=86, method=6)
    print(name, 'ok')
patch('cajal', 0.33, 0.37, 0.52, 'tmdf', 1)          # Cajal, nerve cells of the brain
patch('melencolia', 0.50, 0.30, 0.86, 'smq', 2)       # Dürer, Melencolia I: the magic square, the polyhedron, the measuring instruments
patch('hands', 0.43, 0.43, 0.84, 'asl', 3)            # Dürer, Study of praying hands (blue paper, white heightening)
patch('sower', 0.50, 0.46, 0.98, 'emblem-work', 7, inner=0.58)    # section identity: Van Gogh, The Sower (after Millet): work as sowing
patch('bird', 0.50, 0.435, 0.52, 'bio', 4)            # Audubon, Hermit Thrush
