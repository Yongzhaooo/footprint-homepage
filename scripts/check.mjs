// SPDX-License-Identifier: GPL-3.0-or-later
// Repository check: unit assertions plus a full build of the example content.
// Usage: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { cleanXhs } from './lib/sources.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
assert.equal(cleanXhs('a[完啦R]b'), 'ab', 'sticker codes are removed');
assert.equal(cleanXhs('x #里斯本[话题]# #咖啡[话题]#'), 'x', 'topic tags are removed');
assert.equal(cleanXhs('a  \n\n\n\nb'), 'a\n\nb', 'blank runs collapse');

const out = path.join(ROOT, '.cache/check-dist');
execFileSync(process.execPath, [path.join(ROOT, 'scripts/build.mjs'), '--content', path.join(ROOT, 'example'), '--out', out], { stdio: 'inherit' });
for (const f of ['index.html', 'app.js', 'guide.js', 'pixel.js', 'data/site.json', 'data/posts.json', 'data/places.json', 'data/map.json', 'data.json']) {
  assert.ok(fs.existsSync(path.join(out, f)), `${f} is built`);
}
const index = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
assert.ok(!/__V__|\{\{\w+\}\}|<!--custom-css-->/.test(index), 'index.html has no unfilled tokens');
assert.match(index, /<title>Ada Example · Homepage<\/title>/);
for (const f of ['app.js', 'guide.js']) assert.ok(!fs.readFileSync(path.join(out, f), 'utf8').includes('__V__'), `${f} is versioned`);
const posts = JSON.parse(fs.readFileSync(path.join(out, 'data/posts.json'), 'utf8')).posts;
for (const p of posts) for (const im of p.images) assert.ok(fs.existsSync(path.join(out, im.src)), `${im.src} exists`);

// The build refuses posts that point at an unknown zone.
const bad = path.join(ROOT, '.cache/check-bad');
fs.rmSync(bad, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'example'), bad, { recursive: true });
const p = JSON.parse(fs.readFileSync(path.join(bad, 'posts.json'), 'utf8'));
p.posts[0].zone = 'nowhere';
fs.writeFileSync(path.join(bad, 'posts.json'), JSON.stringify(p));
assert.throws(() => execFileSync(process.execPath, [path.join(ROOT, 'scripts/build.mjs'), '--content', bad, '--out', path.join(ROOT, '.cache/check-bad-dist')], { stdio: 'pipe' }));
console.log('check passed');

// Post text layout: headings, photo refs, bullets with labels, rules and joined lines.
const { postBlocks } = await import('../site/post-text.js');
assert.deepEqual(postBlocks('1. Café Uno\nP2-4\n• 地址：Main St 1\n• Order: espresso\n\n----\nline a\nline b\nsee https://x.y'), [
  { type: 'h', text: '1. Café Uno' },
  { type: 'ref', text: 'P2-4', n: 2 },
  { type: 'ul', items: [{ key: '地址', text: 'Main St 1' }, { key: 'Order', text: 'espresso' }] },
  { type: 'hr' },
  { type: 'p', lines: [{ key: null, text: 'line a' }, { key: null, text: 'line b' }, { key: null, text: 'see https://x.y' }] },
]);
assert.equal(postBlocks('10:30 open').length, 1);
assert.deepEqual(postBlocks('Café Dos\nP5').map((b) => b.type), ['h', 'ref']);
assert.equal(postBlocks('10:30 open')[0].lines[0].key, null);
