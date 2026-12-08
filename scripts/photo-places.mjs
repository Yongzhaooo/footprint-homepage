// SPDX-License-Identifier: GPL-3.0-or-later
// List footprint candidates from a photo-geo summary that places.json does not cover yet.
// Usage: node scripts/photo-places.mjs <cities.json> [--content example] [--min 10]
// The summary is city-level only (see tools/photo-geo); keep it out of git anyway.
// Places within 30 km of each other are merged (districts, suburbs, airports) into the busiest one.
import fs from 'node:fs';
import { parseArgs } from 'node:util';

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { values: opt, positionals } = parseArgs({ allowPositionals: true, options: {
  min: { type: 'string', default: '10' }, content: { type: 'string', default: path.join(ROOT, 'example') },
} });
const src = positionals[0];
if (!src) { console.error('usage: photo-places.mjs <cities.json> [--content DIR] [--min N]'); process.exit(2); }
const places = JSON.parse(fs.readFileSync(path.join(path.resolve(opt.content), 'places.json'), 'utf8')).cities;
const { cities, geotagged } = JSON.parse(fs.readFileSync(src, 'utf8'));
const R = 30;
const km = (a, b) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
};

const groups = []; // cities arrive sorted by photo count, so each group's head is its busiest place
for (const c of cities) {
  const g = groups.find((x) => km(x.head, c) < R);
  if (g) { g.photos += c.photos; g.members.push(c.name); g.last = [g.last, c.last].sort().at(-1); }
  else groups.push({ head: c, photos: c.photos, members: [c.name], last: c.last });
}
const fresh = groups.filter((g) => g.photos >= +opt.min && !places.some((p) => km(p, g.head) < R));
console.log(`${geotagged} geotagged photos, ${groups.length} areas, ${fresh.length} not on the map (>= ${opt.min} photos):`);
for (const g of fresh) {
  const h = g.head;
  console.log(`${String(g.photos).padStart(5)}  ${h.name} (${h.country}) ${h.lat.toFixed(2)},${h.lon.toFixed(2)}  last ${g.last}  [${g.members.join(', ')}]`);
}
