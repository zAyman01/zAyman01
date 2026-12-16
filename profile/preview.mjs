// Builds a local preview of the README in light and dark at GitHub's README width, and serves it.
// node profile/preview.mjs          -> writes profile/data/preview/ and serves it on http://localhost:4173
// node profile/preview.mjs --build  -> only writes the files
import { readFile, writeFile, mkdir, readdir, copyFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { cardsHtml } from './lib/layout.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'data', 'preview');
const rows = JSON.parse(await readFile(path.join(here, 'cards', 'layout.json'), 'utf8'));

await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, 'cards'), { recursive: true });
for (const f of await readdir(path.join(here, 'cards'))) {
  if (f.endsWith('.svg')) await copyFile(path.join(here, 'cards', f), path.join(out, 'cards', f));
}

const column = (mode) => `
  <section class="${mode}">
    <h2>${mode === 'dark' ? 'Dark' : 'Light'} mode</h2>
    <div class="readme">
${cardsHtml(rows, { base: 'cards', mode })}
    </div>
  </section>`;

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Profile cards preview</title>
<meta name="claude:search" content="A preview of animated SVG cards for a GitHub profile README, shown side by side in light and dark mode at the README width. Cards are built from small squares like a contribution graph.">
<style>
  body { margin: 0; font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; background: #888; }
  header { padding: 16px 24px; background: #1f2328; color: #fff; }
  header p { margin: 4px 0 0; color: #c9d1d9; }
  main { display: flex; flex-wrap: wrap; gap: 24px; justify-content: center; padding: 24px; }
  section { border-radius: 6px; padding: 16px 0; }
  section h2 { font-size: 14px; margin: 0 24px 12px; font-weight: 600; }
  /* GitHub's profile README column is about 830px wide with 24px padding. */
  .readme { width: 830px; max-width: calc(100vw - 48px); box-sizing: border-box; padding: 0 24px; text-align: center; }
  .readme p { margin: 0 0 12px; }
  .readme details { text-align: left; white-space: pre-wrap; margin-bottom: 8px; }
  .readme img { max-width: 100%; vertical-align: middle; }
  .light { background: #ffffff; color: #1f2328; border: 1px solid #d1d9e0; }
  .dark { background: #0d1117; color: #f0f6fc; border: 1px solid #3d444d; }
</style>
</head>
<body>
<header>
  <strong>Profile cards preview</strong>
  <p>Each column is 830px wide, like the README box on a GitHub profile.</p>
</header>
<main>${column('light')}${column('dark')}
</main>
</body>
</html>
`;
await writeFile(path.join(out, 'index.html'), html);
console.log(`preview: wrote ${path.relative(path.join(here, '..'), out)}/index.html`);

if (!process.argv.includes('--build')) {
  const port = Number(process.env.PORT ?? 4173);
  const types = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml' };
  createServer(async (req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.join(out, path.normalize(rel));
    if (!file.startsWith(out)) return res.writeHead(403).end();
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  }).listen(port, () => console.log(`preview: http://localhost:${port}/`));
}
