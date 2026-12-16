// Loads profile/data/github.json, or builds clearly labelled sample data when it is missing.
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { rng } from './core.mjs';

const isoDay = (d) => d.toISOString().slice(0, 10);

function sampleData(username) {
  const rand = rng('sample:' + username);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const calendar = [];
  for (let i = 400; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    const weekday = d.getUTCDay();
    const busy = rand() < (weekday === 0 || weekday === 6 ? 0.45 : 0.75);
    const count = busy ? Math.floor(1 + rand() * rand() * 14) : 0;
    calendar.push({ date: isoDay(d), count });
  }
  // A clean run of days so the longest streak reads well in the sample.
  for (let i = 60; i < 81; i++) calendar[calendar.length - 1 - i].count ||= 2;
  const max = Math.max(...calendar.map((c) => c.count));
  for (const c of calendar) c.level = c.count === 0 ? 0 : Math.min(4, Math.ceil((c.count / max) * 4));
  return {
    sample: true,
    login: username,
    totals: { commits: 1204, prs: 86, issues: 23, stars: 41, repos: 32, followers: 58 },
    languages: [
      { name: 'TypeScript', size: 420000 },
      { name: 'JavaScript', size: 260000 },
      { name: 'Python', size: 150000 },
      { name: 'Rust', size: 90000 },
      { name: 'CSS', size: 50000 },
      { name: 'Shell', size: 18000 },
      { name: 'HTML', size: 12000 },
    ],
    repos: {},
    calendar,
  };
}

export async function loadData(here, username) {
  const file = path.join(here, 'data', 'github.json');
  if (!existsSync(file)) return sampleData(username);
  const data = JSON.parse(await readFile(file, 'utf8'));
  return { ...data, sample: false };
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
