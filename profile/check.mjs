// Checks every card: valid SVG that a browser image can show, with nothing GitHub would block.
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'cards');
const files = (await readdir(dir)).filter((f) => f.endsWith('.svg')).sort();
let failed = 0;

for (const f of files) {
  const svg = await readFile(path.join(dir, f), 'utf8');
  const problems = [];
  try {
    // librsvg refuses malformed XML, so a successful raster means the file parses.
    await sharp(Buffer.from(svg)).png().toBuffer();
  } catch (err) {
    problems.push(`does not parse: ${err.message.split('\n')[0]}`);
  }
  if (!svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')) problems.push('missing SVG namespace');
  if (/<script/i.test(svg)) problems.push('contains <script>');
  if (/\son[a-z]+\s*=/i.test(svg)) problems.push('contains an event handler attribute');
  if (/<foreignObject/i.test(svg)) problems.push('contains <foreignObject>');
  if (/:hover/.test(svg)) problems.push('uses :hover');
  const external = [...svg.matchAll(/(?:href|src)="(?!#|data:)([^"]+)"|url\((?!#|data:)([^)]+)\)/g)];
  if (external.length) problems.push(`loads outside files: ${external.map((m) => m[1] ?? m[2]).join(', ')}`);
  if (/<text/.test(svg) && !/@font-face\{font-family:'JBM'/.test(svg)) problems.push('text without the embedded font');
  if (!/prefers-reduced-motion/.test(svg)) problems.push('no reduced-motion rule');
  if (/ infinite/.test(svg)) problems.push('loops forever');
  if (!/<title/.test(svg)) problems.push('no <title>');
  const kb = Buffer.byteLength(svg) / 1024;
  if (kb > 1024) problems.push(`too large (${kb.toFixed(0)} KB)`);
  if (problems.length) {
    failed++;
    console.log(`FAIL ${f}\n  - ${problems.join('\n  - ')}`);
  } else console.log(`ok   ${f} (${kb.toFixed(1)} KB)`);
}

const readme = await readFile(path.join(dir, '..', '..', 'README.md'), 'utf8');
const imgs = [...readme.matchAll(/<img [^>]*>/g)].map((m) => m[0]);
const noAlt = imgs.filter((i) => !/alt="[^"]+"/.test(i));
if (noAlt.length) {
  failed++;
  console.log(`FAIL README.md: ${noAlt.length} image(s) without alt text`);
}
for (const m of readme.matchAll(/srcset="([^"]+)"|src="([^"]+)"/g)) {
  const rel = m[1] ?? m[2];
  if (!files.includes(path.basename(rel))) {
    failed++;
    console.log(`FAIL README.md points to a missing card: ${rel}`);
  }
}

console.log(failed ? `\n${failed} problem(s)` : `\nAll ${files.length} cards are valid. README has ${imgs.length} images, all with alt text.`);
process.exit(failed ? 1 : 0);
