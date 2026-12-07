"""The card is a vaulted Gothic recess from a Victorian line engraving (a pointed arch in three orders opening onto a rib-vaulted chapel, c. 1840s wood engraving;
reference supplied by Pavan; the original plate could not be found at higher resolution, so the line work is upscaled and re-inked).
The engraving becomes cream ink on transparent (wall and ground fade out), the dense shading of the room is cleared so the project's image fills the recess,
and the thin rib-vault lines stay faintly over it.
Writes public/art/garden/gate-line.webp, gate-mask.png and src/data/gate.json (aspect + the opening box as fractions of the frame).
usage: python3 scripts/prep-gate.py <chapel.png (491x623 plate, stock band at the bottom is cropped off)>"""
import numpy as np, sys, json
from PIL import Image, ImageFilter
from scipy import ndimage as ndi
sm = lambda a, b, t: (lambda u: u * u * (3 - 2 * u))(np.clip((t - a) / (b - a), 0, 1))
im = Image.open(sys.argv[1]).convert('L'); W0, H0 = im.size
box = (int(0.04 * W0), int(0.025 * H0), int(0.96 * W0), int(0.915 * H0))
c = im.crop(box); SC = 3.0
c = c.resize((int(c.size[0] * SC), int(c.size[1] * SC)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=3, percent=140, threshold=2))
a = np.asarray(c, dtype=np.float32) / 255; h, w = a.shape
paper = np.percentile(a, 93)
ink = np.clip((paper - a) / (paper * 0.85), 0, 1)
alpha = np.clip(sm(0.10, 0.72, ink) * 1.05, 0, 1) ** 1.1 * 0.96
yy, xx = np.mgrid[0:h, 0:w]; fx = (xx / w * (box[2] - box[0]) + box[0]) / W0; fy = (yy / h * (box[3] - box[1]) + box[1]) / H0     # coordinates in the ORIGINAL plate
xl, xr, apy, spring, yb = 0.275, 0.725, 0.118, 0.405, 0.800
# a lancet from two circular arcs (in original-plate pixels): half-span a, rise to the apex; each arc's centre lies on the span line, offset d from the middle
a_ = (xr - xl) / 2 * W0; rise = (spring - apy) * H0; d_ = (rise ** 2 - a_ ** 2) / (2 * a_); R_ = a_ + d_
xc_ = (xl + xr) / 2 * W0; px_, py_ = fx * W0, fy * H0; sp_ = spring * H0
arc = np.where(px_ >= xc_, np.sqrt(np.clip(R_ ** 2 - (px_ - (xc_ - d_)) ** 2, 0, None)), np.sqrt(np.clip(R_ ** 2 - (px_ - (xc_ + d_)) ** 2, 0, None)))
op = (fx >= xl) & (fx <= xr) & ((py_ >= sp_ - arc) | (fy >= spring)) & (fy <= yb)
op_soft = ndi.gaussian_filter(op.astype(np.float32), 2.2)
ox, oy = np.nonzero(op.T)[0], np.nonzero(op.T)[1]
dens = ndi.uniform_filter(np.clip(alpha, 0, 1), 41)                                         # dense shading = the room's walls; thin lines = the vault ribs
glass = np.clip((dens - 0.22) / 0.25, 0, 1)
inner = ndi.gaussian_filter(ndi.binary_erosion(op, iterations=6).astype(np.float32), 2.0)
alpha = alpha * (1 - inner * np.where(fy > spring - 0.015, 0.985, 0.30 + 0.70 * glass))       # the room is gone (the image replaces it); only the vault ribs above the spring line stay, faintly
# the wall around the arch fades into the dark; the floor line and ground hatching dissolve
fade = sm(0, 0.10 * w, xx) * sm(0, 0.10 * w, w - 1 - xx) * sm(0, 0.10 * h, h - 1 - yy) * sm(0, 0.025 * h, yy)
alpha = alpha * fade
rgb = np.zeros((h, w, 3), np.uint8); rgb[...] = (238, 229, 205)
Image.fromarray(np.dstack([rgb, (alpha * 255).astype(np.uint8)]), 'RGBA').save('public/art/garden/gate-line.webp', quality=90, method=6)
Image.fromarray(np.dstack([np.full((h, w), 255, np.uint8)] * 3 + [(op_soft * 255).astype(np.uint8)]), 'RGBA').save('public/art/garden/gate-mask.png')
ys, xs = np.nonzero(op)
json.dump(dict(aspect=round(w / h, 4), x0=round(xs.min() / w, 4), x1=round(xs.max() / w, 4), y0=round(ys.min() / h, 4), y1=round(ys.max() / h, 4)), open('src/data/gate.json', 'w'))
bg = Image.new('RGBA', (w, h), (4, 6, 14, 255)); bg.paste((60, 80, 140, 255), mask=Image.fromarray((op_soft * 255).astype(np.uint8))); bg.alpha_composite(Image.fromarray(np.dstack([rgb, (alpha * 255).astype(np.uint8)]), 'RGBA'))
bg.convert('RGB').save('/tmp/gate_chk.png'); print(w, h, open('src/data/gate.json').read())
