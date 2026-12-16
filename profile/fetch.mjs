// Reads public GitHub data for the profile cards and saves it to profile/data/github.json.
// Needs GITHUB_TOKEN. Without it, prints a message and exits cleanly (render.mjs then uses sample data).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(path.join(here, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('fetch: GITHUB_TOKEN is not set, skipping. The cards will use sample data.');
  process.exit(0);
}

async function gql(query, variables) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'profile-cards',
      },
      body: JSON.stringify({ query, variables }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && !body.errors) return body.data;
    if (attempt >= 3) {
      throw new Error(`GraphQL ${res.status}: ${JSON.stringify(body.errors ?? body).slice(0, 500)}`);
    }
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
}

const login = config.username;

const userData = await gql(
  `query($login: String!) {
    user(login: $login) {
      login name avatarUrl createdAt
      followers { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
    }
  }`,
  { login },
);
const user = userData.user;
if (!user) throw new Error(`User ${login} not found`);

// Public repositories the user owns, with stars and language sizes.
const repos = [];
let after = null;
do {
  const d = await gql(
    `query($login: String!, $after: String) {
      user(login: $login) {
        repositories(first: 100, after: $after, ownerAffiliations: OWNER, privacy: PUBLIC) {
          pageInfo { hasNextPage endCursor }
          nodes {
            name url isFork stargazerCount
            primaryLanguage { name color }
            languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
              edges { size node { name color } }
            }
          }
        }
      }
    }`,
    { login, after },
  );
  const page = d.user.repositories;
  repos.push(...page.nodes);
  after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (after);

// Contribution calendar and commit counts, one calendar year at a time since the account was created.
const days = [];
let commits = 0;
const created = new Date(user.createdAt);
const now = new Date();
for (let year = created.getUTCFullYear(); year <= now.getUTCFullYear(); year++) {
  const from = new Date(Math.max(Date.UTC(year, 0, 1), created.getTime()));
  const to = new Date(Math.min(Date.UTC(year, 11, 31, 23, 59, 59), now.getTime()));
  const d = await gql(
    `query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        contributionsCollection(from: $from, to: $to) {
          totalCommitContributions
          restrictedContributionsCount
          contributionCalendar {
            weeks { contributionDays { date contributionCount contributionLevel } }
          }
        }
      }
    }`,
    { login, from: from.toISOString(), to: to.toISOString() },
  );
  const c = d.user.contributionsCollection;
  commits += c.totalCommitContributions;
  for (const w of c.contributionCalendar.weeks) {
    for (const day of w.contributionDays) days.push(day);
  }
}

const levelMap = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const seen = new Set();
const calendar = days
  .filter((d) => (seen.has(d.date) ? false : seen.add(d.date)))
  .sort((a, b) => a.date.localeCompare(b.date))
  .map((d) => ({ date: d.date, count: d.contributionCount, level: levelMap[d.contributionLevel] ?? 0 }));

const langSizes = new Map();
for (const r of repos.filter((r) => !r.isFork)) {
  for (const e of r.languages.edges) {
    const cur = langSizes.get(e.node.name) ?? { name: e.node.name, color: e.node.color, size: 0 };
    cur.size += e.size;
    langSizes.set(e.node.name, cur);
  }
}

const out = {
  fetchedAt: now.toISOString(),
  login: user.login,
  name: user.name,
  avatarUrl: user.avatarUrl,
  createdAt: user.createdAt,
  totals: {
    commits,
    prs: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars: repos.filter((r) => !r.isFork).reduce((s, r) => s + r.stargazerCount, 0),
    repos: repos.length,
    followers: user.followers.totalCount,
  },
  languages: [...langSizes.values()].sort((a, b) => b.size - a.size),
  repos: Object.fromEntries(
    repos.map((r) => [
      r.name.toLowerCase(),
      { name: r.name, url: r.url, stars: r.stargazerCount, language: r.primaryLanguage?.name ?? null },
    ]),
  ),
  calendar,
};

const dataDir = path.join(here, 'data');
await mkdir(dataDir, { recursive: true });
await writeFile(path.join(dataDir, 'github.json'), JSON.stringify(out, null, 2));

// The avatar is a fallback for the header when profile/photo.jpg is missing.
try {
  const res = await fetch(`${user.avatarUrl}${user.avatarUrl.includes('?') ? '&' : '?'}s=460`);
  if (res.ok) await writeFile(path.join(dataDir, 'avatar.png'), Buffer.from(await res.arrayBuffer()));
} catch (err) {
  console.log(`fetch: could not download the avatar (${err.message})`);
}

console.log(
  `fetch: saved ${calendar.length} days, ${repos.length} repos, ${out.languages.length} languages for ${login}`,
);
