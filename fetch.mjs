// Reads my PUBLIC GitHub data through the GraphQL API and saves it to
// profile/data/github.json. With no GITHUB_TOKEN it says so and exits cleanly.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(path.join(here, "config.json"), "utf8"));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log("fetch: GITHUB_TOKEN is not set, skipping. The cards will use sample data (clearly labelled).");
  process.exit(0);
}

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "profile-cards" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

const login = config.username;

try {
  // 1. profile basics + the last-12-months contribution calendar
  const basics = await gql(
    `query($login:String!){
      user(login:$login){
        login name createdAt
        followers{ totalCount }
        pullRequests{ totalCount }
        issues{ totalCount }
        repositories(ownerAffiliations:OWNER, isFork:false, privacy:PUBLIC){ totalCount }
        contributionsCollection{
          contributionCalendar{
            totalContributions
            weeks{ contributionDays{ date contributionCount } }
          }
        }
      }
    }`, { login });
  const u = basics.user;

  // 2. lifetime commits: contributionsCollection only covers 1 year at a time
  const startYear = new Date(u.createdAt).getUTCFullYear();
  const nowYear = new Date().getUTCFullYear();
  let commits = 0;
  for (let y = startYear; y <= nowYear; y++) {
    const from = `${y}-01-01T00:00:00Z`;
    const to = y === nowYear ? new Date().toISOString() : `${y}-12-31T23:59:59Z`;
    const d = await gql(
      `query($login:String!,$from:DateTime!,$to:DateTime!){
        user(login:$login){ contributionsCollection(from:$from,to:$to){ totalCommitContributions } }
      }`, { login, from, to });
    commits += d.user.contributionsCollection.totalCommitContributions;
  }

  // 3. repos: stars + language sizes (paged)
  let stars = 0;
  const langs = {};
  const repos = [];
  let after = null;
  for (;;) {
    const d = await gql(
      `query($login:String!,$after:String){
        user(login:$login){
          repositories(first:50, after:$after, ownerAffiliations:OWNER, isFork:false, privacy:PUBLIC){
            pageInfo{ hasNextPage endCursor }
            nodes{
              nameWithOwner stargazerCount
              primaryLanguage{ name }
              languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name color } } }
            }
          }
        }
      }`, { login, after });
    const page = d.user.repositories;
    for (const r of page.nodes) {
      stars += r.stargazerCount;
      repos.push({ name: r.nameWithOwner, stars: r.stargazerCount, language: r.primaryLanguage?.name ?? null });
      for (const e of r.languages.edges) {
        langs[e.node.name] ??= { size: 0, color: e.node.color };
        langs[e.node.name].size += e.size;
      }
    }
    if (!page.pageInfo.hasNextPage) break;
    after = page.pageInfo.endCursor;
  }

  const days = u.contributionsCollection.contributionCalendar.weeks.flatMap((w) =>
    w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })));

  const out = {
    fetchedAt: new Date().toISOString(),
    login: u.login,
    followers: u.followers.totalCount,
    totals: {
      commits,
      pullRequests: u.pullRequests.totalCount,
      issues: u.issues.totalCount,
      stars,
      repos: u.repositories.totalCount,
    },
    contributions: { total: u.contributionsCollection.contributionCalendar.totalContributions, days },
    languages: Object.entries(langs).map(([name, v]) => ({ name, size: v.size, color: v.color })).sort((a, b) => b.size - a.size),
    repos,
  };

  await mkdir(path.join(here, "data"), { recursive: true });
  await writeFile(path.join(here, "data", "github.json"), JSON.stringify(out, null, 2));
  console.log(`fetch: saved profile/data/github.json (${days.length} days, ${repos.length} repos).`);
} catch (err) {
  // never fail the whole workflow because of a hiccup: keep the last good data if there is any
  console.log(`fetch: could not read GitHub data (${err.message}). Keeping whatever is already saved.`);
  process.exit(0);
}
