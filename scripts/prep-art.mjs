// Exports the painting textures from the public-domain scan (src/assets/art/starry-night-src.jpg, Wikimedia Commons, 3840 px).
//   starry-night.webp     1600 px: loaded first, so the hero paints fast
//   starry-night-hd.webp  2560 px: swapped in after first paint (skipped on touch / data-saver)
import sharp from 'sharp'
const src = 'src/assets/art/starry-night-src.jpg'
await sharp(src).resize({ width: 1600, kernel: 'lanczos3' }).webp({ quality: 76, effort: 6 }).toFile('public/art/starry-night.webp')
await sharp(src).resize({ width: 2560, kernel: 'lanczos3' }).webp({ quality: 80, effort: 6, smartSubsample: false }).toFile('public/art/starry-night-hd.webp')
console.log('done')
