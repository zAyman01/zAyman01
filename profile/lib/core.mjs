// Shared building blocks for every card: the SVG frame, embedded font, and looping keyframe animation.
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

// Deterministic PRNG so renders only change when the data changes.
export function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

// Spread a list of anchor colours into n evenly spaced shades.
export function ramp(anchors, n) {
  const rgbs = anchors.map(hexToRgb);
  return Array.from({ length: n }, (_, i) => {
    const t = (i / (n - 1)) * (rgbs.length - 1);
    const k = Math.min(Math.floor(t), rgbs.length - 2);
    const f = t - k;
    return toHex(rgbs[k].map((v, j) => v + (rgbs[k + 1][j] - v) * f));
  });
}

// Keyframe kinds. "hidden" is the state before the build, "shown" the finished state.
const KINDS = {
  pop: {
    inSec: 0.45,
    hidden: 'opacity:0;transform:scale(.2)',
    mid: 'opacity:1;transform:scale(1.18)',
    shown: 'opacity:1;transform:scale(1)',
    gone: 'opacity:0;transform:scale(.5)',
  },
  fade: { inSec: 0.5, hidden: 'opacity:0', shown: 'opacity:1', gone: 'opacity:0' },
  rise: {
    inSec: 0.55,
    hidden: 'opacity:0;transform:translateY(12px)',
    shown: 'opacity:1;transform:translateY(0)',
    gone: 'opacity:0;transform:translateY(-6px)',
  },
  drop: {
    inSec: 0.55,
    hidden: 'opacity:0;transform:translateY(-90px)',
    mid: 'opacity:1;transform:translateY(5px)',
    shown: 'opacity:1;transform:translateY(0)',
    gone: 'opacity:0;transform:translateY(0)',
  },
  flip: {
    inSec: 0.6,
    hidden: 'opacity:0;transform:scaleX(0)',
    mid: 'opacity:1;transform:scaleX(-.6)',
    shown: 'opacity:1;transform:scaleX(1)',
    gone: 'opacity:0;transform:scaleX(0)',
  },
  draw: {
    inSec: 2.0,
    hidden: 'stroke-dashoffset:1;opacity:1',
    shown: 'stroke-dashoffset:0;opacity:1',
    gone: 'stroke-dashoffset:0;opacity:0',
  },
};

export class Card {
  constructor({ width, height, mode, theme, period = 12, id }) {
    Object.assign(this, { width, height, mode, theme, period, id });
    this.chars = { 400: new Set(), 700: new Set() };
    this.frames = new Map();
    this.extraCss = [];
    this.defs = [];
    this.uid = 0;
    this.classes = new Map();
  }

  nextId(prefix) {
    return `${this.id}-${prefix}${this.uid++}`;
  }

  // When an element that started building at `start` clears again. Clearing ripples in build order.
  clearAt(start, outSec = 0.45) {
    const T = this.period;
    return Math.min(T - 2 + start * 0.15, T - 0.3 - outSec);
  }

  // Returns a style attribute that runs a build/hold/clear loop for one element.
  anim(kind, start, { clear, inSec, outSec = 0.45, ease = 'cubic-bezier(.2,.7,.3,1)' } = {}) {
    const def = KINDS[kind];
    const T = this.period;
    const inS = inSec ?? def.inSec;
    const clr = clear ?? this.clearAt(start, outSec);
    const pct = (s) => Math.max(0, Math.min(100, Math.round((s / T) * 1000) / 10));
    const pIn = pct(inS);
    const pHold = Math.max(pIn + 0.5, Math.round(((clr - start) / T) * 200) / 2);
    const pOut = Math.min(100, pHold + pct(outSec));
    const name = `${kind}_${String(pIn).replace('.', '_')}_${String(pHold).replace('.', '_')}`;
    if (!this.frames.has(name)) {
      const parts = [`0%{${def.hidden}}`];
      if (def.mid) parts.push(`${r2(pIn * 0.65)}%{${def.mid}}`);
      parts.push(`${pIn}%,${pHold}%{${def.shown}}`);
      parts.push(`${pOut}%,100%{${def.gone}}`);
      this.frames.set(name, `@keyframes ${name}{${parts.join('')}}`);
    }
    return this.cls(`${name} ${T}s ${ease} ${r2(start)}s infinite backwards`);
  }

  // Animations are shared through short class names to keep files small.
  cls(animation) {
    if (!this.classes.has(animation)) this.classes.set(animation, `k${this.classes.size.toString(36)}`);
    return `class="a ${this.classes.get(animation)}"`;
  }

  // Raw keyframes for one-off effects. Returns an animation style attribute.
  custom(name, frames, start = 0, { ease = 'linear', iterations = 'infinite', period } = {}) {
    if (!this.frames.has(name)) this.frames.set(name, `@keyframes ${name}{${frames}}`);
    return this.cls(`${name} ${period ?? this.period}s ${ease} ${r2(start)}s ${iterations} backwards`);
  }

  text(x, y, str, { size = 16, weight = 400, fill, anchor, attrs = '', ls } = {}) {
    const s = String(str);
    for (const ch of s) this.chars[weight >= 600 ? 700 : 400].add(ch);
    const a = anchor ? ` text-anchor="${anchor}"` : '';
    const l = ls ? ` letter-spacing="${ls}"` : '';
    const w = weight >= 600 ? ' font-weight="700"' : '';
    return `<text x="${r2(x)}" y="${r2(y)}" font-size="${size}"${w} fill="${fill ?? this.theme.text}"${a}${l} ${attrs}>${esc(s)}</text>`;
  }

  // A line of text made of differently styled runs: parts = [[text, { fill, weight }], ...].
  rich(x, y, parts, { size = 16, anchor, attrs = '' } = {}) {
    const spans = parts
      .map(([s, o = {}]) => {
        const w = (o.weight ?? 400) >= 600 ? 700 : 400;
        for (const ch of s) this.chars[w].add(ch);
        return `<tspan${o.fill ? ` fill="${o.fill}"` : ''}${w === 700 ? ' font-weight="700"' : ''}>${esc(s)}</tspan>`;
      })
      .join('');
    const a = anchor ? ` text-anchor="${anchor}"` : '';
    return `<text x="${r2(x)}" y="${r2(y)}" font-size="${size}" fill="${this.theme.text}"${a} xml:space="preserve" ${attrs}>${spans}</text>`;
  }

  // The title row every card shares: a small accent square and a ~/path label, plus an optional
  // "Sample data" pill on the right.
  titleRow(title, { sample = false, right = '', y = 52, x = 40 } = {}) {
    const t = this.theme;
    let out = `<g ${this.anim('fade', 0)}>`;
    out += `<rect x="${x}" y="${y - 14}" width="14" height="14" rx="3" fill="${t.accent}"/>`;
    out += this.text(x + 26, y, title, { size: 20, weight: 700 });
    if (right) out += this.text(x + 26 + textWidth(title, 20) + 16, y, right, { size: 16, fill: t.muted });
    out += '</g>';
    if (sample) out += this.samplePill(this.width - 40, y);
    return out;
  }

  samplePill(rightX, y) {
    const t = this.theme;
    const label = 'Sample data';
    const w = textWidth(label, 13) + 22;
    return `<g><rect x="${r2(rightX - w)}" y="${y - 17}" width="${r2(w)}" height="24" rx="12" fill="none" stroke="${t.muted}" stroke-dasharray="3 3"/>${this.text(rightX - w / 2, y, label, { size: 13, fill: t.muted, anchor: 'middle' })}</g>`;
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
      ...this.extraCss,
      `@media (prefers-reduced-motion:reduce){.a,.a *{animation:none!important}}`,
    ].join('\n');
    const { width: W, height: H } = this;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${this.id}-t ${this.id}-d">
<title id="${this.id}-t">${esc(title)}</title>
<desc id="${this.id}-d">${esc(desc)}</desc>
<style>
${css}
</style>
${this.defs.length ? `<defs>${this.defs.join('')}</defs>` : ''}
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>
${body}
</svg>
`;
  }
}

// Builds the colour set one mode uses: the 5 square levels, plus 7 face shades from light ink to heavy ink.
export function makeTheme(base, mode) {
  const s = base.squares;
  return {
    ...base,
    mode,
    empty: s[0],
    accent: s[3],
    strong: mode === 'dark' ? s[4] : s[3],
    ink: ramp(s.slice(1), 7),
  };
}
