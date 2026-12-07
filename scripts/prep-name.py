"""Pen-stroke data for the written wordmark: glyph outlines (exact, from the two fonts) plus an ordered centre-line per glyph,
found by skeletonising a raster of the glyph. The page masks each filled glyph with the centre-line, drawn on with a thick round
pen, so every letter is revealed in the direction it would be written. Output: src/data/name-strokes.json"""
import json, math, os, tempfile
import numpy as np
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from PIL import Image, ImageDraw, ImageFont
from skimage.morphology import skeletonize
from skimage.measure import approximate_polygon

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F1 = ROOT + '/node_modules/@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff'
F2 = ROOT + '/node_modules/@fontsource/im-fell-english/files/im-fell-english-latin-400-italic.woff'
R = 800  # raster px per em

def load(path):
    f = TTFont(path); f.flavor = None
    tmp = tempfile.mktemp(suffix='.ttf'); f.save(tmp)
    return f, ImageFont.truetype(tmp, R)

def outline(font, ch, scale):
    gs = font.getGlyphSet(); name = font.getBestCmap()[ord(ch)]; upm = font['head'].unitsPerEm
    pen = SVGPathPen(gs)
    gs[name].draw(TransformPen(pen, (1 / upm, 0, 0, -1 / upm, 0, 0)))
    import re
    d = re.sub(r'(\d+\.\d{4})\d+', r'\1', pen.getCommands())
    return d, font['hmtx'][name][0] / upm

def neighbours(sk, y, x):
    out = []
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if (dy or dx) and 0 <= y + dy < sk.shape[0] and 0 <= x + dx < sk.shape[1] and sk[y + dy, x + dx]: out.append((y + dy, x + dx))
    return out

def trace(sk):
    """chains of skeleton pixels between endpoints/junctions (plus closed loops)"""
    deg = {}
    pts = list(zip(*np.nonzero(sk)))
    for p in pts: deg[p] = len(neighbours(sk, *p))
    nodes = {p for p, d in deg.items() if d != 2}
    seen = set(); chains = []
    def walk(start, nxt):
        chain = [start, nxt]; prev, cur = start, nxt
        while cur not in nodes:
            n = [q for q in neighbours(sk, *cur) if q != prev and q not in chain[-3:]]
            if not n: break
            prev, cur = cur, n[0]; chain.append(cur)
            if cur == start: break
        return chain
    for s in nodes:
        for n in neighbours(sk, *s):
            key = (s, n)
            if key in seen: continue
            c = walk(s, n); seen.add((c[-1], c[-2])); seen.add(key); chains.append(c)
    covered = {p for c in chains for p in c}
    for p in pts:                                     # pure loops (o, the bowl of a, ...)
        if p not in covered:
            n = neighbours(sk, *p)
            if n:
                c = walk(p, n[0]); chains.append(c); covered |= set(c)
    return chains

def centreline(font, pil, ch):
    W = int(R * 1.6); H = int(R * 1.8); ox, oy = int(R * 0.3), int(R * 1.2)
    img = Image.new('L', (W, H), 0)
    ImageDraw.Draw(img).text((ox, oy), ch, font=pil, fill=255, anchor='ls')
    bw = np.asarray(img) > 128
    sk = skeletonize(bw)
    chains = [c for c in trace(sk)]
    chains = [c for c in chains if len(c) > R * 0.045]      # drop spurs (serifs are covered by the pen width)
    # order: start at the top-left-most end, then always the nearest next chain, oriented to start near the pen
    def xy(c): return [(x, y) for y, x in c]
    chains = [xy(c) for c in chains]
    if not chains: return []
    cur = None; order = []
    rest = chains[:]
    while rest:
        if cur is None:
            best = min(((i, e) for i, c in enumerate(rest) for e in (0, -1)), key=lambda t: rest[t[0]][t[1]][1] * 1.0 + rest[t[0]][t[1]][0] * 0.35)
        else:
            best = min(((i, e) for i, c in enumerate(rest) for e in (0, -1)), key=lambda t: math.dist(rest[t[0]][t[1]], cur))
        i, e = best; c = rest.pop(i)
        if e == -1: c = c[::-1]
        order.append(c); cur = c[-1]
    out = []
    for c in order:
        poly = approximate_polygon(np.array(c, float), tolerance=2.2)
        out.append([((x - ox) / R, (y - oy) / R) for x, y in poly])
    return out

def glyphs(text, font, pil, scale, x0, tracking):
    res = []; x = x0
    for ch in text:
        d, adv = outline(font, ch, scale)
        strokes = centreline(font, pil, ch)
        res.append(dict(ch=ch, d=d, x=round(x, 4), s=scale, strokes=strokes))
        x += (adv + tracking) * scale
    return res, x

f1, p1 = load(F1); f2, p2 = load(F2)
g1, x1 = glyphs('pavan', f1, p1, 1.0, 0.0, -0.01)
g2, x2 = glyphs('chauhan', f2, p2, 1.2, x1 + 0.08, -0.005)
allg = g1 + g2
# pen: constant speed in em/s, short pause between letters, whole name in about 2.1 s
def plen(poly): return sum(math.dist(poly[i], poly[i + 1]) for i in range(len(poly) - 1))
total = sum(plen(s) * g['s'] for g in allg for s in g['strokes'])
speed = total / 2.05
t = 0.0; ymin, ymax = 9, -9
for g in allg:
    for s in g['strokes']:
        L = plen(s) * g['s']; dur = max(0.08, L / speed)
        s_d = 'M' + ' L'.join(f'{x:.4f} {y:.4f}' for x, y in s)
        g.setdefault('pen', []).append(dict(d=s_d, delay=round(t, 3), dur=round(dur, 3)))
        t += dur
    t += 0.045
    del g['strokes']
    g['sw'] = 0.17 if g['s'] == 1.0 else 0.13                # pen width in glyph em: wide enough to cover the thickest stem
    ymin = min(ymin, -0.80 * g['s']); ymax = max(ymax, 0.26 * g['s'])
k = 2.3 / t                                              # fit the whole name into 2.3 s
for g in allg:
    for pn in g['pen']: pn['delay'] = round(pn['delay'] * k, 3); pn['dur'] = round(pn['dur'] * k, 3)
t = 2.3
vb = [round(-0.04, 3), round(ymin, 3), round(x2 + 0.08, 3), round(ymax - ymin, 3)]
json.dump(dict(viewBox=vb, glyphs=allg, total=round(t, 2)), open(ROOT + '/src/data/name-strokes.json', 'w'), separators=(',', ':'))
print('written', len(allg), 'glyphs, total pen time', round(t, 2), 's, viewBox', vb)
