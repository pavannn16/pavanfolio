# Living paintings: how the hero was made (reuse for other sections)

The hero is Van Gogh's *Starry Night* (public domain), full-bleed, animated so the sky strokes flow along themselves.
The user called the final result "kinda perfect". Reuse this recipe for other artworks (Van Gogh plates, gothic engravings).

## Files
- `src/scripts/starfield.ts`: WebGL2 renderer (one fullscreen triangle, no libraries). Shader + loader + loop.
- `scripts/prep-flow.py`: builds `public/art/starry-flow.png` (R,G = stroke direction × speed, B = motion mask).
- `scripts/prep-art.mjs` (sharp): crops/resizes the source into `starry-night.webp` (1600 px, fast) and `starry-night-hd.webp` (2560 px, swapped in after first paint).
- `src/pages/index.astro`: hero markup. DOM text stays crisp and untouched; the canvas sits behind it.

## The recipe
1. **Texture**: real colours, no grading beyond `pow(col, 1.06) * 0.94`, a vignette and a soft glow bump on stars. Do not boost saturation/contrast ("too much"), do not add haze.
2. **Flow map** (`prep-flow.py`):
   - Structure tensor of the painting's luminance gives each stroke's axis. *Coarsen orientation as a tensor, never as a vector* (axes have no sign; averaging vectors cancels them).
   - The sign comes from a smooth tensor (scale of a swirl arm), grown outward from seeds on the big swirls, which are given prescribed opposite senses (counter-rotating pair). Fine detail is deliberately dropped: the displacement field must be smooth over a stroke.
   - Speed is slowed (`exp(-14·|∇direction|)`) where flows merge/collide, so collisions read as natural meeting lines.
3. **Motion mask** (B channel): sky only. Land by a hand-read horizon polyline; the cypress as the connected dark mass holding its base (dilated); star/moon discs by hand-listed centres/radii. Speed ramps to zero over about 24 px (900 px scale) toward anything still. The ramp must be at least as long as the slide, or flowing sky drags still pixels in as smears. Only the star discs are frozen; the clouds around them flow.
4. **Shader**: two-phase flow-map advection. Sample the painting twice, dragged along the flow by phases half a cycle apart, hand over with `0.5 + 0.5·cos(2π p0)`. Phase = `t/cycle + 0.35·(uv.x + uv.y)` (one travelling wave, no global pulse). Constants: slide length `0.03` (texture-height units), cycle `4.2 s`.
5. **Copy over the art**: DOM text untouched. Behind it a soft colour-field glaze (ink-blue to teal gradient, deepest left, brushwork roughens its edge), never a black blob.
6. **Perf**: adaptive pixel budget (drops 22% after sustained long frames), paused off-screen/hidden, one still frame under reduced motion, DPR capped at 2, HD texture skipped on touch / data-saver.

## What was tried and rejected (do not repeat)
- Oscillating (sin) swirl rotation: reads as forward-and-reverse.
- Procedural stars / shader-made sky: "imitation". Use the real artwork.
- Colour-mapping the painting to sapphire/emerald or shifting tone over time: user wants the painting's real colours.
- Overlay effects (travelling light ripples / LIC brightness bands): "something that doesn't belong". The painting itself must move.
- Per-stroke fine direction fields and large slides: shear the strokes (strain limit: a smooth warp that visibly moves paint also stretches it). Keep the field smooth and the slide short.
- Stroke-sized dissolve between the two copies, patch-random phase: reads as random shimmer.
- Per-ring rigid rotations with independent resets: glitchy pops. Stars must not rotate.
- Pointer swirl and strokes parting around the text: bent the painting; removed.

## Gotchas hit while building
- GLSL: `pow` of a negative base is undefined; `smoothstep` with reversed edges is undefined.
- Editing shader strings: `void main() {` also matches the vertex shader; replace by a longer unique anchor.
- A hidden browser pane pauses `requestAnimationFrame`; render once on load, and expose `window.__sky.draw(t)` in dev to inspect any frame.
- Screenshot at a forced viewport can squeeze the page; judge layout at the pane's natural size.

## Doing it for another image
Need per image: the source scan, a `STARS`-style list of things that must stay still (and a horizon/land mask), seed centres + senses for the dominant swirls, then run `prep-flow.py` (parameterise the paths/lists), tune `FLOW.length` / `FLOW.cycle`, and check four frames at 0.7 s steps plus mask overlay before showing it.


## Intro (current): bloom
Spark -> sun (true circle) + name + two Fra Angelico angels at opposite corners (public/art/intro) + the painting's moon patch (uMoon, tangent to the right edge). Reveal grows from the great swirl and the moon: ground (painting luma in ultramarine), block-in (mip 1.8), detail with a focus pull (bias up to 2.6); edge noise only 0.16 so it stays clean. Dev: /?hold then `await __intro.stage(t, bloom)`.
