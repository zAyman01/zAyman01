// Loads profile/data/github.json and works out the numbers the cards show.
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const isoDay = (d) => d.toISOString().slice(0, 10);

export async function loadData(here) {
  const file = path.join(here, 'data', 'github.json');
  if (!existsSync(file)) throw new Error('profile/data/github.json is missing. Run `npm run fetch` with GITHUB_TOKEN set.');
  return JSON.parse(await readFile(file, 'utf8'));
}

// Streaks over the whole calendar. Today without contributions does not break the current streak.
export function streaks(calendar) {
  const days = calendar.filter((d) => d.date <= isoDay(new Date()));
  let longest = { len: 0, start: null, end: null };
  let run = 0;
  let runStart = null;
  for (const d of days) {
    if (d.count > 0) {
      if (run === 0) runStart = d.date;
      run++;
      if (run > longest.len) longest = { len: run, start: runStart, end: d.date };
    } else run = 0;
  }
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  let current = { len: 0, start: null, end: null };
  if (i >= 0 && days[i].count > 0) {
    const end = days[i].date;
    let j = i;
    while (j >= 0 && days[j].count > 0) j--;
    current = { len: i - j, start: days[j + 1].date, end };
  }
  const total = days.reduce((s, d) => s + d.count, 0);
  return { longest, current, total, first: days[0]?.date ?? null, last: days.at(-1)?.date ?? null };
}

// Whole-number percentages that add up to 100 (largest remainder), top `n` plus "Other".
export function languagePercents(languages, n = 5) {
  const total = languages.reduce((s, l) => s + l.size, 0);
  if (!total) return [];
  let items = languages.slice(0, n).map((l) => ({ name: l.name, size: l.size }));
  const rest = languages.slice(n).reduce((s, l) => s + l.size, 0);
  if (rest > 0) items.push({ name: 'Other', size: rest });
  items = items.map((l) => ({ ...l, exact: (l.size / total) * 100 }));
  items.forEach((l) => (l.pct = Math.floor(l.exact)));
  let left = 100 - items.reduce((s, l) => s + l.pct, 0);
  [...items].sort((a, b) => (b.exact % 1) - (a.exact % 1)).forEach((l) => {
    if (left > 0) {
      l.pct++;
      left--;
    }
  });
  return items.filter((l) => l.pct > 0);
}

export function fmtDate(iso, { year = true } = {}) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00Z');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: year ? 'numeric' : undefined, timeZone: 'UTC' });
}

export function fmtNum(n) {
  if (n >= 10000) return (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k';
  return n.toLocaleString('en-US');
}

// Commits counted by weekday (0 = Sunday) and hour in the given time zone.
export function rhythm(commits, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const grid = names.map(() => new Array(24).fill(0));
  for (const c of commits) {
    const parts = Object.fromEntries(fmt.formatToParts(new Date(c.date)).map((p) => [p.type, p.value]));
    grid[names.indexOf(parts.weekday)][Number(parts.hour)]++;
  }
  return { grid, names };
}

// Commits per month (UTC, last 24 months) for each main repository language, busiest language first.
export function languageMonths(commits, repos, now) {
  const end = new Date(now);
  let months = Array.from({ length: 24 }, (_, i) =>
    new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 23 + i, 1)).toISOString().slice(0, 7));
  const first = commits.at(-1).date.slice(0, 7);
  months = months.filter((m) => m >= first);
  const rows = new Map();
  for (const c of commits) {
    const name = repos[c.repo.toLowerCase()].language;
    const month = c.date.slice(0, 7);
    if (!name || month < months[0]) continue;
    const row = rows.get(name) ?? { name, total: 0, counts: {} };
    row.total++;
    row.counts[month] = (row.counts[month] ?? 0) + 1;
    rows.set(name, row);
  }
  return { months, rows: [...rows.values()].sort((a, b) => b.total - a.total) };
}

// Square level 0-4 for a count, on a square-root scale so small counts stay visible.
export const level = (n, max) => Math.ceil(Math.sqrt(n / max) * 4);
