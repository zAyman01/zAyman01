// The header: Aswan's west bank over the Nile, drawn on an 8px grid. Night in dark mode, sunset in light mode.
// The river is the last 53 weeks of contributions and the sky holds one star (or bird) per public repository.
import { Card, r2, textWidth } from './core.mjs';
import { icon, pixelWord } from './glyphs.mjs';
import { streaks } from './data.mjs';

const W = 1280;
const HORIZON = 392;
const PX = 8;

const PALETTE = {
  dark: {
    sky: ['#0C0710', '#1C0A14', '#3A0E16', '#6A1619'],
    disc: '#FFE3CF', far: '#4A1216', near: '#2B0A0E', rock: '#1A070A', palm: '#120507', tomb: '#FFB38A',
    sail: '#FBF3EC', sailShade: '#E5C9BC', hull: '#E1141A', water: '#1A090B', name: '#FF5A5E', text: '#FBF3EC', muted: '#D9B9B0', life: '#FBF3EC',
  },
  light: {
    sky: ['#FFF4E8', '#FFE1CC', '#FFC4A6', '#FF9F84'],
    disc: '#E1141A', far: '#E98B68', near: '#C65A41', rock: '#7F2A22', palm: '#4A1512', tomb: '#FFF4E8',
    sail: '#FFFFFF', sailShade: '#F3D9CB', hull: '#7A0A0F', water: '#FBE5DC', name: '#C80F15', text: '#1E0B0C', muted: '#6B3A33', life: '#4A1512',
  },
};

const box = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" shape-rendering="crispEdges"/>`;

// A stepped hill: one path whose top edge follows height(x), snapped to the grid.
function ridge(height, fill) {
  let d = `M0 ${HORIZON}`;
  for (let x = 0; x < W; x += PX) d += `V${HORIZON - Math.max(0, Math.round(height(x) / PX)) * PX}h${PX}`;
  return `<path d="${d}V${HORIZON}z" fill="${fill}"/>`;
}

// Draws rows of text as squares, so small sprites stay readable here.
function sprite(rows, x, y, size, colors) {
  let out = '';
  rows.forEach((row, j) => {
    for (let i = 0, n; i < row.length; i += n) {
      n = 1;
      while (row[i + n] === row[i]) n++;
      if (colors[row[i]]) out += box(x + i * size, y + j * size, n * size, size, colors[row[i]]);
    }
  });
  return out;
}

const PALM = [
  '...##.....##...',
  '.#####...#####.',
  '##...##.##...##',
  '#..#########..#',
  '..###.###.###..',
  '.##...###...##.',
  '.#....###....#.',
  '.......##......',
  '.......##......',
  '.......##......',
  '......##.......',
  '......##.......',
  '......##.......',
  '.....##........',
  '.....##........',
  '.....##........',
];

const FELUCCA = [
  '...........m........',
  '..........ss........',
  '.........sss........',
  '........ssst........',
  '.......sssst........',
  '......ssssst........',
  '.....sssssst........',
  '....ssssssst........',
  '...sssssssst........',
  '..ssssssssst........',
  '.ssssssssssm........',
  '...........m........',
  'hh.........m......hh',
  '.hhhhhhhhhhhhhhhhhh.',
  '..hhhhhhhhhhhhhhhh..',
];

export async function header({ config, data, mode, theme: t }) {
  const p = PALETTE[mode];
  const c = new Card({ id: 'header', width: W, height: 616, mode, theme: t });
  let b = `<defs><clipPath id="header-clip"><rect x="1" y="1" width="${W - 2}" height="614" rx="18"/></clipPath></defs><g clip-path="url(#header-clip)">`;

  // Sky in flat bands, then the moon or sun.
  p.sky.forEach((fill, i) => (b += box(0, i * 98, W, 98, fill)));
  const disc = [3, 5, 6, 7, 7, 7, 7, 6, 5, 3];
  disc.forEach((half, j) => (b += box(1096 - half * PX, 200 + j * PX, half * 2 * PX, PX, p.disc)));

  // One star or bird per public repository. The busier the repository, the bigger it is.
  const repos = Object.values(data.repos);
  repos.forEach((repo, i) => {
    // Scattered, but the same on every render: one column each, at a jumbled height.
    const x = 846 + i * (396 / repos.length) + ((i * 37) % 11);
    const y = 30 + Math.round(Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1 * 150);
    const s = repo.commits > 50 ? 7 : repo.commits > 5 ? 5 : 3;
    const shape = mode === 'dark'
      ? box(r2(x), y, s, s, p.life)
      : `<path d="M${r2(x)} ${y}l${s} ${s * 0.7}l${s} -${s * 0.7}" fill="none" stroke="${p.life}" stroke-width="2"/>`;
    const frames = mode === 'dark' ? '0%,100%{opacity:1}50%{opacity:.35}' : '0%,100%{transform:translate(0,0)}50%{transform:translate(10px,-4px)}';
    b += `<g ${c.loop('life', frames, 3 + (i % 5), -i * 0.7)}>${shape}</g>`;
  });

  // West bank: far dunes, then the hill with the domed tomb of Qubbet el-Hawa, then the near bank.
  b += ridge((x) => 54 + 26 * Math.sin(x / 150) + 14 * Math.sin(x / 61 + 1), p.far);
  b += ridge((x) => 118 * Math.exp(-(((x - 800) / 190) ** 2)), p.near);
  const ty = HORIZON - 120;
  b += box(776, ty - 16, 48, 24, p.near) + box(784, ty - 24, 32, 8, p.near) + box(792, ty - 32, 16, 8, p.near) + box(796, ty - 8, 8, 16, p.tomb);
  for (let i = 0; i < 6; i++) b += box(700 + i * 32, HORIZON - 64 + (i % 2) * 8, 8, 8, p.tomb);
  b += ridge((x) => 14 + 9 * Math.sin(x / 47) + (x > 1090 ? (x - 1090) / 5 : 0) + (x < 190 ? (190 - x) / 6 : 0), p.rock);
  for (const [x, size] of [[40, 8], [132, 6], [1130, 7], [1200, 6]]) b += sprite(PALM, x, HORIZON - 16 * size - 10, size, { '#': p.palm });

  // Name and role.
  const { cells } = pixelWord(config.name);
  const g = 18;
  for (const [x, y] of cells) b += `<rect x="${64 + x * g}" y="${48 + y * g}" width="${g - 3}" height="${g - 3}" rx="3" fill="${p.name}" ${c.anim('pop', 0.2 + x * 0.025)}/>`;
  b += c.text(64, 214, config.role, { size: 23, weight: 700, fill: p.text });
  b += icon('pin', 62, 229, 24, p.name) + c.text(96, 248, config.location, { size: 20, fill: p.muted });
  const at = 96 + textWidth(config.location, 20) + 34;
  b += icon('github', at, 229, 23, p.name) + c.text(at + 34, 248, '@' + config.username, { size: 20, fill: p.muted });

  // The river. Rows drift by a few pixels in turn, which reads as water and leaves the squares readable.
  const st = streaks(data.calendar);
  const byDate = new Map(data.calendar.map((d) => [d.date, d]));
  const last = new Date(st.last + 'T00:00:00Z');
  const start = last.getTime() - (last.getUTCDay() + 52 * 7) * 86400000;
  const pitch = 24;
  b += box(0, HORIZON, W, 616 - HORIZON, p.water);
  let total = 0;
  for (let d = 0; d < 7; d++) {
    let row = '';
    for (let w = 0; w < 53; w++) {
      const date = new Date(start + (w * 7 + d) * 86400000).toISOString().slice(0, 10);
      if (date > st.last) continue;
      const day = byDate.get(date);
      total += day?.count ?? 0;
      row += `<rect x="${5 + w * pitch}" y="${HORIZON + 6 + d * pitch}" width="21" height="19" rx="4" fill="${t.squares[day?.level ?? 0]}"/>`;
    }
    const s = d % 2 ? 4 : -4;
    b += `<g ${c.loop(d % 2 ? 'rippleA' : 'rippleB', `0%,100%{transform:translateX(0)}50%{transform:translateX(${s}px)}`, 5 + d * 0.4, 0)}>${row}</g>`;
  }

  // Two feluccas. Each is drawn mid-river, so it is still in the picture when motion is off.
  const boat = (x, y, size) => sprite(FELUCCA, x, y - 15 * size, size, { s: p.sail, t: p.sailShade, m: p.palm, h: p.hull });
  const bob = '0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}';
  b += `<g ${c.loop('sailFar', '0%{transform:translateX(900px)}100%{transform:translateX(-620px)}', 95, -42)}>${boat(500, HORIZON + 14, 4)}</g>`;
  b += `<g ${c.loop('sailNear', '0%{transform:translateX(-1080px)}100%{transform:translateX(420px)}', 70, -46)}><g ${c.loop('bob', bob, 4, 0)}>${boat(900, HORIZON + 78, 8)}</g></g>`;

  const things = mode === 'dark' ? 'star' : 'bird';
  b += c.text(40, 596, `the river is my last year: ${total.toLocaleString('en-US')} contributions, one square a day`, { size: 18, fill: p.muted });
  b += c.text(1240, 596, `${repos.length} ${things}s, one per public repo`, { size: 18, fill: p.muted, anchor: 'end' });
  b += '</g>';

  return c.render(b, {
    title: `${config.name}: ${config.role}`,
    desc: `Pixel scene of the Nile at Aswan with feluccas sailing past the west bank. The river is made of ${total.toLocaleString('en-US')} contributions from the last year. ${config.name}, ${config.role}, based in ${config.location}.`,
  });
}

// How ODM downloads a file, played out with four connections of different speeds.
export async function download({ theme: t }) {
  const c = new Card({ id: 'download', width: 1280, height: 372, theme: t });
  let b = c.titleRow('~/odm', 'how my download manager splits one file');
  const N = 100;
  const speeds = [15, 7, 4, 9]; // blocks per second
  const parts = speeds.map((speed, i) => ({ conn: i, at: i * 25, end: (i + 1) * 25, time: 0.4, speed }));
  const blocks = [];
  const steals = [];
  // Always advance the connection whose next block lands first. An idle one takes half of the largest remainder.
  while (blocks.length < N) {
    const busy = parts.filter((q) => q.at < q.end);
    const q = busy.reduce((m, z) => (z.time + 1 / z.speed < m.time + 1 / m.speed ? z : m));
    q.time += 1 / q.speed;
    blocks.push({ i: q.at++, conn: q.conn, time: q.time });
    if (q.at < q.end) continue;
    const big = parts.reduce((m, z) => (z.end - z.at > m.end - m.at ? z : m));
    if (big.end - big.at < 4) continue;
    const mid = big.at + Math.ceil((big.end - big.at) / 2);
    Object.assign(q, { at: mid, end: big.end });
    big.end = mid;
    steals.push({ i: mid, conn: q.conn, time: q.time });
  }
  const colors = [t.squares[4], t.squares[3], t.squares[2], t.muted];
  const frames = '0%{opacity:0}3%,72%{opacity:1}76%,100%{opacity:0}';
  const x0 = 40;
  for (let i = 0; i < N; i++) b += `<rect x="${x0 + i * 12}" y="100" width="10" height="56" rx="2" fill="${t.empty}"/>`;
  for (const k of blocks) b += `<rect x="${x0 + k.i * 12}" y="100" width="10" height="56" rx="2" fill="${colors[k.conn]}" ${c.loop('fill', frames, 14, k.time)}/>`;
  for (const s of steals) b += `<path d="M${x0 + s.i * 12 - 1} 82v18" stroke="${colors[s.conn]}" stroke-width="4" ${c.loop('fill', frames, 14, s.time)}/>`;
  colors.forEach((fill, i) => {
    b += `<rect x="${40 + i * 190}" y="178" width="16" height="16" rx="3" fill="${fill}"/>` + c.text(66 + i * 190, 193, `connection ${i + 1}`, { size: 18, fill: t.muted });
  });
  [
    ['split', 'Cut the file into ranges and fetch them in parallel, up to 32 connections.'],
    ['steal', 'A connection that finishes early takes over part of what is left elsewhere.'],
    ['resume', 'Progress lives in SQLite, so a crash picks up where it stopped.'],
  ].forEach(([key, line], i) => {
    b += c.text(40, 250 + i * 40, key, { size: 21, weight: 700, fill: t.strong }) + c.text(160, 250 + i * 40, line, { size: 21 });
  });
  return c.render(b, {
    title: 'How ODM downloads a file',
    desc: 'ODM splits a file into ranges and fetches them in parallel, up to 32 connections. A connection that finishes early takes over part of what is left elsewhere. Progress is stored in SQLite, so a crash resumes where it stopped.',
  });
}
