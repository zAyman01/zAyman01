// Turns a photo into a 40x40 grid of shade levels (0 = darkest, 6 = brightest, null = background).
import sharp from 'sharp';
import { existsSync } from 'node:fs';

const N = 40;

export async function faceGrid(candidates, crop) {
  const src = candidates.find((p) => p && existsSync(p));
  if (!src) return { grid: silhouette(), source: null };

  let img = sharp(src).rotate();
  if (crop && Number.isFinite(crop.size)) {
    img = img.extract({ left: Math.round(crop.left), top: Math.round(crop.top), width: crop.size, height: crop.size });
  }
  // "attention" crops toward the most salient region (skin tones, contrast): usually the face.
  const { data } = await img
    .resize(N, N, { fit: 'cover', position: sharp.strategy.attention })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rgb = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  const lum = Array.from({ length: N * N }, (_, i) => {
    const [r, g, b] = rgb(i);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  });

  const bg = backgroundMask(rgb);
  const fg = lum.filter((_, i) => !bg[i]).sort((a, b) => a - b);
  const lo = fg[Math.floor(fg.length * 0.03)] ?? 0;
  const hi = fg[Math.floor(fg.length * 0.97)] ?? 255;
  const grid = lum.map((l, i) => {
    if (bg[i]) return null;
    const t = Math.max(0, Math.min(1, (l - lo) / Math.max(1, hi - lo)));
    return Math.min(6, Math.floor(t * 7));
  });
  return { grid, source: src };
}

// Flood fill from the border through pixels close to the border's median colour.
// Only used when the border is fairly even, i.e. a plain background.
function backgroundMask(rgb) {
  const border = [];
  for (let i = 0; i < N; i++) border.push(i, (N - 1) * N + i, i * N, i * N + N - 1);
  const cols = border.map(rgb);
  const med = [0, 1, 2].map((k) => cols.map((c) => c[k]).sort((a, b) => a - b)[cols.length >> 1]);
  const dist = (c) => Math.hypot(c[0] - med[0], c[1] - med[1], c[2] - med[2]);
  const even = cols.filter((c) => dist(c) < 40).length / cols.length;
  const mask = new Array(N * N).fill(false);
  if (even < 0.6) return mask;
  const stack = border.filter((i) => dist(rgb(i)) < 40);
  for (const i of stack) mask[i] = true;
  while (stack.length) {
    const i = stack.pop();
    const x = i % N;
    const y = (i / N) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx;
      if (!mask[j] && dist(rgb(j)) < 44) {
        mask[j] = true;
        stack.push(j);
      }
    }
  }
  return mask;
}

// Placeholder bust shown until profile/photo.jpg (or the fetched avatar) exists.
function silhouette() {
  const grid = [];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const hx = (x - 19.5) / 8.2;
      const hy = (y - 15) / 10;
      const head = hx * hx + hy * hy <= 1;
      const neck = Math.abs(x - 19.5) < 4 && y >= 23 && y < 29;
      const sx = (x - 19.5) / 17;
      const sy = (y - 41) / 13;
      const body = sx * sx + sy * sy <= 1 && y >= 28;
      if (!(head || neck || body)) {
        grid.push(null);
        continue;
      }
      // Light from the top left.
      const shade = head ? 6 - Math.min(5, Math.round(Math.hypot(x - 16, y - 10) / 3)) : neck ? 1 : 3 - Math.min(2, Math.round(Math.abs(x - 15) / 8));
      grid.push(Math.max(0, Math.min(6, shade)));
    }
  }
  return grid;
}
