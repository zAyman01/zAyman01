// Draws every card in light and dark into profile/cards/, then writes README.md.
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { makeTheme } from './lib/core.mjs';
import { loadData } from './lib/data.mjs';
import { faceGrid } from './lib/photo.mjs';
import { readme } from './lib/layout.mjs';
import * as cards from './lib/cards.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const outDir = path.join(here, 'cards');
const config = JSON.parse(await readFile(path.join(here, 'config.json'), 'utf8'));
const data = await loadData(here, config.username);
const face = await faceGrid(
  [config.photo && path.join(root, config.photo), path.join(here, 'data', 'avatar.png')],
  config.photoCrop,
);

console.log(`render: ${data.sample ? 'no fetched data, using SAMPLE data' : `data fetched ${data.fetchedAt}`}`);
console.log(`render: portrait from ${face.source ? path.relative(root, face.source) : 'built-in placeholder (add profile/photo.jpg)'}`);

await mkdir(outDir, { recursive: true });
for (const f of await readdir(outDir)) if (f.endsWith('.svg')) await rm(path.join(outDir, f));

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const written = [];

// Renders one card in both modes. Returns the README entry for it.
async function draw(file, fn, { width, href } = {}) {
  let alt = '';
  for (const mode of ['light', 'dark']) {
    const ctx = { config, data, face, mode, theme: makeTheme(config.theme[mode], mode) };
    const svg = await fn(ctx);
    if (!alt) alt = svg.match(/<desc[^>]*>([^<]*)<\/desc>/)[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    await writeFile(path.join(outDir, `${file}-${mode}.svg`), svg);
    written.push({ file: `${file}-${mode}.svg`, kb: (Buffer.byteLength(svg) / 1024).toFixed(1) });
  }
  return { file, width, href, alt };
}

const rows = [
  [await draw('header', cards.header, { width: '100%' })],
  [await draw('about', cards.about, { width: '100%' })],
  [await draw('stack', cards.stack, { width: '100%' })],
  [await draw('stats', cards.stats, { width: '49%' }), await draw('languages', cards.languages, { width: '49%' })],
  [await draw('streak', cards.streak, { width: '100%' })],
  [await draw('projects', cards.projectsHeading, { width: '100%' })],
];
const projects = [];
for (const [i, p] of config.projects.slice(0, 4).entries()) {
  projects.push(await draw(`project-${slug(p.name)}`, (ctx) => cards.project(ctx, p, i), { width: '49%', href: p.url }));
}
for (let i = 0; i < projects.length; i += 2) rows.push(projects.slice(i, i + 2));
const links = [];
for (const [i, l] of config.links.slice(0, 4).entries()) {
  links.push(await draw(`link-${slug(l.label)}`, (ctx) => cards.linkButton(ctx, l, i), { width: '23%', href: l.url }));
}
rows.push(links);
rows.push([await draw('footer', cards.footer, { width: '100%' })]);

await writeFile(path.join(root, 'README.md'), readme(rows, config));
await writeFile(path.join(here, 'cards', 'layout.json'), JSON.stringify(rows, null, 2) + '\n');

for (const w of written) console.log(`  ${w.file.padEnd(34)} ${w.kb.padStart(7)} KB`);
console.log(`render: wrote ${written.length} SVGs and README.md`);
