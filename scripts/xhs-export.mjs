#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Export one Xiaohongshu (RedNote) user's notes through a logged-in browser profile.
// Usage: node xhs-export.mjs --user <profile id> [--out xhs-export] [--profile .cache/xhs-profile]
//        [--channel chromium|chrome|msedge] [--max N] [--login-timeout 600] [--headless]
// Notes already in notes.json are not fetched again; their like counts are refreshed from the list.
// Exit codes: 4 not logged in (run once without --headless and scan the QR code), 5 captcha suspected.
// Run from a directory where `playwright` is installed (npm i -D playwright). Export only your own
// account, or one whose owner agreed. The profile directory holds login cookies: keep it out of git.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';

const { values: opt } = parseArgs({ options: {
  user: { type: 'string' },
  out: { type: 'string', default: 'xhs-export' },
  profile: { type: 'string', default: '.cache/xhs-profile' },
  channel: { type: 'string', default: 'chromium' },
  max: { type: 'string' },
  'login-timeout': { type: 'string', default: '600' },
  headless: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
} });
if (opt.help || !/^[0-9a-f]{24}$/.test(opt.user || '')) {
  console.error('usage: node xhs-export.mjs --user <24-hex profile id> [--out DIR] [--profile DIR] [--channel chromium|chrome|msedge] [--max N] [--login-timeout SECONDS]');
  process.exit(opt.help ? 0 : 2);
}
// Resolve playwright from the current project.
let chromium;
try { ({ chromium } = createRequire(path.join(process.cwd(), 'noop.js'))('playwright')); }
catch { console.error('playwright not found: run `npm i -D playwright` in the current directory first'); process.exit(3); }

const MAX = opt.max ? Number(opt.max) : Infinity;
const LOGIN_TIMEOUT_MS = Number(opt['login-timeout']) * 1000;
const MISS_LIMIT = 5; // consecutive empty detail pages usually mean a slider captcha
fs.mkdirSync(opt.out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const PROFILE_URL = `https://www.xiaohongshu.com/user/profile/${opt.user}`;

const ctx = await chromium.launchPersistentContext(path.resolve(opt.profile), {
  headless: !!opt.headless, channel: opt.channel, viewport: { width: 1280, height: 900 }, locale: 'zh-CN',
});
const page = ctx.pages()[0] || (await ctx.newPage());
const finish = async (code) => { await ctx.close().catch(() => {}); process.exit(code); };

// Page data sits in a Vue store on window.__INITIAL_STATE__; refs are unwrapped by hand.
const readList = () => page.evaluate(() => {
  const un = (x) => (x && x.__v_isRef ? x.value : x);
  const u = un(window.__INITIAL_STATE__?.user) || {};
  const notes = (un(u.notes) || []).map(un).flat();
  const q = (un(u.noteQueries) || [])[0] || {};
  return {
    hasMore: q.hasMore,
    notes: notes.map((n) => ({ id: n.noteCard?.noteId || n.id, xsec: n.noteCard?.xsecToken || n.xsecToken,
      title: n.noteCard?.displayTitle, type: n.noteCard?.type, likes: n.noteCard?.interactInfo?.likedCount })),
  };
});

await page.goto(PROFILE_URL, { waitUntil: 'domcontentloaded' }).catch(() => {});
log('waiting for login: scan the QR code in the browser window if one is shown');
const loginStart = Date.now();
for (let i = 1; ; i++) {
  await sleep(3000);
  const l = await readList().catch(() => null);
  if (l?.notes?.[0]?.id) break; // anonymous visitors get titles but empty note ids
  if (Date.now() - loginStart > LOGIN_TIMEOUT_MS) { log('LOGIN_TIMEOUT: no logged-in note list'); await finish(4); }
  if (i % 10 === 0) await page.goto(PROFILE_URL, { waitUntil: 'domcontentloaded' }).catch(() => {});
}
log('logged in; loading the note list');

let list, stale = 0, last = 0;
while (true) {
  await page.mouse.wheel(0, 4000);
  await sleep(1500 + Math.random() * 1000);
  list = await readList();
  stale = list.notes.length === last ? stale + 1 : 0;
  last = list.notes.length;
  if (last >= MAX || (list.hasMore === false && stale >= 2) || stale >= 8) break;
}
const seen = new Set();
const all = list.notes.filter((n) => n.id && !seen.has(n.id) && seen.add(n.id)).slice(0, MAX);
fs.writeFileSync(path.join(opt.out, 'list.json'), JSON.stringify(all, null, 1));
log('notes in list:', all.length, 'hasMore:', list.hasMore);

const detailPath = path.join(opt.out, 'notes.json');
const details = fs.existsSync(detailPath) ? JSON.parse(fs.readFileSync(detailPath, 'utf8')) : {};
for (const n of all) if (details[n.id] && n.likes != null) details[n.id].likes = n.likes;
fs.writeFileSync(detailPath, JSON.stringify(details, null, 1));
let misses = 0;
for (const n of all) {
  if (details[n.id]) continue;
  await page.goto(`https://www.xiaohongshu.com/explore/${n.id}?xsec_token=${encodeURIComponent(n.xsec || '')}&xsec_source=pc_user`,
    { waitUntil: 'domcontentloaded' }).catch((e) => log('goto failed', e.message.split('\n')[0]));
  await sleep(2500 + Math.random() * 2000); // human pace
  const d = await page.evaluate((id) => {
    const un = (x) => (x && x.__v_isRef ? x.value : x);
    const map = un(un(window.__INITIAL_STATE__?.note)?.noteDetailMap) || {};
    const note = un(map[id])?.note;
    if (!note) return null;
    return {
      id, title: note.title, desc: note.desc, type: note.type, time: note.time, lastUpdate: note.lastUpdateTime,
      ip: note.ipLocation, tags: (note.tagList || []).map((t) => t.name),
      likes: note.interactInfo?.likedCount, collects: note.interactInfo?.collectedCount,
      images: (note.imageList || []).map((im) => ({ w: im.width, h: im.height,
        url: im.urlDefault || im.url || (im.infoList || []).find((x) => x.imageScene === 'WB_DFT')?.url })),
    };
  }, n.id).catch(() => null);
  if (!d) {
    log('no detail for', n.id, n.title);
    if (++misses >= MISS_LIMIT) { log('CAPTCHA_SUSPECTED: solve the check in the window, then rerun to resume'); await finish(5); }
    await sleep(15000);
    continue;
  }
  misses = 0;
  details[n.id] = d;
  fs.writeFileSync(detailPath, JSON.stringify(details, null, 1)); // saved per note so a rerun resumes
  log(`[${Object.keys(details).length}/${all.length}]`, d.title);
}
log('done', Object.keys(details).length, 'notes in', detailPath);
await finish(0);
