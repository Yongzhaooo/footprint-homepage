// SPDX-License-Identifier: GPL-3.0-or-later
// Write the live GitHub snapshot (data.json) that the work zone reads: the account's public pull
// requests and star counts of the repositories they went to. Run it on a timer next to the site.
// Usage: node scripts/sync-github-prs.mjs --account <github user> --out <site>/data.json
// Anonymous API calls only, so private pull requests can never appear. GITHUB_TOKEN, if set, only
// raises the rate limit; keep it a token without private-repo scope.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values: opt } = parseArgs({ options: { account: { type: 'string' }, out: { type: 'string' } } });
if (!opt.account || !opt.out) { console.error('usage: sync-github-prs.mjs --account USER --out data.json'); process.exit(2); }
const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'homepage-with-footprint-mascot-sync', 'X-GitHub-Api-Version': '2022-11-28' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
const api = async (p) => {
  const res = await fetch(`https://api.github.com${p}`, { headers });
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${p}`);
  return res.json();
};

const items = [];
for (let page = 1; ; page++) {
  const r = await api(`/search/issues?q=${encodeURIComponent(`type:pr author:${opt.account} is:public`)}&per_page=100&page=${page}`);
  items.push(...r.items);
  // shortcut: GitHub Search returns at most 1,000 results; split the query by date past that.
  if (items.length >= Math.min(r.total_count, 1000) || !r.items.length) break;
}
const contributions = items.map((i) => ({
  repository: i.repository_url.split('/repos/')[1], number: i.number, title: i.title, url: i.html_url,
  state: i.pull_request?.merged_at ? 'merged' : i.state, created_at: i.created_at, updated_at: i.updated_at,
  merged_at: i.pull_request?.merged_at || null,
})).sort((a, b) => (b.merged_at || b.created_at).localeCompare(a.merged_at || a.created_at));

const repository_metadata = [];
for (const repository of [...new Set(contributions.map((c) => c.repository))]) {
  try { repository_metadata.push({ repository, stars: (await api(`/repos/${repository}`)).stargazers_count }); }
  catch { /* keep going; the page just omits the star count */ }
}
const snapshot = { github: { observed_at: new Date().toISOString(), contributions, repository_metadata } };
const tmp = `${opt.out}.tmp`;
fs.mkdirSync(path.dirname(path.resolve(opt.out)), { recursive: true });
fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 1));
fs.renameSync(tmp, opt.out); // atomic: readers never see a half-written file
console.log(`${contributions.length} pull requests, ${repository_metadata.length} repositories → ${opt.out}`);
