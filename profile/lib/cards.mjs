// Every card of the profile. Each function returns the finished SVG text for one colour mode.
// Full-width cards are shown at about 60% of their drawn size, so text below 18px is avoided.
import { Card, r2, textWidth, truncate, wrap } from './core.mjs';
import { icon, pixelWord } from './glyphs.mjs';
import { fmtDate, fmtNum, languageMonths, languagePercents, level, rhythm, streaks } from './data.mjs';

const cardOf = (id, width, height, ctx) => new Card({ id, width, height, mode: ctx.mode, theme: ctx.theme });
const plural = (n, word) => `${fmtNum(n)} ${word}${n === 1 ? '' : 's'}`;
const monthYear = (iso) => fmtDate(iso).replace(/ \d+,/, '');

// Header: pixel portrait on the left, name and role on the right.
export async function header(ctx) {
  const { config, theme: t, portrait } = ctx;
  const c = cardOf('header', 1280, 452, ctx);
  const cell = 6;
  const sq = 5.4;
  const ox = 34;
  const oy = 34;
  let b = '';

  // Each row is drawn as one path per colour and fades in top to bottom, like a slow print.
  for (let y = 0; y < portrait.size; y++) {
    const paths = new Map();
    for (let x = 0; x < portrait.size; x++) {
      const fill = portrait.cells[y * portrait.size + x] ?? t.empty;
      paths.set(fill, `${paths.get(fill) ?? ''}M${ox + x * cell} ${oy + y * cell}h${sq}v${sq}h-${sq}z`);
    }
    b += `<g ${c.anim('fade', 0.1 + y * 0.025)}>${[...paths].map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`).join('')}</g>`;
  }

  const gx = ox + portrait.size * cell + 46;
  const { cells, cols } = pixelWord(config.name);
  const g = Math.floor((1240 - gx) / cols);
  const gy = 98;
  const lit = new Set(cells.map(([x, y]) => `${x},${y}`));
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < 7; y++) {
      const on = lit.has(`${x},${y}`);
      const rect = `<rect x="${gx + x * g}" y="${gy + y * g}" width="${g - 3}" height="${g - 3}" rx="3" fill="${on ? t.strong : t.empty}"`;
      b += on ? `${rect} ${c.anim('pop', 0.4 + x * 0.025)}/>` : `${rect}/>`;
    }
  }

  let y = gy + 7 * g + 62;
  for (const line of wrap(config.role, Math.floor((1240 - gx) / (25 * 0.6)), 2)) {
    b += c.text(gx, y, line, { size: 25, weight: 700 });
    y += 40;
  }
  y += 10;
  b += icon('pin', gx - 2, y - 20, 25, t.accent) + c.text(gx + 34, y, config.location, { size: 22, fill: t.muted });
  const atX = gx + 34 + textWidth(config.location, 22) + 40;
  b += icon('github', atX, y - 20, 24, t.accent) + c.text(atX + 34, y, '@' + config.username, { size: 22, fill: t.muted });

  return c.render(b, {
    title: `${config.name}: ${config.role}`,
    desc: `Pixel portrait of ${config.name} in sunglasses and a navy half-zip. ${config.role}, based in ${config.location}.`,
  });
}

// About: short key and value lines.
export async function about(ctx) {
  const { config, theme: t } = ctx;
  const c = cardOf('about', 1280, 92 + config.about.length * 46, ctx);
  let b = c.titleRow('~/about');
  config.about.forEach((it, i) => {
    const y = 110 + i * 46;
    b += `<g ${c.anim('rise', 0.15 + i * 0.1)}>${c.text(40, y, it.key, { size: 22, weight: 700, fill: t.strong })}${c.text(190, y, it.text, { size: 22 })}</g>`;
  });
  return c.render(b, { title: 'About', desc: config.about.map((it) => `${it.key}: ${it.text}`).join('. ') + '.' });
}

// Contributions: the last year as a calendar, with the longest streak outlined, and the totals under it.
export async function contributions(ctx) {
  const { data, theme: t } = ctx;
  const c = cardOf('contributions', 1280, 424, ctx);
  const st = streaks(data.calendar);
  const byDate = new Map(data.calendar.map((d) => [d.date, d]));
  const last = new Date(st.last + 'T00:00:00Z');
  const firstSunday = new Date(last.getTime() - (last.getUTCDay() + 52 * 7) * 86400000);
  const pitch = 21.8;
  const x0 = 88;
  const y0 = 116;
  let grid = '';
  let yearTotal = 0;
  let prevMonth = -1;
  let labelCol = -9;
  for (let w = 0; w < 53; w++) {
    const colDate = new Date(firstSunday.getTime() + w * 7 * 86400000);
    const m = colDate.getUTCMonth();
    if (m !== prevMonth && w - labelCol >= 3 && w < 51) {
      grid += c.text(x0 + w * pitch, y0 - 12, colDate.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }), { size: 18, fill: t.muted });
      labelCol = w;
    }
    prevMonth = m;
    let col = '';
    for (let d = 0; d < 7; d++) {
      const date = new Date(colDate.getTime() + d * 86400000).toISOString().slice(0, 10);
      if (date > st.last) continue;
      const day = byDate.get(date);
      yearTotal += day?.count ?? 0;
      const inStreak = st.longest.len > 0 && date >= st.longest.start && date <= st.longest.end;
      col += `<rect x="${r2(x0 + w * pitch)}" y="${r2(y0 + d * pitch)}" width="17.5" height="17.5" rx="3.5" fill="${t.squares[day?.level ?? 0]}"${inStreak ? ` stroke="${t.text}" stroke-width="2"` : ''}/>`;
    }
    grid += `<g ${c.anim('fade', 0.1 + w * 0.02)}>${col}</g>`;
  }
  ['Mon', 'Wed', 'Fri'].forEach((name, i) => {
    grid += c.text(40, y0 + (1 + i * 2) * pitch + 14, name, { size: 18, fill: t.muted });
  });
  let b = c.titleRow('~/contributions', `${fmtNum(yearTotal)} in the last year, private repos included`) + grid;

  const best = data.calendar.reduce((m, d) => (d.count > m.count ? d : m));
  const range = (s) => (s.len ? `${fmtDate(s.start, { year: false })} - ${fmtDate(s.end, { year: false })}` : 'none right now');
  const panel = [
    ['Contributions', fmtNum(st.total), `since ${monthYear(st.first)}`],
    ['Current streak', plural(st.current.len, 'day'), range(st.current)],
    ['Longest streak', plural(st.longest.len, 'day'), range(st.longest)],
    ['Best day', fmtNum(best.count), fmtDate(best.date)],
    ['Merged PRs', fmtNum(data.totals.mergedPrs), 'public repos'],
    ['Public repos', fmtNum(data.totals.repos), 'on this account'],
  ];
  b += `<rect x="40" y="294" width="1200" height="2" fill="${t.border}"/>`;
  panel.forEach(([label, value, note], i) => {
    const x = 40 + i * 204;
    b += c.text(x, 328, label, { size: 18, fill: t.muted });
    b += c.text(x, 367, value, { size: 32, weight: 700, fill: t.strong });
    b += c.text(x, 396, note, { size: 18, fill: t.muted });
  });
  return c.render(b, {
    title: 'Contributions',
    desc: `${fmtNum(yearTotal)} contributions in the last year. ${panel.map(([l, v, n]) => `${l}: ${v} (${n})`).join('. ')}. The longest streak is outlined.`,
  });
}

// Log: the newest commit in each of the five most recently touched public repositories.
export async function log(ctx) {
  const { config, data, theme: t } = ctx;
  const newest = new Map();
  for (const m of data.commits) {
    if (m.merge || m.repo === config.username || newest.has(m.repo)) continue;
    newest.set(m.repo, m);
  }
  const items = [...newest.values()].slice(0, 5);
  const c = cardOf('log', 1280, 92 + items.length * 46, ctx);
  let b = c.titleRow('~/log', 'my latest commit in each public repo');
  items.forEach((it, i) => {
    const y = 110 + i * 46;
    b += `<g ${c.anim('rise', 0.15 + i * 0.1)}>${c.text(40, y, it.sha, { size: 20, weight: 700, fill: t.strong })}`;
    b += c.text(148, y, truncate(it.repo, 16), { size: 20, weight: 700 });
    b += c.text(356, y, truncate(it.message, 59), { size: 20 });
    b += c.text(1240, y, fmtDate(it.date.slice(0, 10)), { size: 18, fill: t.muted, anchor: 'end' }) + '</g>';
  });
  return c.render(b, { title: 'Latest commits', desc: items.map((i) => `${i.repo}: ${i.message} (${fmtDate(i.date.slice(0, 10))})`).join('. ') + '.' });
}

// Section heading for the rows of separate cards.
export async function heading(ctx, id, title, note) {
  const c = cardOf(id, 1280, 88, ctx);
  return c.render(c.titleRow(title, note, { y: 53 }), { title, desc: `${title.replace('~/', '')}: ${note}` });
}

// One project card.
export async function project(ctx, p) {
  const { data, theme: t } = ctx;
  const repo = data.repos[p.name.toLowerCase()];
  if (!repo) throw new Error(`Project ${p.name} is not a public repository`);
  const c = cardOf(`project-${p.name}`, 630, 252, ctx);
  let b = icon('repo', 38, 35, 26, t.muted) + c.text(76, 57, p.name, { size: 26, weight: 700, fill: t.strong });
  wrap(p.description, 45, 4).forEach((line, i) => {
    b += c.text(40, 100 + i * 29, line, { size: 20 });
  });
  const count = plural(repo.commits, 'commit');
  b += `<rect x="40" y="209" width="15" height="15" rx="3" fill="${t.accent}"/>`;
  b += c.text(66, 223, repo.language, { size: 18, fill: t.muted }) + c.text(590, 223, count, { size: 18, fill: t.muted, anchor: 'end' });
  return c.render(`<g ${c.anim('fade', 0)}>${b}</g>`, { title: `${p.name} repository`, desc: `${p.name}: ${p.description} ${repo.language}, ${count}.` });
}

// Rhythm: when the commits happen, by weekday and hour.
export async function rhythmCard(ctx) {
  const { config, data, theme: t } = ctx;
  const c = cardOf('rhythm', 630, 420, ctx);
  const { grid, names } = rhythm(data.commits, config.timeZone);
  const max = Math.max(...grid.flat());
  const pitch = 21;
  const x0 = 88;
  const y0 = 92;
  const clock = (h) => `${String(h).padStart(2, '0')}:00`;
  let b = c.titleRow('~/rhythm', `${config.timeZone.split('/')[1]} time`);
  grid.forEach((hours, d) => {
    b += c.text(40, y0 + d * pitch + 15, names[d], { size: 18, fill: t.muted });
    const row = hours.map((n, h) => `<rect x="${x0 + h * pitch}" y="${y0 + d * pitch}" width="17" height="17" rx="3.5" fill="${t.squares[level(n, max)]}"/>`).join('');
    b += `<g ${c.anim('fade', 0.1 + d * 0.08)}>${row}</g>`;
  });
  for (const h of [0, 6, 12, 18]) b += c.text(x0 + h * pitch, y0 + 7 * pitch + 20, clock(h), { size: 18, fill: t.muted });

  const byHour = Array.from({ length: 24 }, (_, h) => grid.reduce((s, r) => s + r[h], 0));
  const byDay = grid.map((r) => r.reduce((s, n) => s + n, 0));
  const stats = [
    ['Commits', fmtNum(data.commits.length)],
    ['Busiest hour', clock(byHour.indexOf(Math.max(...byHour)))],
    ['Busiest day', names[byDay.indexOf(Math.max(...byDay))]],
  ];
  b += `<rect x="40" y="290" width="550" height="2" fill="${t.border}"/>`;
  stats.forEach(([label, value], i) => {
    b += c.text(40 + i * 190, 326, label, { size: 18, fill: t.muted }) + c.text(40 + i * 190, 364, value, { size: 32, weight: 700, fill: t.strong });
  });
  b += c.text(40, 398, 'my commits on public default branches', { size: 18, fill: t.muted });
  return c.render(b, { title: 'Commit rhythm', desc: `When I commit, ${config.timeZone} time. ${stats.map(([l, v]) => `${l}: ${v}`).join('. ')}.` });
}

// Languages: 10x10 grid, one square per percent.
export async function languages(ctx) {
  const { config, data, theme: t, mode } = ctx;
  const c = cardOf('languages', 630, 420, ctx);
  let b = c.titleRow('~/languages', '1 square = 1%');
  const langs = languagePercents(data.languages.filter((l) => !config.excludeLanguages.includes(l.name)), 5);
  const s = t.squares;
  const palette = [s[4], s[3], s[2], s[1], t.muted, mode === 'dark' ? '#3D2426' : '#D9C2BB'];
  let k = 0;
  langs.forEach((l, li) => {
    const color = l.name === 'Other' ? palette[5] : palette[li];
    let squares = '';
    for (let p = 0; p < l.pct; p++, k++) {
      squares += `<rect x="${40 + (k % 10) * 27}" y="${92 + Math.floor(k / 10) * 27}" width="23" height="23" rx="4" fill="${color}"/>`;
    }
    const y = 112 + li * 44;
    b += `<g ${c.anim('fade', 0.1 + li * 0.12)}>${squares}<rect x="344" y="${y - 16}" width="18" height="18" rx="4" fill="${color}"/></g>`;
    b += c.text(374, y, l.name, { size: 20 }) + c.text(590, y, `${l.pct}%`, { size: 20, weight: 700, anchor: 'end' });
  });
  b += c.text(40, 398, 'by bytes in public repos, notebooks left out', { size: 18, fill: t.muted });
  return c.render(b, { title: 'Languages', desc: `${langs.map((l) => `${l.name} ${l.pct}%`).join(', ')}. By bytes in public repos, Jupyter notebooks left out.` });
}

// Timeline: commits per month, grouped by the main language of the repository.
export async function timeline(ctx) {
  const { data, theme: t, mode } = ctx;
  const { months, rows } = languageMonths(data.commits, data.repos, data.fetchedAt);
  const x0 = 250;
  const pitch = (1240 - x0) / months.length;
  const y0 = 122;
  const rowH = 36;
  const c = cardOf('timeline', 1280, y0 + rows.length * rowH + 28, ctx);
  const max = Math.max(...rows.flatMap((r) => Object.values(r.counts)));
  let b = c.titleRow('~/timeline', 'my commits per month, by main language of the repo');
  months.forEach((m, i) => {
    const month = Number(m.slice(5));
    if (i > 0 && (i < 3 || month % 3 !== 1)) return;
    const label = i === 0 || month === 1 ? monthYear(`${m}-01`) : monthYear(`${m}-01`).slice(0, 3);
    b += c.text(x0 + i * pitch, y0 - 14, label, { size: 18, fill: t.muted });
  });
  rows.forEach((r, ri) => {
    const y = y0 + ri * rowH;
    b += c.text(40, y + 22, r.name, { size: 20 });
    let row = '';
    months.forEach((m, i) => {
      const n = r.counts[m] ?? 0;
      const lv = level(n, max);
      const x = x0 + i * pitch;
      const w = pitch - 5;
      row += `<rect x="${r2(x)}" y="${y}" width="${r2(w)}" height="31" rx="5" fill="${t.squares[lv]}"/>`;
      const whiteText = mode === 'dark' ? lv < 4 : lv > 2;
      if (n) row += c.text(x + w / 2, y + 22, n, { size: 18, weight: 700, anchor: 'middle', fill: whiteText ? '#FFFFFF' : '#1E0B0C' });
    });
    b += `<g ${c.anim('fade', 0.1 + ri * 0.1)}>${row}</g>`;
  });
  return c.render(b, { title: 'Language timeline', desc: `My commits by main repository language since ${monthYear(months[0] + '-01')}: ${rows.map((r) => `${r.name} ${r.total}`).join(', ')}.` });
}

// Stack: 8 tiles per row, logo and name.
export async function stack(ctx) {
  const { config, theme: t } = ctx;
  const items = config.stack;
  const tile = 136;
  const gap = 16;
  const c = cardOf('stack', 1280, 92 + Math.ceil(items.length / 8) * (tile + gap) + 22, ctx);
  let b = c.titleRow('~/stack');
  items.forEach((it, i) => {
    const x = 40 + (i % 8) * (tile + gap);
    const y = 92 + Math.floor(i / 8) * (tile + gap);
    b += `<g ${c.anim('fade', 0.1 + i * 0.04)}><rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="12" fill="${t.empty}"/>`;
    b += icon(it.icon, x + 44, y + 26, 48, t.text) + c.text(x + tile / 2, y + 112, it.name, { size: 18, anchor: 'middle' }) + '</g>';
  });
  return c.render(b, { title: 'Tech stack', desc: `Tools I use: ${items.map((i) => i.name).join(', ')}.` });
}

// Link button: icon, label and a short note.
export async function button(ctx, l, width) {
  const { theme: t } = ctx;
  const c = cardOf(`button-${l.label}`, width, 104, ctx);
  let b = `<g ${c.anim('pop', 0.1)}>${icon(l.icon, 24, 35, 34, t.strong)}</g>`;
  b += c.text(76, 47, l.label, { size: 24, weight: 700 }) + c.text(76, 77, l.note, { size: 18, fill: t.muted });
  return c.render(b, { title: l.label, desc: `${l.label}: ${l.note}` });
}
