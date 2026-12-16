// Draws every card in light and dark into profile/cards/, then writes README.md.
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { makeTheme } from './lib/core.mjs';
import { loadData } from './lib/data.mjs';
import { readme } from './lib/layout.mjs';
import * as cards from './lib/cards.mjs';
import { download, header } from './lib/scene.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const outDir = path.join(here, 'cards');
const config = JSON.parse(await readFile(path.join(here, 'config.json'), 'utf8'));
const data = await loadData(here);
console.log(`render: data fetched ${data.fetchedAt}`);

await mkdir(outDir, { recursive: true });
for (const f of await readdir(outDir)) if (f.endsWith('.svg')) await rm(path.join(outDir, f));

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const written = [];

// Renders one card in both modes. Returns the README entry for it.
async function draw(file, fn, { width, href } = {}) {
  let alt = '';
  for (const mode of ['light', 'dark']) {
    const ctx = { config, data, mode, theme: makeTheme(config.theme[mode], mode) };
    const svg = await fn(ctx);
    if (!alt) alt = svg.match(/<desc[^>]*>([^<]*)<\/desc>/)[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    await writeFile(path.join(outDir, `${file}-${mode}.svg`), svg);
    written.push({ file: `${file}-${mode}.svg`, kb: (Buffer.byteLength(svg) / 1024).toFixed(1) });
  }
  return { file, width, href, alt };
}

const full = { width: '100%' };
const half = { width: '49%' };
const heading = (file, note) => draw(file, (ctx) => cards.heading(ctx, file, `~/${file}`, note), full);
const buttons = (prefix, items, width, svgWidth) =>
  Promise.all(items.map((l) => draw(`${prefix}-${slug(l.label)}`, (ctx) => cards.button(ctx, l, svgWidth), { width, href: l.url })));

const projects = await Promise.all(
  config.projects.map((p) =>
    draw(`project-${slug(p.name)}`, (ctx) => cards.project(ctx, p), { ...half, href: `https://github.com/${config.username}/${p.name}` }),
  ),
);
const projectRows = [];
for (let i = 0; i < projects.length; i += 2) projectRows.push(projects.slice(i, i + 2));

const rows = [
  [await draw('header', header, full)],
  [await draw('about', cards.about, full)],
  [await draw('contributions', cards.contributions, full)],
  [await draw('log', cards.log, full)],
  [await heading('projects', 'commit counts are mine, not the whole team')],
  ...projectRows,
  [{ ...(await draw('download', download, full)), href: `https://github.com/${config.username}/odm` }],
  [await heading('live', 'deployed and open to try')],
  await buttons('demo', config.demos, '24%', 310),
  [await heading('break-it-fix-it', 'bugs from my vuln-project, open one to see the fix')],
  { markdown: (await readFile(path.join(here, 'security.md'), 'utf8')).trim() },
  [await draw('rhythm', cards.rhythmCard, half), await draw('languages', cards.languages, half)],
  [await draw('timeline', cards.timeline, full)],
  [await draw('stack', cards.stack, full)],
  [await heading('contact', 'numbers come from the GitHub API, rebuilt daily')],
  await buttons('link', config.links, '32%', 415),
];

await writeFile(path.join(root, 'README.md'), readme(rows, config));
await writeFile(path.join(here, 'cards', 'layout.json'), JSON.stringify(rows, null, 2) + '\n');

for (const w of written) console.log(`  ${w.file.padEnd(34)} ${w.kb.padStart(7)} KB`);
console.log(`render: wrote ${written.length} SVGs and README.md`);
