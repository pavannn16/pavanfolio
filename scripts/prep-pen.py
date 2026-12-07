"""Pen-stroke data for words written on the page (same method as prep-name.py, which does the wordmark): exact glyph outlines plus an ordered
centre-line for each glyph. The page masks every filled glyph with its centre-line, drawn on by a thick round pen.
Outputs: src/data/word-strokes.json (the hero's changing last word, IM Fell English italic) and src/data/title-strokes.json (section titles, Baskervville italic)."""
import json, math, os, sys
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'prep-name.py')).read().split('f1, p1 = load')[0]
exec(src)   # the helpers: load, outline, centreline, glyphs, ROOT, R

FW = ROOT + '/node_modules/@fontsource/im-fell-english/files/im-fell-english-latin-400-italic.woff'
FT = ROOT + '/node_modules/@fontsource-variable/baskervville/files/baskervville-latin-wght-italic.woff2'

from scipy import ndimage
def dots(font, pil, ch, strokes):
    """pieces of the glyph the centre-lines never touch (the dot of an i, a full stop): one short stroke through each, written last"""
    W = int(R * 1.6); H = int(R * 1.8); ox, oy = int(R * 0.3), int(R * 1.2)
    img = Image.new('L', (W, H), 0); ImageDraw.Draw(img).text((ox, oy), ch, font=pil, fill=255, anchor='ls')
    lab, n = ndimage.label(np.asarray(img) > 128)
    hit = set()
    for s in strokes:
        for x, y in s:
            px, py = int(round(x * R + ox)), int(round(y * R + oy))
            if 0 <= py < H and 0 <= px < W and lab[py, px]: hit.add(lab[py, px])
    out = []
    for k in range(1, n + 1):
        if k in hit: continue
        ys, xs = np.nonzero(lab == k)
        if len(xs) < 20: continue
        cx, cy, w = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2, xs.max() - xs.min()
        out.append([((cx - w * 0.22 - ox) / R, (cy - oy) / R), ((cx + w * 0.22 - ox) / R, (cy - oy) / R)])
    return out

def plen(poly): return sum(math.dist(poly[i], poly[i + 1]) for i in range(len(poly) - 1))

def write(text, font, pil, tracking, sw, per_letter=0.9, ripple=0.06, ymin=-0.86, ymax=0.28):
    gl, x_end = glyphs(text, font, pil, 1.0, 0.0, tracking)
    out = []
    for i, g in enumerate(gl):
        strokes = g.pop('strokes')
        strokes = strokes + dots(font, pil, g['ch'], strokes)
        if not strokes: continue
        total = sum(plen(s) for s in strokes) or 1
        t = i * ripple; pen = []
        for s in strokes:
            dur = per_letter * plen(s) / total
            pen.append(dict(d='M' + ' L'.join(f'{x:.4f} {y:.4f}' for x, y in s), delay=round(t, 3), dur=round(max(dur, 0.04), 3)))
            t += dur
        g['pen'] = pen; g['sw'] = sw
        out.append(g)
    return dict(text=text, viewBox=[-0.04, ymin, round(x_end + 0.08, 3), round(ymax - ymin, 3)], glyphs=out, total=round(per_letter + ripple * len(gl), 2))

fw, pw = load(FW)
words = [write(w + '.', fw, pw, -0.01, 0.13) for w in ['matter', 'ship', 'scale', 'help', 'count']]
json.dump(dict(words=words), open(ROOT + '/src/data/word-strokes.json', 'w'), separators=(',', ':'))
print('words', [(w['text'], w['viewBox'][2]) for w in words])

ft, pt = load(FT)
titles = {t: write(t, ft, pt, -0.04, 0.115, per_letter=1.1, ripple=0.09, ymin=-0.9, ymax=0.3) for t in ['About', 'Work', 'Experience', 'Research', 'Skills', 'Contact']}
json.dump(dict(titles=titles), open(ROOT + '/src/data/title-strokes.json', 'w'), separators=(',', ':'))
print('titles', [(k, v['viewBox'][2]) for k, v in titles.items()])
