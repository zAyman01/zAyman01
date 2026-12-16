// Shared building blocks for every card: the SVG frame, embedded font, and build animations.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);
const fontFiles = {
  400: require.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'),
  700: require.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2'),
};
const fontCache = {};
async function fontBuffer(weight) {
  fontCache[weight] ??= await readFile(fontFiles[weight]);
  return fontCache[weight];
}

export const FONT = "'JBM', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
export const CHAR_W = 0.6; // JetBrains Mono advance width, in em

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const r2 = (n) => Math.round(n * 100) / 100;

export function textWidth(str, size) {
  return [...String(str)].length * size * CHAR_W;
}

export function truncate(str, maxChars) {
  const chars = [...String(str)];
  return chars.length <= maxChars ? str : chars.slice(0, Math.max(1, maxChars - 3)).join('').trimEnd() + '...';
}

export function wrap(str, maxChars, maxLines = Infinity) {
  const words = String(str).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    if (!line) line = w;
    else if ((line + ' ' + w).length <= maxChars) line += ' ' + w;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = truncate(kept[maxLines - 1] + ' ' + lines[maxLines].split(' ')[0], maxChars);
    if (!kept[maxLines - 1].endsWith('...')) kept[maxLines - 1] = truncate(kept[maxLines - 1] + '...', maxChars);
    return kept;
  }
  return lines;
}

// Keyframe kinds: from the state before the build to the finished state. Cards build once and stay.
const KINDS = {
  pop: { sec: 0.45, frames: '0%{opacity:0;transform:scale(.2)}65%{opacity:1;transform:scale(1.18)}100%{opacity:1;transform:scale(1)}' },
  fade: { sec: 0.5, frames: '0%{opacity:0}100%{opacity:1}' },
  rise: { sec: 0.55, frames: '0%{opacity:0;transform:translateY(12px)}100%{opacity:1;transform:translateY(0)}' },
};

export class Card {
  constructor({ width, height, mode, theme, id }) {
    Object.assign(this, { width, height, mode, theme, id });
    this.chars = { 400: new Set(), 700: new Set() };
    this.frames = new Map();
    this.classes = new Map();
  }

  // Returns a class attribute that plays one build animation after `start` seconds.
  anim(kind, start) {
    const { sec, frames } = KINDS[kind];
    this.frames.set(kind, `@keyframes ${kind}{${frames}}`);
    return this.cls(`${kind} ${sec}s cubic-bezier(.2,.7,.3,1) ${r2(start)}s backwards`);
  }

  // Returns a class attribute for ambient motion that never stops. `delay` may be negative to start part-way.
  loop(name, frames, sec, delay) {
    this.frames.set(name, `@keyframes ${name}{${frames}}`);
    return this.cls(`${name} ${r2(sec)}s ${name.startsWith('sail') ? 'linear' : 'ease-in-out'} ${r2(delay)}s infinite backwards`);
  }

  // Animations are shared through short class names to keep files small.
  cls(animation) {
    if (!this.classes.has(animation)) this.classes.set(animation, `k${this.classes.size.toString(36)}`);
    return `class="a ${this.classes.get(animation)}"`;
  }

  text(x, y, str, { size = 16, weight = 400, fill, anchor, attrs = '', ls } = {}) {
    const s = String(str);
    for (const ch of s) this.chars[weight >= 600 ? 700 : 400].add(ch);
    const a = anchor ? ` text-anchor="${anchor}"` : '';
    const l = ls ? ` letter-spacing="${ls}"` : '';
    const w = weight >= 600 ? ' font-weight="700"' : '';
    return `<text x="${r2(x)}" y="${r2(y)}" font-size="${size}"${w} fill="${fill ?? this.theme.text}"${a}${l} ${attrs}>${esc(s)}</text>`;
  }

  // The title row every card shares: a small accent square, a ~/path label and a muted note.
  titleRow(title, note = '', { y = 56, x = 40 } = {}) {
    const t = this.theme;
    let out = `<rect x="${x}" y="${y - 17}" width="16" height="16" rx="3" fill="${t.accent}" ${this.anim('pop', 0)}/>`;
    out += this.text(x + 30, y, title, { size: 24, weight: 700 });
    if (note) out += this.text(this.width - x, y, note, { size: 18, fill: t.muted, anchor: 'end' });
    return out;
  }

  async render(body, { title, desc }) {
    const t = this.theme;
    const faces = [];
    for (const weight of [400, 700]) {
      const chars = [...this.chars[weight]].join('');
      if (!chars) continue;
      const sub = await subsetFont(await fontBuffer(weight), chars, { targetFormat: 'woff2' });
      faces.push(
        `@font-face{font-family:'JBM';font-weight:${weight};font-style:normal;src:url(data:font/woff2;base64,${sub.toString('base64')}) format('woff2')}`,
      );
    }
    const css = [
      ...faces,
      `text{font-family:${FONT};font-variant-ligatures:none}`,
      `.a{transform-box:fill-box;transform-origin:50% 50%}`,
      ...this.frames.values(),
      ...[...this.classes].map(([a, k]) => `.${k}{animation:${a}}`),
      `@media (prefers-reduced-motion:reduce){.a,.a *{animation:none!important}}`,
    ].join('\n');
    const { width: W, height: H } = this;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${this.id}-t ${this.id}-d">
<title id="${this.id}-t">${esc(title)}</title>
<desc id="${this.id}-d">${esc(desc)}</desc>
<style>
${css}
</style>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>
${body}
</svg>
`;
  }
}

// Adds the named shades the cards use to a theme from config.json.
export function makeTheme(base, mode) {
  const s = base.squares;
  return { ...base, empty: s[0], accent: s[3], strong: mode === 'dark' ? s[4] : s[3] };
}
