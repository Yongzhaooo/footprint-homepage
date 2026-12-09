// SPDX-License-Identifier: GPL-3.0-or-later
// Turn exported social-media notes into <content>/posts.json plus self-hosted, resized images
// (a strict CSP allows only same-origin images, and source CDN links expire).
// Usage: node scripts/build-posts.mjs --notes <notes.json> [--content example] [--source xiaohongshu]
//        [--no-images] [--suggest]
//
// notes.json: { "<id>": { title, desc, tags[], time (ms), likes, images: [{ w, h, url }] } }, the
// format scripts/xhs-export.mjs writes. Another source needs the same shape and an entry in
// lib/sources.mjs.
// Curation (only curated notes are published), in <content>/posts/:
//   curation.json         { "<id>": { "zone": "<zone id>", "city": "<place id>" } or { "skip": true } }
//   translations-en.json  { "<id>": { "title": "...", "text": "..." } }   (optional)
//   fixes.json            { "lund": "Lund" }   whole-word, case-sensitive spelling fixes for all post text (optional)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { SOURCES } from './lib/sources.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { values: opt } = parseArgs({ options: {
  notes: { type: 'string' }, content: { type: 'string', default: path.join(ROOT, 'example') },
  source: { type: 'string', default: 'xiaohongshu' }, 'no-images': { type: 'boolean' }, suggest: { type: 'boolean' },
} });

if (!opt.notes) { console.error('usage: build-posts.mjs --notes <notes.json> [--content DIR]'); process.exit(2); }
const src = SOURCES[opt.source];
if (!src) throw new Error(`unknown source ${opt.source}; known: ${Object.keys(SOURCES).join(', ')}`);

const content = path.resolve(opt.content);
const readJSON = (f, fallback) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : fallback);
const notes = Object.entries(readJSON(path.resolve(opt.notes))).map(([id, n]) => ({ id, ...n }));
const curation = readJSON(path.join(content, 'posts/curation.json'), {});
const english = readJSON(path.join(content, 'posts/translations-en.json'), {});
const fixes = Object.entries(readJSON(path.join(content, 'posts/fixes.json'), {}))
  .map(([from, to]) => [new RegExp(`(?<![\\p{Script=Latin}\\d./@#-])${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{Script=Latin}\\d/-])`, 'gu'), to]);
// Latin letters and URL characters around a word block a fix ("lund" stays inside "Lundby" or a link);
// CJK text next to it does not, so "于lund办公室" is fixed.
const fix = (t) => (t == null ? t : fixes.reduce((s, [re, to]) => s.replace(re, to), t));
const places = readJSON(path.join(content, 'places.json'), { cities: [] });
const MAX_IMAGES = 6, LONG_SIDE = 840;
const mediaDir = path.join(content, 'media', opt.source);
const rawDir = path.join(ROOT, '.cache/raw', opt.source);

// Resize with macOS sips, else ImageMagick.
function resize(input, output) {
  try { execFileSync('sips', ['-Z', String(LONG_SIDE), '-s', 'format', 'jpeg', '-s', 'formatOptions', '62', input, '--out', output], { stdio: 'ignore' }); return; } catch { /* not macOS */ }
  execFileSync('magick', [input, '-resize', `${LONG_SIDE}x${LONG_SIDE}>`, '-quality', '62', output], { stdio: 'ignore' });
}
async function image(url, name, im) {
  const raw = path.join(rawDir, name), outFile = path.join(mediaDir, `${name}.jpg`);
  if (!fs.existsSync(outFile)) {
    if (!fs.existsSync(raw)) {
      const res = await fetch(url.replace(/^http:/, 'https:'));
      if (!res.ok) return null;
      fs.writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
    }
    resize(raw, outFile);
  }
  const k = Math.min(1, LONG_SIDE / Math.max(im.w, im.h));
  return { src: `media/${opt.source}/${name}.jpg`, w: Math.round(im.w * k), h: Math.round(im.h * k) };
}

fs.mkdirSync(mediaDir, { recursive: true });
fs.mkdirSync(rawDir, { recursive: true });
const hay = (n) => `${n.title} ${n.desc} ${(n.tags || []).join(' ')}`.toLowerCase();
const guessCity = (n) => places.cities.find((c) => (c.match || [c.name, c.local]).some((w) => w && hay(n).includes(w.toLowerCase())))?.id;
const excerpt = (t, len) => t.replace(/\s+/g, ' ').slice(0, len);
const posts = [], uncurated = [];
for (const n of notes.sort((a, b) => b.time - a.time)) {
  const c = curation[n.id];
  if (!c) { uncurated.push(`${n.id} ${new Date(n.time).toISOString().slice(0, 10)} city? ${guessCity(n) || '-'}  ${n.title}`); continue; }
  if (c.skip) continue;
  const images = [];
  for (const [i, im] of (n.images || []).slice(0, MAX_IMAGES).entries()) {
    if (!im.url) continue;
    const name = `${n.id}-${i}`;
    const img = opt['no-images'] ? { src: `media/${opt.source}/${name}.jpg`, w: im.w, h: im.h } : await image(im.url, name, im);
    if (img) images.push(img);
  }
  const text = fix(src.clean(n.desc));
  const en = english[n.id];
  if (!en) console.log(`no English translation: ${n.id} ${n.title}`);
  posts.push({
    id: n.id, source: opt.source, lang: src.lang, zone: c.zone, city: c.city, url: src.url(n.id),
    title: fix(src.clean(n.title)) || text.slice(0, 24), time: n.time, likes: n.likes, excerpt: excerpt(text, 120), text, images,
    title_en: fix(en?.title), text_en: fix(en?.text), excerpt_en: en ? excerpt(fix(en.text), 200) : undefined,
  });
}
fs.writeFileSync(path.join(content, 'posts.json'), JSON.stringify({ generated_at: new Date().toISOString(), posts }, null, 1));
const byZone = Object.entries(posts.reduce((m, p) => ({ ...m, [p.zone]: (m[p.zone] || 0) + 1 }), {})).map(([z, k]) => `${z} ${k}`).join(', ');
console.log(`posts: ${posts.length} (${byZone || 'none'}); uncurated notes: ${uncurated.length}${opt.suggest ? '' : ' (--suggest lists them)'}`);
if (opt.suggest && uncurated.length) console.log(`  ${uncurated.join('\n  ')}`);
