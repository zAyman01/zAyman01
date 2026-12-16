// Reads public GitHub data for the profile cards and saves it to profile/data/github.json.
// Needs GITHUB_TOKEN. Commits, PRs and repos count only public work, so a personal token and the Actions token agree.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(path.join(here, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.error('fetch: GITHUB_TOKEN is not set.');
  process.exit(1);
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
  `query($login: String!, $prs: String!) {
    user(login: $login) {
      id login createdAt
    }
    search(query: $prs, type: ISSUE) { issueCount }
  }`,
  { login, prs: `author:${login} type:pr is:merged is:public` },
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
            name isFork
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

// The user's commits on the default branch of each public repository, newest first.
const commits = [];
for (const repo of repos.filter((r) => !r.isFork)) {
  let cursor = null;
  do {
    const d = await gql(
      `query($login: String!, $name: String!, $author: ID!, $after: String) {
        repository(owner: $login, name: $name) {
          defaultBranchRef { target { ... on Commit {
            history(first: 100, after: $after, author: { id: $author }) {
              pageInfo { hasNextPage endCursor }
              nodes { oid messageHeadline authoredDate parents { totalCount } }
            }
          } } }
        }
      }`,
      { login, name: repo.name, author: user.id, after: cursor },
    );
    const page = d.repository.defaultBranchRef?.target.history;
    if (!page) break; // empty repository
    for (const n of page.nodes) {
      commits.push({
        repo: repo.name,
        sha: n.oid.slice(0, 7),
        message: n.messageHeadline,
        date: new Date(n.authoredDate).toISOString(),
        merge: n.parents.totalCount > 1,
      });
    }
    cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (cursor);
}
commits.sort((a, b) => b.date.localeCompare(a.date));

// Contribution calendar, one calendar year at a time since the account was created.
const days = [];
const created = new Date(user.createdAt);
const now = new Date();
for (let year = created.getUTCFullYear(); year <= now.getUTCFullYear(); year++) {
  const from = new Date(Math.max(Date.UTC(year, 0, 1), created.getTime()));
  const to = new Date(Math.min(Date.UTC(year, 11, 31, 23, 59, 59), now.getTime()));
  const d = await gql(
    `query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        contributionsCollection(from: $from, to: $to) {
          contributionCalendar {
            weeks { contributionDays { date contributionCount contributionLevel } }
          }
        }
      }
    }`,
    { login, from: from.toISOString(), to: to.toISOString() },
  );
  const c = d.user.contributionsCollection;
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
  createdAt: user.createdAt,
  totals: {
    mergedPrs: userData.search.issueCount,
    repos: repos.length,
  },
  languages: [...langSizes.values()].sort((a, b) => b.size - a.size),
  repos: Object.fromEntries(
    repos.map((r) => [
      r.name.toLowerCase(),
      { name: r.name, language: r.primaryLanguage?.name ?? null, commits: commits.filter((c) => c.repo === r.name).length },
    ]),
  ),
  commits,
  calendar,
};

const dataDir = path.join(here, 'data');
await mkdir(dataDir, { recursive: true });
await writeFile(path.join(dataDir, 'github.json'), JSON.stringify(out, null, 2));

console.log(
  `fetch: saved ${calendar.length} days, ${repos.length} repos, ${commits.length} commits, ${out.languages.length} languages for ${login}`,
);
