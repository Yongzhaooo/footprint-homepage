// SPDX-License-Identifier: GPL-3.0-or-later
// Footprint homepage: a bilingual single-page site with a pixel footprint map, a work zone
// (timeline, cards, GitHub pull requests) and life zones fed by social-media posts.
// Data (all under data/): site.json (profile, zones, strings), site-zh.json (Chinese copy),
// posts.json (generated posts), places.json + map.json (footprint map), data.json (optional live
// GitHub snapshot from scripts/sync-github-prs.mjs). The mascot comes from guide.js.
import { STRINGS } from './i18n.js?v=__V__';
import { guideSVG } from './guide.js?v=__V__';
import { postBlocks } from './post-text.js?v=__V__';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
};
const getJSON = (url) => fetch(url, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(url))));

const savedLang = (() => { try { return localStorage.getItem('lang'); } catch { return null; } })();
const state = {
  site: {}, siteZh: {}, live: null, posts: [], places: null, map: null, zone: null, place: 'all', city: null,
  lang: savedLang || (navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'),
};
const zones = () => state.site.zones || [];
const zoneById = (id) => zones().find((z) => z.id === id);

/* ---------------- i18n ---------------- */
// UI strings: engine defaults (i18n.js) overridden by site.json "strings": { en: {...}, zh: {...} }.
const t = (key, vars = {}) => {
  const own = state.site.strings || {};
  const s = own[state.lang]?.[key] ?? STRINGS[state.lang]?.[key] ?? own.en?.[key] ?? STRINGS.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
};
// site.json is written in English; Chinese copies live in site-zh.json under the same flat key.
const S = (key, en) => (state.lang === 'zh' && state.siteZh[key]) || en;
const Z = (obj, field) => (state.lang === 'zh' && obj.zh?.[field]) || obj[field]; // inline zh fields
const fmtDate = (d) => new Date(d).toLocaleDateString(state.lang === 'zh' ? 'zh-CN' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric' });
// Posts keep their original text; an English translation (*_en) is shown when the page is in English.
const P = (p, field) => (state.lang === 'en' && p[`${field}_en`]) || p[field];

function applyStatic() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t('title');
  for (const el of $$('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of $$('[data-i18n-label]')) el.setAttribute('aria-label', t(el.dataset.i18nLabel));
  $('.pd-close').setAttribute('aria-label', t('close'));
  const prof = state.site.posts_profile;
  const [before, after] = t('life.source').split('{a}');
  $('#life-source').replaceChildren(...(prof ? [before, h('a', { href: prof.url, rel: 'noopener', text: prof.label }), after] : []));
  if (state.places) $('#map-counts').textContent = t('map.counts', { c: state.places.countries.length, n: state.places.cities.length });
}

function setLang(lang) {
  state.lang = lang;
  try { localStorage.setItem('lang', lang); } catch { /* private mode */ }
  applyStatic(); buildChrome(); renderIntro(); renderWork();
  renderPRs();
  if (state.places) buildPins();
  route({ keepScroll: true });
  if (state.city) selectCity(state.city, { zoom: false });
}

/* ---------------- Mascot ---------------- */
// guide.js returns SVG markup for a variant ('home', 'work' or a zone id), or '' for no mascot.
const mascot = (variant, label = '') => guideSVG(variant, { label }) || '';
function paintMascots(root = document) {
  for (const el of $$('[data-mascot]', root)) if (!el.firstChild) el.innerHTML = mascot(el.dataset.mascot);
}

function setGuide(key) {
  const stage = $('#guide-stage');
  if (stage.dataset.variant !== key) {
    const svg = mascot(key, t('guide.label'));
    stage.hidden = !svg;
    stage.classList.remove('hop'); void stage.offsetWidth; stage.classList.add('hop');
    stage.innerHTML = svg;
    stage.dataset.variant = key;
  }
  $('#guide-kicker').textContent = t(`guide.${key}.k`);
  $('#guide-line').textContent = t(`guide.${key}`);
  const first = zones()[0]?.id;
  const btn = (href, label, variant) => h('a', { class: 'choice', href }, h('span', { class: 'choice-mascot', 'aria-hidden': 'true', 'data-mascot': variant }), label);
  const choices = [];
  if (key === 'home') choices.push(btn('#work', t('go.work'), 'work'), first && btn(`#life/${first}`, t('go.fun'), first));
  else if (key === 'work') choices.push(first && btn(`#life/${first}`, t('go.fun2'), first), btn('#', t('go.home'), 'home'));
  else choices.push(btn('#work', t('go.switchwork'), 'work'), btn('#map', t('go.map'), 'home'));
  $('#guide-choices').replaceChildren(...choices.filter(Boolean));
  paintMascots($('#guide-choices'));
}

/* ---------------- Zone chrome (nav, doors, tabs) ---------------- */
function buildChrome() {
  const first = zones()[0]?.id;
  const life = $('[data-nav="life"]');
  life.hidden = !first;
  if (first) life.href = `#life/${first}`;
  $('#doors').replaceChildren(
    ...[{ id: 'work', color: 'var(--work)' }, ...zones()].map((z, i) => {
      const door = h('a', { class: 'door', href: z.id === 'work' ? '#work' : `#life/${z.id}` },
        h('span', { class: 'door-mascot', 'data-mascot': z.id }),
        h('span', { class: 'door-k', text: t('door.k', { n: String(i + 1).padStart(2, '0') }) }),
        h('strong', { text: t(`zone.${z.id}`) }), h('span', { text: t(`door.${z.id}`) }));
      door.style.setProperty('--door', z.color); // CSSOM, allowed by a strict CSP
      return door;
    }));
  $('#zone-tabs').replaceChildren(...zones().map((z) => h('a', { role: 'tab', href: `#life/${z.id}`, 'data-zone': z.id },
    h('span', { 'data-mascot': z.id }), h('b', { text: t(`zone.${z.id}`) }))));
  const presets = state.site.map?.presets || [];
  $('#map-tools').replaceChildren(...[{ id: 'world' }, ...presets].map((p) => h('button', {
    type: 'button', 'data-preset': p.id, 'aria-pressed': String(p.id === 'world'), text: t(`map.preset.${p.id}`) === `map.preset.${p.id}` ? p.id : t(`map.preset.${p.id}`),
    onclick: () => setPreset(p.id),
  })));
  $('#footer-links').replaceChildren(...(state.site.links || []).flatMap((l) => [' · ', h('a', { href: l.url, rel: 'noopener', text: l.label })]));
  paintMascots();
}

/* ---------------- Router ---------------- */
function route({ keepScroll = false } = {}) {
  const hash = location.hash.slice(1);
  let view = 'home', key = 'home';
  if (hash === 'work') { view = 'work'; key = 'work'; }
  else if (hash.startsWith('life') && zones().length) {
    view = 'life';
    const z = hash.split('/')[1]?.split('?')[0];
    state.zone = zoneById(z) ? z : zones()[0].id;
    state.place = new URLSearchParams(hash.split('?')[1] || '').get('place') || 'all';
    key = state.zone;
  }
  document.body.dataset.route = key;
  document.body.style.setProperty('--zone', key === 'work' ? 'var(--work)' : zoneById(key)?.color || 'var(--sea-2)');
  for (const v of $$('.view')) v.hidden = v.dataset.view !== view;
  for (const a of $$('[data-nav]')) a.toggleAttribute('aria-current', a.dataset.nav === view);
  setGuide(key);
  if (view === 'life') renderLife();
  if (keepScroll) { /* language switch: stay where the reader is */ }
  else if (view === 'home' && hash === 'map') $('#map').scrollIntoView({ behavior: 'smooth' });
  else if (view !== 'home' || !hash) window.scrollTo({ top: 0, behavior: 'smooth' });
  if (view === 'home') requestAnimationFrame(() => drawMap());
}

/* ---------------- Intro + work zone ---------------- */
function renderIntro() {
  const s = state.site;
  $('#intro').replaceChildren(
    h('p', { class: 'eyebrow', text: S('location', s.location || '') }),
    h('h1', {}, t('name'), h('br'), h('em', { text: S('tagline', s.tagline || '') })),
    h('p', { class: 'lede', text: S('intro', s.intro || '') }),
  );
}

// Each work block hides itself when it has nothing to show.
const showBlock = (sel, on) => { $(sel).closest('.block').hidden = !on; };

function renderWork() {
  const s = state.site;
  $('#timeline').replaceChildren(...(s.experience || []).map((e, i) => h('li', { class: i === 0 ? 'now' : '' },
    h('strong', { text: S(`experience.${i}.title`, e.title) }), h('span', { text: S(`experience.${i}.detail`, e.detail) }))));
  showBlock('#timeline', s.experience?.length);

  const prev = s.previous_team || {};
  // A write-up marked draft stays off the page until its owner sets draft: false.
  showBlock('#prev-team', prev.items?.length && !prev.draft);
  $('#prev-sub').textContent = S('previous_team.summary', prev.summary || '');
  $('#prev-team').replaceChildren(...(prev.items || []).map((it, i) => h('article', { class: 'card' },
    h('p', { class: 'card-k', text: S(`previous_team.items.${i}.kicker`, it.kicker) }),
    h('h3', { text: S(`previous_team.items.${i}.title`, it.title) }), h('p', { text: S(`previous_team.items.${i}.text`, it.text) }))));

  $('#highlights').hidden = !s.highlights?.length;
  $('#hl-head').hidden = !s.highlights?.length;
  $('#highlights').replaceChildren(...(s.highlights || []).map((hl) => h('article', { class: 'highlight' },
    h('p', { class: 'card-k', text: Z(hl, 'kicker') }), h('h3', { text: Z(hl, 'title') }), h('p', { text: Z(hl, 'text') }),
    h('dl', { class: 'hl-stats' }, ...(Z(hl, 'stats') || []).map(([v, k]) => h('div', {}, h('dd', { text: v }), h('dt', { text: k })))),
    h('ul', { class: 'hl-links' }, ...(hl.links || []).map((l) => h('li', {}, h('a', { href: l.url, rel: 'noopener', text: `${l.label} ↗` })))))));

  const pf = (p, k) => S(`projects.${p.id}.${k}`, p[k]);
  const projects = (s.projects || []).filter((p) => p.public !== false);
  showBlock('#projects', projects.length);
  $('#projects').replaceChildren(...projects.map((p) => h('article', { class: 'card' },
    h('p', { class: 'card-k', text: [pf(p, 'category'), pf(p, 'stage')].filter(Boolean).join(' · ') }),
    h('h3', { text: pf(p, 'name') }), h('p', { text: pf(p, 'summary') }),
    h('p', { class: 'links' }, ...(p.links || []).map((l) => h('a', { href: l.url, rel: 'noopener', text: `${l.label} ↗` }))))));
}

function renderPRs() {
  const g = state.live?.github;
  const account = state.site.github;
  showBlock('#pr-groups', account);
  if (!account) return;
  if (!g) { $('#pr-note').textContent = t('pr.unavailable'); return; }
  const featured = (r) => (state.site.featured_repos || []).some((w) => r.toLowerCase().includes(w.toLowerCase()));
  const notes = new Map((state.site.contribution_notes || []).map((n) => [`${n.repository}#${n.number}`, n]));
  const prs = (g.contributions || []).filter((p) => p.state !== 'closed');
  const meta = new Map((g.repository_metadata || []).map((m) => [m.repository, m]));
  const own = (r) => r.toLowerCase().startsWith(`${account.toLowerCase()}/`);
  const repos = [...new Set(prs.map((p) => p.repository))];
  $('#pr-stats').replaceChildren(
    ...[[t('pr.total'), prs.length], [t('pr.merged'), prs.filter((p) => p.state === 'merged').length], [t('pr.repos'), repos.length], [t('pr.upstream'), repos.filter((r) => !own(r)).length]]
      .map(([k, v]) => h('div', {}, h('dt', { text: k }), h('dd', { text: String(v) }))));
  // Upstream work first (featured, then by project stars); own repositories collapse to their latest PRs.
  const groups = repos.map((r) => ({ r, own: own(r), items: prs.filter((p) => p.repository === r) }))
    .sort((a, b) => a.own - b.own || featured(b.r) - featured(a.r) || (meta.get(b.r)?.stars || 0) - (meta.get(a.r)?.stars || 0));
  const OWN_LIMIT = 6;
  const prItem = (p) => {
    const n = notes.get(`${p.repository}#${p.number}`);
    return h('li', {},
      h('span', { class: `pill pill-${p.state}`, text: t(`state.${p.state}`) }),
      h('a', { href: p.url, rel: 'noopener', text: n?.display_title ? S(`notes.${p.repository}#${p.number}.display_title`, n.display_title) : p.title }),
      h('span', { class: 'muted', text: ` #${p.number} · ${fmtDate(p.merged_at || p.updated_at)}` }),
      n?.summary ? h('p', { class: 'pr-sum', text: S(`notes.${p.repository}#${p.number}.summary`, n.summary) }) : null);
  };
  $('#pr-groups').replaceChildren(...groups.map(({ r, own: mine, items }) => {
    const stars = meta.get(r)?.stars;
    const list = h('ul', {}, ...(mine ? items.slice(0, OWN_LIMIT) : items).map(prItem));
    const more = mine && items.length > OWN_LIMIT
      ? h('button', { class: 'chip', type: 'button', text: t('pr.showall', { n: items.length }), onclick: (e) => { list.replaceChildren(...items.map(prItem)); e.target.remove(); } })
      : null;
    return h('details', { class: `pr-group${mine ? ' pr-own' : ''}${featured(r) ? ' pr-featured' : ''}`, open: !mine },
      h('summary', {}, h('strong', { text: r }), h('span', { class: 'muted', text: `${mine ? t('pr.mine') : ''}${items.length > 1 ? t('pr.count', { n: items.length }) : t('pr.count1')}${stars ? ` · ★ ${stars.toLocaleString('en')}` : ''}` })),
      list, more);
  }));
  $('#pr-note').textContent = g.observed_at ? t('pr.synced', { d: fmtDate(g.observed_at) }) : '';
}

/* ---------------- Life zones ---------------- */
function placeName(id) {
  const c = state.places?.cities.find((x) => x.id === id);
  return c ? (state.lang === 'zh' ? c.local || c.name : c.name) : id;
}
const countryName = (name) => (state.lang === 'zh' && state.places.countries.find((c) => c.name === name)?.local) || name;

function renderLife() {
  const posts = state.posts.filter((p) => p.zone === state.zone);
  for (const tab of $$('#zone-tabs [data-zone]')) tab.setAttribute('aria-selected', String(tab.dataset.zone === state.zone));
  const cities = [...new Set(posts.map((p) => p.city).filter(Boolean))];
  if (state.place !== 'all' && !cities.includes(state.place)) state.place = 'all';
  $('#filters').replaceChildren(...['all', ...cities].map((c) => h('a', {
    class: 'chip', href: c === 'all' ? `#life/${state.zone}` : `#life/${state.zone}?place=${c}`,
    'aria-pressed': String(state.place === c), text: c === 'all' ? t('life.allcount', { n: posts.length }) : placeName(c),
  })));
  const shown = posts.filter((p) => state.place === 'all' || p.city === state.place);
  $('#posts').replaceChildren(...shown.map(postCard));
  if (!shown.length) $('#posts').append(h('p', { class: 'muted', text: t('life.empty') }));
}

function coverImg(c) {
  const img = h('img', { src: c.src, alt: '', loading: 'lazy', width: c.w, height: c.h });
  // --ar: cover shape clamped to 3:4…4:3, used by the two-column phone feed.
  img.style.setProperty('--ar', Math.min(4 / 3, Math.max(3 / 4, c.w / c.h)).toFixed(3));
  return img;
}

function postCard(p) {
  const cover = p.images?.[0];
  return h('button', { class: 'post', type: 'button', onclick: () => openPost(p) },
    cover ? coverImg(cover) : null,
    h('span', { class: 'post-body' },
      h('span', { class: 'post-meta', text: [p.city && placeName(p.city), fmtDate(p.time)].filter(Boolean).join(' · ') }),
      h('strong', { text: P(p, 'title') }),
      h('span', { class: 'post-ex', text: P(p, 'excerpt') })));
}

const textLine = (l) => [l.key && h('b', { class: 'pd-key', text: /[\u3000-\u9fff]/.test(l.key) ? `${l.key}：` : `${l.key}: ` }), l.text];
function renderPostText(text, photos) {
  return postBlocks(text).map((b) => {
    if (b.type === 'hr') return h('hr');
    if (b.type === 'h') return h('h4', { text: b.text });
    if (b.type === 'ul') return h('ul', {}, b.items.map((l) => h('li', {}, textLine(l))));
    if (b.type === 'ref') return b.n <= photos
      ? h('button', { type: 'button', class: 'pd-ref', 'aria-label': t('post.photo', { n: b.n }), onclick: () => showPhoto(b.n - 1) }, b.text)
      : h('p', { class: 'pd-ref', text: b.text });
    return h('p', {}, b.lines.flatMap((l, i) => [i > 0 && h('br'), ...textLine(l)]));
  });
}

// The dialog starts in the page language; the button flips between the original and the translation.
function openPost(p, showEnglish = state.lang === 'en' && !!p.text_en) {
  const d = $('#post-dialog');
  const title = showEnglish ? p.title_en : p.title;
  const original = p.lang || state.site.posts_lang || 'zh-CN';
  $('#pd-meta').textContent = [p.city && placeName(p.city), fmtDate(p.time), p.likes != null && `♥ ${p.likes}`, showEnglish && t('post.translated')].filter(Boolean).join(' · ');
  $('#pd-title').textContent = title;
  $('#pd-title').lang = showEnglish ? 'en' : original;
  $('#pd-text').lang = showEnglish ? 'en' : original;
  $('#pd-text').replaceChildren(...renderPostText(showEnglish ? p.text_en : p.text, (p.images || []).length));
  const link = $('#pd-link');
  link.hidden = !p.url;
  if (p.url) { link.href = p.url; link.textContent = t('post.open', { source: t(`source.${p.source || 'web'}`) }); }
  const btn = $('#pd-lang');
  btn.hidden = !p.text_en;
  btn.textContent = showEnglish ? t('post.original') : t('post.english');
  btn.onclick = () => openPost(p, !showEnglish);
  if (!d.open) {
    const images = p.images || [];
    // The media pane takes the first photo's shape (clamped); style.css sizes the dialog from --ar.
    const first = images[0];
    d.style.setProperty('--ar', first ? String(Math.min(1.6, Math.max(0.6, first.w / first.h))) : '1');
    d.classList.toggle('pd-noimg', !images.length);
    d.classList.toggle('pd-single', images.length === 1);
    $('#pd-gallery').replaceChildren(...images.map((im, i) => h('img', { src: im.src, alt: `${title} — ${t('post.photo', { n: i + 1 })}`, loading: i ? 'lazy' : 'eager', width: im.w, height: im.h })));
    d.showModal();
    $('#pd-gallery').scrollLeft = 0;
    $('.pd-body').scrollTop = 0;
    d.scrollTop = 0;
    syncGallery();
  }
}

// Gallery position: counter and arrow state follow the scroll, whether it came from a swipe or a button.
function syncGallery() {
  const g = $('#pd-gallery'), n = g.children.length;
  const i = g.clientWidth ? Math.round(g.scrollLeft / g.clientWidth) : 0;
  $('#pd-count').textContent = n > 1 ? `${i + 1} / ${n}` : '';
  $('#pd-prev').disabled = i <= 0;
  $('#pd-next').disabled = i >= n - 1;
}
const showPhoto = (i) => { const g = $('#pd-gallery'); g.scrollTo({ left: i * g.clientWidth, behavior: 'smooth' }); $('#pd-media').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
const stepGallery = (dir) => { const g = $('#pd-gallery'); g.scrollBy({ left: dir * g.clientWidth, behavior: 'smooth' }); };

/* ---------------- Footprint map ---------------- */
const presetBox = (id) => {
  if (id === 'world') { const B = state.map.bounds; return { w: B.west, e: B.east, s: B.south, n: B.north }; }
  return (state.site.map?.presets || []).find((p) => p.id === id);
};
let view = null;
let landRows = null;
const COLORS = { '.': null, a: '#d9cfb7', b: '#e0a64f', c: '#8fb07a' }; // land, home country, visited

function decodeMap() {
  landRows = state.map.rows_rle.map((r) => {
    const a = [];
    for (const tok of r.split(' ')) { const n = +(tok.slice(1) || 1); for (let i = 0; i < n; i++) a.push(tok[0]); }
    return a;
  });
  view = { ...presetBox('world') };
}

function drawMap() {
  if (!landRows) return;
  const box = $('#map-canvas');
  const cv = $('#map-cv');
  const W = box.clientWidth, H = box.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = `${W}px`; cv.style.height = `${H}px`;
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const B = state.map.bounds;
  const k = Math.cos(((view.n + view.s) / 2) * Math.PI / 180);
  // Fit the view box into the canvas, keeping aspect (lon scaled by cos(lat)).
  const scale = Math.min(W / ((view.e - view.w) * k), H / (view.n - view.s));
  const cx = (view.w + view.e) / 2, cy = (view.s + view.n) / 2;
  const project = (lon, lat) => [W / 2 + (lon - cx) * k * scale, H / 2 - (lat - cy) * scale];
  view.project = project;
  const cellPx = B.step * scale;
  const stride = Math.max(1, Math.round(4 / cellPx)); // keep pixels >= ~4px so the map stays chunky
  const px = cellPx * stride;
  for (let r = 0; r < state.map.rows; r += stride) {
    const lat = B.north - (r + 0.5) * B.step;
    if (lat < view.s - 2 || lat > view.n + 2) continue;
    const row = landRows[r];
    for (let c = 0; c < state.map.cols; c += stride) {
      const col = COLORS[row[c]];
      if (!col) continue;
      const lon = B.west + (c + 0.5) * B.step;
      const [x, y] = project(lon, lat);
      if (x < -px || x > W + px || y < -px || y > H + px) continue;
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x - (px * k) / 2), Math.round(y - px / 2), Math.max(1, Math.round(px * k) - 1), Math.max(1, Math.round(px) - 1));
    }
  }
  placePins();
}

function placePins() {
  const pins = $('#pins');
  for (const el of $$('.pin', pins)) {
    const c = state.places.cities.find((x) => x.id === el.dataset.city);
    const [x, y] = view.project(c.lon, c.lat);
    el.hidden = !(x > -10 && x < pins.clientWidth + 10 && y > -10 && y < pins.clientHeight + 10);
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
  // Nearby pins at world zoom overlap; fade the ones that collide with an earlier pin.
  const placed = [];
  for (const el of $$('.pin:not([hidden])', pins)) {
    const m = el.style.transform.match(/(-?\d+)px, (-?\d+)px/);
    const p = [+m[1], +m[2]];
    const clash = placed.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 18);
    el.classList.toggle('stacked', clash);
    if (!clash) placed.push(p);
  }
}

function setPreset(id, animate = true) {
  for (const b of $$('[data-preset]')) b.setAttribute('aria-pressed', String(b.dataset.preset === id));
  zoomTo(presetBox(id), animate);
}

function zoomTo(target, animate = true) {
  const from = { ...view }, t0 = performance.now(), dur = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 0;
  const step = (now) => {
    const k = dur ? Math.min(1, (now - t0) / dur) : 1;
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    for (const key of ['w', 'e', 's', 'n']) view[key] = from[key] + (target[key] - from[key]) * e;
    drawMap();
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function buildPins() {
  const counts = {};
  for (const p of state.posts) counts[p.city] = (counts[p.city] || 0) + 1;
  $('#pins').replaceChildren(...state.places.cities.map((c) => h('button', {
    class: `pin pin-${c.role || 'visit'}`, type: 'button', 'data-city': c.id,
    'aria-label': `${placeName(c.id)}, ${countryName(c.country)}${counts[c.id] ? ` · ${counts[c.id]}` : ''}`,
    'aria-current': state.city?.id === c.id ? 'true' : null,
    onclick: () => selectCity(c),
  }, h('span', { class: 'pin-dot' }), h('span', { class: 'pin-label', text: placeName(c.id) }))));
  if (landRows && view?.project) placePins();
}

function selectCity(c, { zoom = true } = {}) {
  state.city = c;
  for (const el of $$('.pin')) el.toggleAttribute('aria-current', el.dataset.city === c.id);
  if (zoom) {
    const span = c.zoom || 4;
    zoomTo({ w: c.lon - span * 1.6, e: c.lon + span * 1.6, s: c.lat - span, n: c.lat + span });
    for (const b of $$('[data-preset]')) b.setAttribute('aria-pressed', 'false');
  }
  const posts = state.posts.filter((p) => p.city === c.id);
  const zs = [...new Set(posts.map((p) => p.zone))].filter(zoneById);
  const [main, other] = state.lang === 'zh' ? [c.local || c.name, c.name] : [c.name, c.local];
  $('#city-panel').replaceChildren(...[
    h('p', { class: 'eyebrow', text: countryName(c.country).toUpperCase() }),
    h('h3', {}, main, other && other !== main ? [' ', h('span', { class: 'muted', text: other })] : null),
    c.role ? h('p', { class: 'role', text: t(`role.${c.role}`) }) : null,
    c.note ? h('p', { text: c.note }) : null,
    posts.length ? h('ul', { class: 'mini-posts' }, ...posts.slice(0, 5).map((p) => h('li', {},
      h('button', { type: 'button', onclick: () => openPost(p) }, h('span', { 'data-mascot': p.zone, 'aria-hidden': 'true' }), P(p, 'title'))))) : h('p', { class: 'muted', text: t('map.none') }),
    zs.length ? h('p', { class: 'links' }, ...zs.map((z) => h('a', { href: `#life/${z}?place=${c.id}`, text: t('map.all', { zone: t(`zone.${z}`) }) }))) : null,
  ].filter(Boolean));
  paintMascots($('#city-panel'));
}

/* ---------------- Boot ---------------- */
async function boot() {
  $('#wm-mascot').innerHTML = mascot('home');
  $('#foot-mascot').innerHTML = mascot('home');
  const [site, siteZh, posts, places, map] = await Promise.all(['data/site.json', 'data/site-zh.json', 'data/posts.json', 'data/places.json', 'data/map.json'].map((u) => getJSON(u).catch(() => null)));
  Object.assign(state, { site: site || {}, siteZh: siteZh || {}, posts: posts?.posts || [], places, map });
  $('#lang-toggle').addEventListener('click', () => setLang(state.lang === 'zh' ? 'en' : 'zh'));
  // A click on the backdrop lands on the <dialog> itself outside its box: close the post.
  // (Keyboard-activated clicks report 0,0 but target an inner control, so they never match.)
  $('#pd-gallery').addEventListener('scroll', syncGallery, { passive: true });
  $('#pd-prev').addEventListener('click', () => stepGallery(-1));
  $('#pd-next').addEventListener('click', () => stepGallery(1));
  $('#post-dialog').addEventListener('keydown', (e) => {
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('.pd-body')) { e.preventDefault(); stepGallery(e.key === 'ArrowLeft' ? -1 : 1); }
  });
  $('#post-dialog').addEventListener('click', (e) => {
    const d = e.currentTarget, r = d.getBoundingClientRect();
    if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
  });
  applyStatic();
  buildChrome();
  renderIntro();
  renderWork();
  $('#map').hidden = !(map && places);
  if (map && places) { decodeMap(); buildPins(); }
  addEventListener('hashchange', () => route());
  addEventListener('resize', () => drawMap());
  route();
  if (state.site.github) getJSON('data.json').then((live) => { state.live = live; renderPRs(); }).catch(() => renderPRs());
}
boot();
