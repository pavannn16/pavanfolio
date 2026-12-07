# Image prompt: two swallows for the intro

Generate TWO separate images (one bird each), same style, then drop them in as
`public/art/bird-1.png` and `public/art/bird-2.png`.

## Prompt (use for each image; change only the POSE line)

> A single barn swallow in flight, fine graphite and ink engraving, detailed individual feathers with delicate cross-hatching, long forked tail streamers, elegant natural anatomy, in the style of a 19th-century ornithological plate crossed with a tattoo-flash sketch. **Cream-white line work on a pure solid black background (#000000).** Centred, the whole bird fully visible with about 10% empty margin on every side: both wingtips and both tail streamers entirely inside the frame. Isolated: nothing else in the image. Crisp high-contrast lines, no colour, no gradients, no glow.
>
> POSE (bird 1): flying up and to the LEFT, wings raised high in a V, head turned to the left, three-quarter view from slightly below, tail streamers trailing down and to the right.
> POSE (bird 2): flying up and to the RIGHT, banking in a curve, wings swept back and half-lowered, head pointing up-right, tail streamers trailing down-left. A different pose from bird 1, not a mirror image.

**Negative prompt:** no paper texture, no signature, no watermark, no text, no frame, no shadow, no second bird, no tangled or overlapping tails, no motion blur, no cropped wings or tails, no colour, no grey wash.

## Technical
- Square, at least 2048 x 2048 px, PNG.
- Pure black background, so the black can be removed cleanly. If your tool can output a transparent PNG, that is even better.
- Keep line weight and scale similar in both images.

## Tool tips
- Midjourney: add `--ar 1:1 --style raw --no paper, signature, text, shadow, colour`.
- ChatGPT / DALL-E / Firefly / Ideogram: paste the prompt and the negative line, ask for "pure black background".
- Optional extras if you want the wings to beat: the same bird again with the wings DOWN (bird-1-down.png, bird-2-down.png), same framing.
