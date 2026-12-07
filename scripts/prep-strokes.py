"""
Stroke-aligned noise for the intro's brush edge.
Line integral convolution of white noise along each brush stroke's own direction: the result is a field of short dashes that run
exactly along the painter's strokes. The reveal threshold uses it, so the edge of the painted-in area breaks into strokes,
not blobs. R = short dashes (one stroke), G = long runs (a sweep of several). Values are rank-equalised to 0..1.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.stats import rankdata

d = np.load('scripts/.flow-cache.npz')
W, H = 768, 432
rs = lambda a: ndi.zoom(a, (H / a.shape[0], W / a.shape[1]), order=1)
Vx, Vy = rs(d['Fx']), rs(d['Fy'])
n = np.hypot(Vx, Vy) + 1e-6
Vx, Vy = Vx / n, Vy / n
rng = np.random.default_rng(11)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
samp = lambda a, X, Y: ndi.map_coordinates(a, [Y, X], order=1, mode='nearest')

def lic(noise, sigma, steps):
    acc = np.zeros((H, W), np.float32); wsum = np.zeros((H, W), np.float32)
    for direction in (+1, -1):
        X, Y = xx.copy(), yy.copy(); px, py = Vx.copy(), Vy.copy()
        for k in range(0 if direction > 0 else 1, steps + 1):
            if k > 0:
                vx, vy = samp(Vx, X, Y), samp(Vy, X, Y)
                flip = (vx * px + vy * py) < 0
                vx, vy = np.where(flip, -vx, vx), np.where(flip, -vy, vy)
                px, py = vx, vy
                X = X + direction * vx; Y = Y + direction * vy
            w = np.exp(-0.5 * (k / sigma) ** 2)
            acc += samp(noise, X, Y) * w; wsum += w
    return acc / wsum

def field(blur, sigma, steps):
    nz = ndi.gaussian_filter(rng.standard_normal((H, W)).astype(np.float32), blur)
    v = lic(nz, sigma, steps)
    return (rankdata(v.ravel()).reshape(H, W) / v.size).astype(np.float32)

R = field(1.7, 6.0, 16)       # dashes the length of a stroke
G = field(2.6, 16.0, 36)      # long runs along the swirl arms
out = np.stack([R, G, np.full_like(R, 0.5)], -1)
Image.fromarray((out * 255).astype(np.uint8)).save('public/art/starry-strokes.png', optimize=True)
print('wrote public/art/starry-strokes.png')
