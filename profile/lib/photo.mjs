// Reads the 64x64 portrait: one hex colour per cell, null where the picture is transparent.
import sharp from 'sharp';

export async function loadPortrait(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cells = Array.from({ length: info.width * info.height }, (_, i) => {
    const [r, g, b, a] = data.subarray(i * 4, i * 4 + 4);
    return a < 128 ? null : '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  });
  return { cells, size: info.width };
}
