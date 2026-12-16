// Every card of the profile. Each function returns the finished SVG text for one colour mode.
import { createHash } from 'node:crypto';
import { Card, r2, rng, textWidth, truncate, wrap } from './core.mjs';
import { icon, pixelWord } from './glyphs.mjs';
import { fmtDate, fmtNum, languagePercents, streaks } from './data.mjs';

const cardOf = (id, width, height, period, ctx) => new Card({ id, width, height, period, mode: ctx.mode, theme: ctx.theme });

// 1. Header: pixel portrait on the left, name drawn on a contribution grid on the right.
export async function header(ctx) {
  const { config, theme: t, mode, face } = ctx;
  const c = cardOf('header', 1280, 420, 14, ctx);
  let b = '';

  const cell = 9;
  const sq = 7.6;
  const ox = 30;
  const oy = 30;
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const v = face.grid[y * 40 + x];
      const fill = v === null ? t.empty : t.ink[mode === 'dark' ? v : 6 - v];
      b += `<rect x="${r2(ox + x * cell)}" y="${r2(oy + y * cell)}" width="${sq}" height="${sq}" rx="1.6" fill="${fill}" ${c.anim('pop', 0.1 + (x + y) * 0.026)}/>`;
    }
  }

  // Name grid.
  const name = String(config.name).slice(0, 8);
  const { cells, cols: nameCols } = pixelWord(name);
  const g = 16;
  const gs = 13;
  const gx = 440;
  const gy = 40;
  const cols = 50;
  const rows = 11;
  const offC = Math.max(1, Math.floor((cols - nameCols) / 2));
  const offR = 2;
  const lit = new Set(cells.map(([x, y]) => `${x + offC},${y + offR}`));
  const rand = rng('header:' + config.username);
  const pickLevel = () => {
    const r = rand();
    return r < 0.42 ? 0 : r < 0.66 ? 1 : r < 0.82 ? 2 : r < 0.94 ? 3 : 4;
  };
  let bottom = '';
  let top = '';
  let clip = '';
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      const px = gx + x * g;
      const py = gy + y * g;
      const on = lit.has(`${x},${y}`);
      const attrs = `x="${px}" y="${py}" width="${gs}" height="${gs}" rx="3"`;
      bottom += `<rect ${attrs} fill="${t.squares[pickLevel()]}" ${c.anim('pop', 0.15 + x * 0.022 + y * 0.012)}/>`;
      const s = 2.3 + x * 0.03;
      top += on
        ? `<rect ${attrs} fill="${t.strong}" ${c.anim('pop', s + 0.1)}/>`
        : `<rect ${attrs} fill="${t.empty}" ${c.anim('fade', s, { inSec: 0.35 })}/>`;
      if (on) clip += `<rect ${attrs}/>`;
    }
  }
  b += `<g>${bottom}</g><g>${top}</g>`;

  // Soft light that sweeps across the lit squares once they are on.
  const clipId = c.nextId('clip');
  const gradId = c.nextId('grad');
  c.defs.push(`<clipPath id="${clipId}">${clip}</clipPath>`);
  c.defs.push(
    `<linearGradient id="${gradId}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${mode === 'dark' ? 0.55 : 0.6}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
  );
  const restX = gx + cols * g + 60;
  const travel = restX - (gx - 260);
  b += `<g clip-path="url(#${clipId})"><g ${c.custom('sweep', `0%{transform:translateX(-${travel}px)}12%,100%{transform:translateX(0)}`, 4.0, { ease: 'cubic-bezier(.45,0,.55,1)' })}><rect x="${restX}" y="${gy}" width="200" height="${rows * g}" fill="url(#${gradId})" transform="skewX(-18)"/></g></g>`;

  // Role, location, legend.
  const roleLines = wrap(config.role, Math.floor((1240 - gx - offC * g) / 13.2), 2);
  let ty = gy + rows * g + 52;
  roleLines.forEach((line, i) => {
    b += `<g ${c.anim("rise", 3.2 + i * 0.15)}>${c.text(gx + offC * g, ty, line, { size: 22, weight: 700 })}</g>`;
    ty += 36;
  });
  ty += 6;
  b += `<g ${c.anim('rise', 3.5)}>${icon('pin', gx + offC * g - 2, ty - 19, 24, t.accent)}${c.text(gx + offC * g + 32, ty, config.location, { size: 20, fill: t.muted })}`;
  const at = '@' + config.username;
  const atX = gx + offC * g + 32 + textWidth(config.location, 20) + 36;
  b += `${icon('github', atX, ty - 19, 22, t.muted)}${c.text(atX + 32, ty, at, { size: 20, fill: t.muted })}</g>`;

  const lx = 1240;
  const ly = 392;
  let legend = c.text(lx, ly, 'More', { size: 13, fill: t.muted, anchor: 'end' });
  for (let i = 4; i >= 0; i--) {
    legend += `<rect x="${lx - 40 - (4 - i) * 17 - 13}" y="${ly - 11}" width="13" height="13" rx="3" fill="${t.squares[i]}"/>`;
  }
  legend += c.text(lx - 40 - 5 * 17 - 8, ly, 'Less', { size: 13, fill: t.muted, anchor: 'end' });
  b += `<g ${c.anim('fade', 3.8)}>${legend}</g>`;

  return c.render(b, {
    title: `${config.name}: ${config.role}`,
    desc: `Pixel portrait and the name ${config.name} lit up on a contribution grid. ${config.role}, based in ${config.location}.`,
  });
}

// 2. About: git log --graph, newest first.
export async function about(ctx) {
  const { config, theme: t } = ctx;
  const items = config.about.slice(0, 6);
  const rowH = 56;
  const y0 = 116;
  const H = y0 + (items.length - 1) * rowH + 54;
  const c = cardOf('about', 1280, H, 12, ctx);
  let b = c.titleRow('~/about', { right: 'git log --graph --oneline' });

  const gxp = 64;
  const yLast = y0 + (items.length - 1) * rowH;
  const step = 0.5;
  b += `<path d="M${gxp} ${y0 - 6}V${yLast + 22}" pathLength="1" stroke-dasharray="1" fill="none" stroke="${t.accent}" stroke-width="3" stroke-linecap="round" ${c.anim('draw', 0.2, { inSec: items.length * step + 0.4, ease: 'linear' })}/>`;

  items.forEach((it, i) => {
    const y = y0 + i * rowH;
    const start = 0.3 + i * step;
    const hash = createHash('sha1').update(`${it.message}\n${it.date}`).digest('hex').slice(0, 7);
    const head = i === 0 ? '(HEAD -> main) ' : '';
    const dateW = textWidth(it.date, 18);
    const maxChars = Math.floor((1240 - 100 - dateW - 30) / 12) - 8 - head.length;
    b += `<rect x="${gxp - 9}" y="${y - 15}" width="18" height="18" rx="4" fill="${i === 0 ? t.strong : t.card}" stroke="${t.accent}" stroke-width="3" ${c.anim('pop', start)}/>`;
    const parts = [[hash + ' ', { fill: t.accent, weight: 700 }]];
    if (head) parts.push([head, { fill: t.strong, weight: 700 }]);
    parts.push([truncate(it.message, maxChars)]);
    b += `<g ${c.anim('rise', start + 0.12)}>${c.rich(100, y, parts, { size: 20 })}${c.text(1240, y, it.date, { size: 18, fill: t.muted, anchor: 'end' })}</g>`;
  });

  return c.render(b, {
    title: 'About: git log',
    desc: items.map((it, i) => `${i === 0 ? 'HEAD: ' : ''}${it.message} (${it.date})`).join('. '),
  });
}

// 3. Stack: 8 tiles per row, logo and name, flipping in one by one.
export async function stack(ctx) {
  const { config, theme: t } = ctx;
  const items = config.stack.slice(0, 16);
  const tile = 136;
  const gap = 16;
  const rows = Math.ceil(items.length / 8);
  const H = 92 + rows * (tile + gap) + 22;
  const c = cardOf('stack', 1280, H, 12, ctx);
  let b = c.titleRow('~/stack', { right: `${items.length} tools` });
  items.forEach((it, i) => {
    const x = 40 + (i % 8) * (tile + gap);
    const y = 92 + Math.floor(i / 8) * (tile + gap);
    b += `<g ${c.anim('flip', 0.2 + i * 0.11)}><rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="12" fill="${t.empty}"/>`;
    b += icon(it.icon ?? it.name, x + 44, y + 26, 48, t.text);
    b += c.text(x + tile / 2, y + 112, truncate(it.name, 14), { size: 15, anchor: 'middle', fill: t.muted });
    b += '</g>';
  });
  return c.render(b, { title: 'Tech stack', desc: `Tools I use: ${items.map((i) => i.name).join(', ')}.` });
}

// 4. Stats: towers of blocks on a log scale.
export async function stats(ctx) {
  const { data, theme: t } = ctx;
  const c = cardOf('stats', 630, 400, 11, ctx);
  let b = c.titleRow('~/stats', { sample: data.sample });
  const tot = data.totals;
  const metrics = [
    ['commits', tot.commits],
    ['PRs', tot.prs],
    ['issues', tot.issues],
    ['stars', tot.stars],
    ['repos', tot.repos],
  ];
  const maxBlocks = 8;
  const maxV = Math.max(1, ...metrics.map((m) => m[1]));
  const blk = 24;
  const pitch = 28;
  const base = 326;
  metrics.forEach(([label, v], i) => {
    const cx = 40 + 110 * (i + 0.5);
    const n = v > 0 ? Math.max(1, Math.round((maxBlocks * Math.log10(v + 1)) / Math.log10(maxV + 1))) : 0;
    const t0 = 0.3 + i * 0.28;
    for (let j = 0; j < Math.max(n, 1); j++) {
      const fill = n === 0 ? t.empty : t.squares[1 + Math.min(3, Math.floor((j * 4) / maxBlocks))];
      for (let k = 0; k < 2; k++) {
        const x = cx - blk - 2 + k * (blk + 4);
        const y = base - (j + 1) * pitch + 4;
        b += `<rect x="${x}" y="${y}" width="${blk}" height="${blk}" rx="4" fill="${fill}" ${c.anim('drop', t0 + j * 0.11 + k * 0.04)}/>`;
      }
    }
    const top = base - Math.max(n, 1) * pitch - 6;
    b += `<g ${c.anim('rise', t0 + Math.max(n, 1) * 0.11 + 0.15)}>${c.text(cx, top, fmtNum(v), { size: 22, weight: 700, anchor: 'middle' })}</g>`;
    b += `<g ${c.anim('fade', t0)}>${c.text(cx, base + 30, label, { size: 16, fill: t.muted, anchor: 'middle' })}</g>`;
  });
  b += `<rect x="40" y="${base + 4}" width="550" height="2" rx="1" fill="${t.border}"/>`;
  b += c.text(590, 382, 'log scale', { size: 12, fill: t.muted, anchor: 'end' });
  return c.render(b, {
    title: 'GitHub stats',
    desc: `${data.sample ? 'Sample data. ' : ''}${metrics.map(([l, v]) => `${v} ${l}`).join(', ')}.`,
  });
}

// 5. Languages: 10x10 grid, one square per percent.
export async function languages(ctx) {
  const { data, theme: t, mode } = ctx;
  const c = cardOf('languages', 630, 400, 11, ctx);
  let b = c.titleRow('~/languages', { sample: data.sample });
  const langs = languagePercents(data.languages ?? [], 5);
  const s = t.squares;
  const palette = [s[4], s[3], s[2], s[1], t.muted, mode === 'dark' ? '#3D2426' : '#D9C2BB'];
  const cell = 26;
  const x0 = 40;
  const y0 = 86;
  let k = 0;
  let legendY = 112;
  langs.forEach((l, li) => {
    const color = l.name === 'Other' ? palette[5] : palette[li];
    const first = k;
    for (let p = 0; p < l.pct; p++, k++) {
      const x = x0 + (k % 10) * cell;
      const y = y0 + Math.floor(k / 10) * cell;
      b += `<rect x="${x}" y="${y}" width="22" height="22" rx="4" fill="${color}" ${c.anim('pop', 0.25 + k * 0.024)}/>`;
    }
    b += `<g ${c.anim('rise', 0.25 + first * 0.024)}><rect x="330" y="${legendY - 15}" width="18" height="18" rx="4" fill="${color}"/>`;
    b += c.text(360, legendY, truncate(l.name, 14), { size: 18 });
    b += c.text(590, legendY, `${l.pct}%`, { size: 18, weight: 700, anchor: 'end' }) + '</g>';
    legendY += 40;
  });
  for (; k < 100; k++) {
    b += `<rect x="${x0 + (k % 10) * cell}" y="${y0 + Math.floor(k / 10) * cell}" width="22" height="22" rx="4" fill="${t.empty}"/>`;
  }
  b += c.text(40, 382, 'share of code by bytes, public repos', { size: 12, fill: t.muted });
  return c.render(b, {
    title: 'Top languages',
    desc: `${data.sample ? 'Sample data. ' : ''}${langs.map((l) => `${l.name} ${l.pct}%`).join(', ')}.`,
  });
}

// 6. Streak: a year of contributions, the longest streak lighting up day by day.
export async function streak(ctx) {
  const { data, theme: t } = ctx;
  const c = cardOf('streak', 1280, 340, 14, ctx);
  const st = streaks(data.calendar);
  const byDate = new Map(data.calendar.map((d) => [d.date, d]));
  const last = new Date((st.last ?? new Date().toISOString().slice(0, 10)) + 'T00:00:00Z');
  const firstSunday = new Date(last.getTime() - (last.getUTCDay() + 52 * 7) * 86400000);
  let b = c.titleRow('~/contributions', { sample: data.sample, right: 'last 12 months' });

  const cell = 15;
  const x0 = 80;
  const y0 = 104;
  const pos = new Map();
  let lastMonthCol = -9;
  let prevMonth = -1;
  let yearTotal = 0;
  for (let w = 0; w < 53; w++) {
    const colDate = new Date(firstSunday.getTime() + w * 7 * 86400000);
    const m = colDate.getUTCMonth();
    if (m !== prevMonth && w - lastMonthCol >= 3 && w < 51) {
      b += c.text(x0 + w * cell, y0 - 10, colDate.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }), { size: 12, fill: t.muted });
      lastMonthCol = w;
    }
    prevMonth = m;
    for (let d = 0; d < 7; d++) {
      const date = new Date(colDate.getTime() + d * 86400000).toISOString().slice(0, 10);
      if (date > st.last) continue;
      const day = byDate.get(date);
      yearTotal += day?.count ?? 0;
      const x = x0 + w * cell;
      const y = y0 + d * cell;
      pos.set(date, [x, y]);
      b += `<rect x="${x}" y="${y}" width="12" height="12" rx="2.5" fill="${t.squares[day?.level ?? 0]}" ${c.anim('pop', 0.15 + w * 0.03 + d * 0.01)}/>`;
    }
  }
  ['Mon', 'Wed', 'Fri'].forEach((dName, i) => {
    b += c.text(40, y0 + (1 + i * 2) * cell + 10, dName, { size: 12, fill: t.muted });
  });

  // Longest streak, one day at a time.
  const L = st.longest;
  let lit = 0;
  if (L.len > 0) {
    const days = [];
    for (let d = new Date(L.start + 'T00:00:00Z'); d.toISOString().slice(0, 10) <= L.end; d = new Date(d.getTime() + 86400000)) {
      days.push(d.toISOString().slice(0, 10));
    }
    const shown = days.filter((d) => pos.has(d));
    const stepS = Math.min(0.09, 3 / Math.max(1, shown.length));
    shown.forEach((d, i) => {
      const [x, y] = pos.get(d);
      b += `<rect x="${x - 1}" y="${y - 1}" width="14" height="14" rx="3" fill="${t.strong}" stroke="${t.text}" stroke-opacity=".55" stroke-width="1.2" ${c.anim('pop', 2.3 + i * stepS)}/>`;
    });
    lit = shown.length;
  }

  const gEnd = x0 + 53 * cell - 3;
  const legY = y0 + 7 * cell + 34;
  b += c.text(80, legY, `${fmtNum(yearTotal)} contributions in the last year${lit ? ' - longest streak highlighted' : ''}`, { size: 13, fill: t.muted });
  let legend = c.text(gEnd, legY, 'More', { size: 12, fill: t.muted, anchor: 'end' });
  for (let i = 4; i >= 0; i--) legend += `<rect x="${gEnd - 38 - (4 - i) * 15 - 12}" y="${legY - 10}" width="12" height="12" rx="2.5" fill="${t.squares[i]}"/>`;
  legend += c.text(gEnd - 38 - 5 * 15 - 6, legY, 'Less', { size: 12, fill: t.muted, anchor: 'end' });
  b += legend;

  const panel = [
    ['Total contributions', fmtNum(st.total), st.first ? `${fmtDate(st.first)} - Present` : ''],
    ['Current streak', `${st.current.len} ${st.current.len === 1 ? 'day' : 'days'}`, st.current.len ? `${fmtDate(st.current.start)} - ${fmtDate(st.current.end)}` : 'Start one today'],
    ['Longest streak', `${L.len} ${L.len === 1 ? 'day' : 'days'}`, L.len ? `${fmtDate(L.start)} - ${fmtDate(L.end)}` : ''],
  ];
  b += `<rect x="912" y="86" width="2" height="220" rx="1" fill="${t.border}"/>`;
  panel.forEach(([label, value, dates], i) => {
    const y = 104 + i * 76;
    b += `<g ${c.anim('rise', 0.5 + i * 0.3)}>${c.text(944, y, label, { size: 14, fill: t.muted })}`;
    b += c.text(944, y + 32, value, { size: 28, weight: 700, fill: i === 2 ? t.strong : t.text });
    b += c.text(944, y + 52, dates, { size: 13, fill: t.muted }) + '</g>';
  });

  return c.render(b, {
    title: 'Contribution streak',
    desc: `${data.sample ? 'Sample data. ' : ''}${st.total} total contributions. Current streak ${st.current.len} days. Longest streak ${L.len} days${L.len ? `, ${L.start} to ${L.end}` : ''}.`,
  });
}

// 7a. Projects heading.
export async function projectsHeading(ctx) {
  const { config, theme: t } = ctx;
  const c = cardOf('projects', 1280, 110, 10, ctx);
  let b = c.titleRow('~/projects', { right: `${config.projects.length} repositories`, y: 64 });
  const rand = rng('projects:' + config.username);
  for (let i = 0; i < 30; i++) {
    const lvl = Math.floor(rand() * 5);
    b += `<rect x="${1240 - (30 - i) * 18 + 4}" y="46" width="14" height="14" rx="3" fill="${t.squares[lvl]}" ${c.anim('pop', 0.2 + i * 0.05)}/>`;
  }
  return c.render(b, { title: 'Projects', desc: `Selected repositories: ${config.projects.map((p) => p.name).join(', ')}.` });
}

// 7b. One project card.
export async function project(ctx, p, index) {
  const { data, theme: t } = ctx;
  const c = cardOf(`project${index}`, 630, 240, 10, ctx);
  let b = '';
  b += `<g ${c.anim('fade', 0.1)}>${icon('repo', 40, 36, 24, t.muted)}</g>`;
  b += `<g ${c.anim('rise', 0.25)}>${c.text(76, 56, truncate(p.name, 26), { size: 24, weight: 700, fill: t.strong })}</g>`;
  const h = createHash('sha1').update(p.name).digest();
  for (let i = 0; i < 6; i++) {
    b += `<rect x="${500 + i * 15}" y="40" width="12" height="12" rx="2.5" fill="${t.squares[1 + (h[i] % 4)]}" ${c.anim('pop', 0.15 + i * 0.07)}/>`;
  }
  const live = !data.sample && data.repos?.[p.name.toLowerCase()];
  wrap(p.description, 52, 3).forEach((line, i) => {
    b += `<g ${c.anim('rise', 0.45 + i * 0.12)}>${c.text(40, 104 + i * 27, line, { size: 17, fill: t.muted })}</g>`;
  });
  let x = 40;
  let foot = `<rect x="${x}" y="189" width="14" height="14" rx="3" fill="${t.accent}"/>`;
  foot += c.text(x + 22, 201, p.language, { size: 15 });
  x += 22 + textWidth(p.language, 15) + 20;
  const right = live ? `${fmtNum(live.stars)} ${live.stars === 1 ? 'star' : 'stars'}` : '';
  const limit = 590 - (right ? textWidth(right, 14) + 20 : 0);
  for (const tag of p.tags ?? []) {
    const w = textWidth(tag, 14) + 20;
    if (x + w > limit) break;
    foot += `<rect x="${x}" y="182" width="${r2(w)}" height="28" rx="7" fill="${t.empty}" stroke="${t.border}"/>`;
    foot += c.text(x + w / 2, 201, tag, { size: 14, fill: t.muted, anchor: 'middle' });
    x += w + 10;
  }
  if (right) foot += c.text(590, 201, right, { size: 14, fill: t.muted, anchor: 'end' });
  b += `<g ${c.anim('rise', 0.85)}>${foot}</g>`;
  return c.render(b, {
    title: `${p.name} repository`,
    desc: `${p.description} Written in ${p.language}. Tags: ${(p.tags ?? []).join(', ')}.`,
  });
}

// 8. Link buttons.
export async function linkButton(ctx, l, index) {
  const { theme: t } = ctx;
  const c = cardOf(`link${index}`, 300, 100, 10, ctx);
  let b = `<g ${c.anim('pop', 0.15 + index * 0.15)}><rect x="22" y="22" width="56" height="56" rx="12" fill="${t.empty}"/>${icon(l.icon, 34, 34, 32, t.text)}</g>`;
  b += `<g ${c.anim('rise', 0.35 + index * 0.15)}>${c.text(96, 58, truncate(l.label, 10), { size: 22, weight: 700 })}</g>`;
  for (let i = 0; i < 3; i++) {
    b += `<rect x="252" y="${30 + i * 15}" width="11" height="11" rx="2.5" fill="${t.squares[2 + i]}" ${c.anim('pop', 0.5 + index * 0.15 + i * 0.1)}/>`;
  }
  return c.render(b, { title: l.label, desc: `${l.label} link` });
}

// 9. Footer: git push with a bar of squares.
export async function footer(ctx) {
  const { theme: t } = ctx;
  const c = cardOf('footer', 1280, 230, 12, ctx);
  let b = '';
  const cmd = 'git push origin main';
  const size = 22;
  const cmdX = 40 + textWidth('$ ', size);
  const w = textWidth(cmd, size);
  b += c.rich(40, 66, [['$ ', { fill: t.strong, weight: 700 }], [cmd, { weight: 700 }]], { size });
  // Typing: a card-coloured cover slides off the command in steps.
  const clipId = c.nextId('clip');
  c.defs.push(`<clipPath id="${clipId}"><rect x="${cmdX - 2}" y="38" width="${r2(w + 6)}" height="38"/></clipPath>`);
  const D = r2(w + 6);
  b += `<g clip-path="url(#${clipId})"><rect x="${r2(cmdX + w + 4)}" y="38" width="${D}" height="38" fill="${t.card}" ${c.custom('type', `0%{transform:translateX(-${D}px);animation-timing-function:steps(${cmd.length},end)}14%,86%{transform:translateX(0)}86.5%,100%{transform:translateX(-${D}px)}`, 0.3)}/></g>`;

  const n = 40;
  const pitch = 24;
  for (let i = 0; i < n; i++) {
    const x = 40 + i * pitch;
    b += `<rect x="${x}" y="100" width="18" height="18" rx="4" fill="${t.empty}"/>`;
    const lvl = i < n * 0.25 ? 1 : i < n * 0.5 ? 2 : i < n * 0.75 ? 3 : 4;
    b += `<rect x="${x}" y="100" width="18" height="18" rx="4" fill="${t.squares[lvl]}" ${c.anim('pop', 2.1 + i * 0.045)}/>`;
  }
  b += `<g ${c.anim('fade', 2.1)}>${c.text(40 + n * pitch + 12, 115, 'writing objects', { size: 15, fill: t.muted })}</g>`;
  const done = 'Everything up-to-date';
  b += `<g ${c.anim('rise', 4.1)}>${c.text(40, 172, done, { size, weight: 700 })}`;
  b += `<rect x="${r2(40 + textWidth(done, size) + 8)}" y="154" width="12" height="22" rx="2" fill="${t.strong}" ${c.custom('blink', '0%,55%{opacity:1}56%,100%{opacity:0}', 0, { period: 1.1, ease: 'linear' })}/></g>`;
  b += c.text(1240, 206, 'cards rebuilt daily by GitHub Actions', { size: 13, fill: t.muted, anchor: 'end' });
  return c.render(b, { title: 'git push origin main', desc: 'git push origin main, a bar of squares filling up, then: Everything up-to-date.' });
}
