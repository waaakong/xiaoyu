import sharp from 'sharp';

// Camera silhouette from the 4.2.0.53 toolbar. Antialiased edges are ignored.
const glyph = [
  '...................',
  '.......######......',
  '......?######?.....',
  '....?##########?...',
  '..################.',
  '..################.',
  '..######?...######.',
  '..#####?....?#####.',
  '..#####......#####.',
  '.?#####......#####.',
  '.?#####?....?#####.',
  '..######?..?######.',
  '..################.',
  '..################.',
  '..################.',
  '...................',
];
const outline = [
  '...................',
  '.......??###?......',
  '......#?....?#.....',
  '...????......????..',
  '..#???........??##.',
  '..#......??......#.',
  '.?#....?####?....#?',
  '.?#....#?..?#....#?',
  '.?#....#....#....#?',
  '.?#....#....#....#?',
  '.?#....??..??....#?',
  '.?#.....????.....#?',
  '.??..............??',
  '.?#.?..?....?..?.#?',
  '..################.',
  '...................',
];

function scoreAt(data, stride, left, top, mask, minimumBrightness) {
  let bright = 0;
  let dark = 0;
  let squares = 0;
  for (const offset of mask.bright) {
    const value = data[top * stride + left + offset];
    bright += value;
    squares += value * value;
  }
  for (const offset of mask.dark) {
    const value = data[top * stride + left + offset];
    dark += value;
    squares += value * value;
  }
  const contrast = bright / mask.bright.length - dark / mask.dark.length;
  if (contrast < 20 || bright / mask.bright.length < minimumBrightness) return 0;
  const count = mask.bright.length + mask.dark.length;
  const variance = squares - (bright + dark) ** 2 / count;
  return contrast * Math.sqrt(mask.bright.length * mask.dark.length / (count * variance));
}

// Input is a toolbar crop, not a full window. Output is a read-only candidate.
export async function findMomentsCamera(image) {
  const {data, info} = await sharp(image, {limitInputPixels: 320 * 90})
    .flatten().greyscale().raw().toBuffer({resolveWithObject: true});
  if (info.width > 320 || info.height > 90) return null;
  const candidates = [];
  for (const [template, minimumBrightness] of [[glyph, 215], [outline, 112]]) {
    for (let width = 14; width <= 25; width++) {
      const height = Math.round(width * template.length / template[0].length);
      const mask = {bright: [], dark: []};
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const pixel = template[Math.floor((y + 0.5) * template.length / height)]
            [Math.floor((x + 0.5) * template[0].length / width)];
          if (pixel === '#') mask.bright.push(y * info.width + x);
          if (pixel === '.') mask.dark.push(y * info.width + x);
        }
      }
      for (let top = 0; top <= info.height - height; top++) {
        for (let left = 0; left <= info.width - width; left++) {
          const score = scoreAt(data, info.width, left, top, mask, minimumBrightness);
          if (score >= 0.77) candidates.push({x: left + width / 2, y: top + height / 2, score});
        }
      }
    }
  }
  candidates.sort((first, second) => second.score - first.score);
  const best = candidates[0];
  if (!best || best.score < 0.82) return null;
  const ambiguous = candidates.some(candidate =>
    Math.hypot(candidate.x - best.x, candidate.y - best.y) > 8 && candidate.score > best.score - 0.08);
  return ambiguous ? null : best;
}
