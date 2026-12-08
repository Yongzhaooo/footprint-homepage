// SPDX-License-Identifier: GPL-3.0-or-later
// Precompute the pixel land grid for the footprint map.
// Usage: node scripts/build-map.mjs [--content example]
// Reads <content>/places.json (first country = home) and optional site.json "map.bounds"
// ({ west, east, south, north, step } in degrees); writes <content>/map.json as rows of
// run-length codes: '.' sea, 'a' land, 'b' home country, 'c' visited.
//
// Borders: Natural Earth 1:10m Admin-0 countries in China's worldview (Taiwan, Zangnan and the
// South China Sea islands drawn as China; Hong Kong and Macao coloured with China). Public domain;
// pinned to one commit and cached in .cache/. A world-sized grid at step 0.25 takes several minutes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { geoContains } from 'd3-geo';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { values: opt } = parseArgs({ options: { content: { type: 'string', default: path.join(ROOT, 'example') } } });
const content = path.resolve(opt.content);
const places = JSON.parse(fs.readFileSync(path.join(content, 'places.json'), 'utf8'));
const site = JSON.parse(fs.readFileSync(path.join(content, 'site.json'), 'utf8'));
const B = { west: -12, east: 132, south: 18, north: 71, step: 0.25, ...site.map?.bounds };

const NE_COMMIT = 'ca96624a56bd078437bca8184e78163e5039ad19';
const NE_FILE = path.join(ROOT, '.cache/ne_10m_admin_0_countries_chn.geojson');
if (!fs.existsSync(NE_FILE)) {
  const res = await fetch(`https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NE_COMMIT}/geojson/ne_10m_admin_0_countries_chn.geojson`);
  if (!res.ok) throw new Error(`Natural Earth download failed: ${res.status}`);
  fs.mkdirSync(path.dirname(NE_FILE), { recursive: true });
  fs.writeFileSync(NE_FILE, Buffer.from(await res.arrayBuffer()));
}
const world = JSON.parse(fs.readFileSync(NE_FILE, 'utf8'));
const SAR = { 344: '156', 446: '156' }; // Hong Kong and Macao are drawn as China
const isoOf = (p) => SAR[p.ISO_N3_EH] || SAR[p.ISO_N3] || (p.ISO_N3_EH !== '-99' ? p.ISO_N3_EH : p.ISO_N3);

function bbox(g) {
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  const walk = (c) => (typeof c[0] === 'number'
    ? (x0 = Math.min(x0, c[0]), x1 = Math.max(x1, c[0]), y0 = Math.min(y0, c[1]), y1 = Math.max(y1, c[1]))
    : c.forEach(walk));
  walk(g.coordinates);
  return [x0, y0, x1, y1];
}
const countries = world.features.filter((f) => f.geometry).map((f) => {
  const [x0, y0, x1, y1] = bbox(f.geometry);
  const i = places.countries.findIndex((v) => v.id === isoOf(f.properties)); // ISO 3166-1 numeric
  return { f, x0, y0, x1, y1, code: i < 0 ? 1 : i === 0 ? 2 : 3 };
});

const cols = Math.round((B.east - B.west) / B.step);
const rows = Math.round((B.north - B.south) / B.step);
const out = [];
for (let r = 0; r < rows; r++) {
  const lat = B.north - (r + 0.5) * B.step;
  let line = '', prev = -1, run = 0;
  const push = () => { if (run) line += (prev ? String.fromCharCode(96 + prev) : '.') + (run > 1 ? run : '') + ' '; };
  for (let c = 0; c < cols; c++) {
    const lon = B.west + (c + 0.5) * B.step;
    let v = 0;
    for (const k of countries) {
      if (lon < k.x0 || lon > k.x1 || lat < k.y0 || lat > k.y1) continue;
      if (geoContains(k.f, [lon, lat])) { v = k.code; break; }
    }
    if (v === prev) run++; else { push(); prev = v; run = 1; }
  }
  push();
  out.push(line.trim());
}
fs.writeFileSync(path.join(content, 'map.json'), JSON.stringify({ bounds: B, cols, rows, countries: places.countries.map((v) => v.name), rows_rle: out }));
console.log(`map ${cols}x${rows} written to ${path.join(content, 'map.json')}`);
