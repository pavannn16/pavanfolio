"""Studio portrait: the cut-out photograph on a quiet, lit ink-blue backdrop (same family as the night, none of its paint). -> public/art/pavan-studio.webp"""
import numpy as np
from PIL import Image
W, H = 1200, 1500
cut = Image.open('public/art/pavan-cut.webp').convert('RGBA')
s = 0.84 * W / cut.width
cut = cut.resize((round(cut.width * s), round(cut.height * s)), Image.LANCZOS)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
# a soft light behind the head, falling away to near-black at the edges
d = np.sqrt(((xx - W * 0.50) / (W * 0.62)) ** 2 + ((yy - H * 0.30) / (H * 0.60)) ** 2)
t = np.clip(1 - d, 0, 1) ** 1.6
lo = np.array([6, 9, 20], np.float32); hi = np.array([34, 50, 92], np.float32)
bg = lo + (hi - lo) * t[..., None]
rng = np.random.default_rng(7); bg += rng.normal(0, 1.1, (H, W, 1))          # a little grain so the gradient never bands
img = Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8)).convert('RGBA')
ox = (W - cut.width) // 2; oy = H - cut.height + round(0.04 * H)
# a faint cool rim of the backdrop's light on the suit's edge, so black cloth separates from the dark ground
a = np.asarray(cut.split()[3], np.float32) / 255
from scipy.ndimage import gaussian_filter
rim = np.clip(gaussian_filter(a, 3.0) - gaussian_filter(a, 0.8), 0, 1) * 0 + np.clip(a - gaussian_filter(a, 6.0), 0, 1)
layer = Image.new('RGBA', img.size, (0, 0, 0, 0)); layer.alpha_composite(cut, (ox, oy))
img.alpha_composite(layer)
img.convert('RGB').save('public/art/pavan-studio.webp', quality=92, method=6)
print(img.size)
