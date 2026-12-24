// Our own ski map. Background and lines come from map/ (built by tools/build_map.py), so it works with no signal.
window.SkiMap = (() => {
'use strict';
const CHALET = [47.38512, 12.61112]; // Chalet Silian, Buchenauweg 429
const COL = ['#0b5fd0', '#d8232a', '#1a1a1a', '#e06a00'], KIND = ['Blue run, easy', 'Red run, medium', 'Black run, hard', 'Ski route, not groomed'];
const FAV = { goass: ['Goaß Stall', 47.3806, 12.5955], hexen: ['Hexenhäuserl', 47.3766, 12.5889], hinterhag: ['Hinterhagalm', 47.3956, 12.6396], bauer: ['bauers schi-alm', 47.3918, 12.6385], wieser: ['Wieseralm', 47.3882, 12.5882], sonn: ['Sonnalm', 47.3908, 12.6013] };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const I = {
  a: '<path d="M4 6h7v8H4zM11 8h3v4h-3M6 9v3M9 9v3"/>', h: '<path d="M5 3v4a2 2 0 0 0 4 0V3M7 9v6M13 15V3c-2 1-3 4-2 6h2"/>', s: '<path d="M3 4h2l1.500 7h7L15 6H6M7.500 14.500v.1M12.500 14.500v.1"/>', m: '<path d="M9 4v10M4 9h10"/>', b: '<path d="M4 4h10v8H4zM4 8.500h10M6 14.500v-2M12 14.500v-2"/>', c: '<path d="M3 9l6-5 6 5M5 8v6h8V8"/>'
};
const ico = (k) => `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;
let map, D, layers = {}, tags = [], index = [], on = { places: true, stops: true, challenge: false }, glow, tap = () => {}, aiming = false;
const dec = (s) => { const o = []; let i = 0, a = 0, b = 0; const n = () => { let r = 0, sh = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << sh; sh += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { a += n(); b += n(); o.push([a / 1e5, b / 1e5]); } return o; };
const metres = (p, q) => Math.hypot((p[0] - q[0]) * 111200, (p[1] - q[1]) * 75300);
const len = (l) => l.slice(1).reduce((a, p, i) => a + metres(p, l[i]), 0);
const along = (l, f) => { let d = len(l) * f; for (let i = 1; i < l.length; i++) { const s = metres(l[i], l[i - 1]); if (d <= s) { const t = s ? d / s : 0; return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t]; } d -= s; } return l[l.length - 1]; };

/* ---- mountain view: the flat map tilted back, with every spot lifted by its height. The same sum draws the picture (tools/build_map.py). ---- */
let H = null, tilted = false, box, flatCRS, hillCRS; const pics = {};
const MERC = L.Projection.SphericalMercator;
const height = (x, y) => { const o = D.pano, [w, h] = o.size, a = Math.max(0, Math.min(w - 1.001, (x - o.west) / o.wide * w - 0.5)), b = Math.max(0, Math.min(h - 1.001, (o.north - y) / o.high * h - 0.5)), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * w + i; return 600 + 8 * ((H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + w] * (1 - u) + H[k + w + 1] * u) * v); };
const lift = (x, y) => D.pano.north - (D.pano.north - y) * D.pano.tilt + height(x, y) * D.pano.lift;
const Hill = { R: MERC.R, bounds: MERC.bounds,
  project: (p) => { const q = MERC.project(p); return L.point(q.x, lift(q.x, q.y)); },
  unproject: (q) => { // walk up from the front until the ground reaches this height on the picture
    const o = D.pano, step = o.high / 260, end = o.north + o.high * 0.6; let y = o.north - o.high * 1.6; while (y < end && lift(q.x, y) < q.y) y += step;
    let a = y - step, b = y; for (let i = 0; i < 14; i++) { const c = (a + b) / 2; if (lift(q.x, c) < q.y) a = c; else b = c; } return MERC.unproject(L.point(q.x, b)); } };
// These pictures are pinned by their corners on the tilted plane, not by latitude.
const Pic = L.ImageOverlay.extend({
  initialize(url, c) { L.ImageOverlay.prototype.initialize.call(this, url, [[0, 0], [1, 1]], { alt: '' }); this._c = c; },
  _at(z, i) { const t = map.options.crs; return t.transformation.transform(L.point(this._c[i], this._c[i + 1] + D.pano.north), t.scale(z)); },
  _reset() { const z = map.getZoom(), o = map.getPixelOrigin(), p = this._at(z, 0).subtract(o).round(), q = this._at(z, 2).subtract(o).round(); L.DomUtil.setPosition(this._image, p); this._image.style.width = q.x - p.x + 'px'; this._image.style.height = q.y - p.y + 'px'; },
  _animateZoom(e) { L.DomUtil.setTransform(this._image, this._at(e.zoom, 0).subtract(map._getNewPixelOrigin(e.center, e.zoom)), map.getZoomScale(e.zoom)); },
});
async function view(v) {
  const hill = v === 'hill'; if (hill === tilted) return true;
  if (hill && !H) {
    try { const res = await fetch('map/height.bin'); if (!res.ok) return false; H = new Uint8Array(await res.arrayBuffer()); } catch { return false; }
    hillCRS = L.extend({}, L.CRS.EPSG3857, { projection: Hill }); pics.hill = D.pano.tiles.map((c, i) => new Pic(`map/pano-${Math.floor(i / 3)}${i % 3}.webp`, c));
  }
  const c = map.getCenter(), z = map.getZoom(); map.stop(); map.setMaxBounds(null); tilted = hill; pics[hill ? 'flat' : 'hill'].forEach((p) => p.remove());
  map.options.crs = hill ? hillCRS : flatCRS; map._resetView(c, z, true); pics[hill ? 'hill' : 'flat'].forEach((p) => { p.addTo(map); p.bringToBack(); });
  map.setMaxBounds(box.pad(hill ? 0.02 : 0.04)); weights(); label(); return true;
}
async function start(el, onTap) {
  tap = onTap; D = await (await fetch('map/ski.json')).json();
  const [s, w, n, e] = D.box; box = L.latLngBounds([s, w], [n, e]); flatCRS = L.CRS.EPSG3857;
  map = L.map(el, { zoomControl: false, minZoom: 11, maxZoom: 17, zoomSnap: 0.5, maxBounds: box.pad(0.04), maxBoundsViscosity: 0.9, preferCanvas: true, renderer: L.canvas({ padding: 0.4, tolerance: 8 }), bounceAtZoomLimits: false });
  map.attributionControl.setPrefix(false).addAttribution('© <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>');
  pics.flat = D.tiles.map((t, i) => L.imageOverlay(`map/base-${Math.floor(i / 4)}${i % 4}.webp`, [[t[0], t[1]], [t[2], t[3]]], { alt: '' }).addTo(map));
  D.runs = D.runs.map((r) => ({ refs: r[0] ? r[0].split(',').map((x) => x.trim()) : [], c: r[1], l: dec(r[2]), name: r[3] })); D.runs.forEach((r) => { r.m = len(r.l); });
  D.lifts = D.lifts.map((l) => ({ ref: l[0], name: l[1], k: l[2], l: dec(l[3]) }));
  const roads = [0, 1, 2].map((k) => D.roads.filter((r) => r[0] === k).map((r) => dec(r[1])));
  const pl = (g, o) => L.polyline(g, { interactive: false, lineCap: 'round', lineJoin: 'round', smoothFactor: 1, ...o }).addTo(map);
  layers.rc = pl(roads.flat(), { color: '#b9aa92' }); layers.r = pl(roads.flat(), { color: '#fffaf0' }); layers.rm = pl(roads[0], { color: '#ffe9ae' });
  [0, 1, 2].forEach((c) => { const g = D.areas.filter((a) => a[0] === c).map((a) => [dec(a[1])]); if (g.length) L.polygon(g, { stroke: false, fillColor: COL[c], fillOpacity: 0.13, interactive: false }).addTo(map); });
  layers.ch = L.polyline(D.challenge.map(dec), { color: '#ffc629', opacity: 0.95, interactive: false, lineCap: 'round' });
  glow = L.featureGroup().addTo(map);
  layers.k = pl(D.runs.map((r) => r.l), { color: '#ffffff' });
  layers.c = COL.map((c, i) => pl(D.runs.filter((r) => r.c === i).map((r) => r.l), { color: c, dashArray: i === 3 ? '7 8' : null }));
  const up = D.lifts.filter((l) => l.k < 2).map((l) => l.l), drag = D.lifts.filter((l) => l.k === 2).map((l) => l.l);
  layers.d = pl(drag, { color: '#5b6b82' }); layers.lw = pl(up, { color: '#ffffff', opacity: 0.8 }); layers.l = pl(up, { color: '#10233f' }); layers.t = pl(up, { color: '#10233f', dashArray: '2 13', lineCap: 'butt' });
  D.lifts.filter((l) => l.k < 2).forEach((l) => [l.l[0], l.l[l.l.length - 1]].forEach((p) => L.circleMarker(p, { radius: 4, color: '#10233f', weight: 2, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(map)));
  buildIndex(); home(false); weights();
  map.on('zoomend', () => { weights(); label(); }); map.on('moveend', label); label();
  return map;
}
function weights() {
  const z = map.getZoom(), w = Math.max(1.6, Math.min(9, 2 * Math.pow(1.5, z - 12)));
  const s = (l, x) => l.setStyle({ weight: x });
  s(layers.k, w + 2.4); layers.c.forEach((l) => s(l, w)); s(layers.l, Math.min(3, w * 0.6 + 0.6)); s(layers.lw, w * 0.6 + 4); s(layers.t, z < 13 ? 0.1 : Math.min(11, w + 3.5)); s(layers.d, 1.5); s(layers.ch, w + 9);
  const r = Math.max(0.8, Math.min(8, 1.1 * Math.pow(1.6, z - 13))); s(layers.rc, r + 1.4); s(layers.r, r); s(layers.rm, r * 1.25);
}
const home = (fly = true) => map[fly ? 'flyToBounds' : 'fitBounds']([[47.374, 12.588], [47.396, 12.642]], { padding: [6, 6], duration: 0.6 });

/* ---- labels: most useful first, and never on top of each other ---- */
function label() {
  if (!map) return;
  const z = map.getZoom(), b = map.getBounds().pad(tilted ? 0.3 : 0.08), used = [], want = [], seen = {};
  const put = (p, w, h, html, spot, cls = '') => {
    if (!b.contains(p)) return false;
    const q = map.latLngToLayerPoint(p), r = [q.x - w / 2, q.y - h / 2, q.x + w / 2, q.y + h / 2];
    if (used.some((u) => r[0] < u[2] + 3 && r[2] > u[0] - 3 && r[1] < u[3] + 2 && r[3] > u[1] - 2)) return false;
    used.push(r); want.push({ p, w, h, html, spot, cls }); return true;
  };
  const tw = (t, f = 7.4) => t.length * f;
  put(CHALET, 78, 28, `<span class="mk ch">${ico('c')}Chalet</span>`, index.find((x) => x.type === 'chalet'), 'top');
  const names = (small) => { for (const t of D.towns) if (small ? t[3] && z >= 14 : !t[3] && z >= 11) put([t[1], t[2]], tw(t[0], t[3] ? 7 : 9.5), 20, `<span class="tx ${t[3] ? 'ham' : 'town'}">${esc(t[0])}</span>`); };
  names(false);
  if (z >= 12) for (const l of D.lifts) if (l.ref && l.k < 2) { const full = z >= 14.5, s = full ? l.ref + ' ' + l.name : l.ref; put(along(l.l, 0.5), tw(s, full ? 7.2 : 8.5) + 12, 20, `<span class="mk lf">${full ? `<b>${esc(l.ref)}</b> ${esc(l.name)}` : `<b>${esc(l.ref)}</b>`}</span>`, index.find((x) => x.type === 'lift' && x.key === l.ref)); }
  if (on.places && z >= 13) for (const id in FAV) { const f = FAV[id], nm = window.PLACES.find((p) => p.id === id).name, t = z >= 14; put([f[1], f[2]], t ? tw(nm) + 32 : 26, 26, `<span class="mk ap">${ico(id === 'wieser' || id === 'sonn' ? 'h' : 'a')}${t ? esc(nm) : ''}</span>`, index.find((x) => x.id === id)); }
  if (z >= 13) {
    const gapPx = z >= 15 ? 170 : 120;
    for (const r of runsBySize) for (const ref of r.refs) for (const f of z >= 15 && r.m > 600 ? [0.5, 0.18, 0.82] : [0.5]) {
      if (r.m < (z < 14 ? 350 : z < 15 ? 160 : 60)) continue;
      const p = along(r.l, f), q = map.latLngToLayerPoint(p);
      if ((seen[ref] || []).some((o) => o.distanceTo(q) < gapPx)) continue;
      if (put(p, Math.max(24, tw(ref, 9) + 10), 24, `<span class="mk rn" style="background:${COL[r.c]}">${esc(ref)}</span>`, index.find((x) => x.type === 'run' && x.key === ref.toUpperCase() && x.lines.includes(r.l)))) (seen[ref] = seen[ref] || []).push(q);
    }
  }
  names(true); // small place names give way to run numbers
  if (on.stops && z >= 14) for (const s of D.stops) { const n = s[0].replace(/^(Hinterglemm|Saalbach|Leogang|Fieberbrunn) /, ''), t = z >= 15; put([s[1], s[2]], t ? tw(n) + 30 : 24, 24, `<span class="mk bs">${ico('b')}${t ? esc(n) : ''}</span>`, index.find((x) => x.type === 'stop' && x.key === s[0])); }
  if (on.places && z >= 14.5) for (const p of D.pts) { if (favNames.has(p[0])) continue; const t = z >= 15.5; put([p[1], p[2]], t ? tw(p[0]) + 30 : 24, 24, `<span class="mk ${p[3] === 'a' ? 'ap' : p[3] === 'h' ? 'hu' : 'ot'}">${ico(p[3])}${t ? esc(p[0]) : ''}</span>`, index.find((x) => x.name === p[0] && x.at[0] === p[1])); }
  if (z >= 12.5) for (const p of peaks) put([p[1], p[2]], tw(p[0] + p[3], 6.6) + 14, 18, `<span class="tx pk">▲ ${esc(p[0])} ${p[3]}m</span>`);
  tags.forEach((m) => m.remove());
  tags = want.map((t) => { const m = L.marker(t.p, { interactive: !!t.spot, keyboard: false, zIndexOffset: t.cls ? 400 : 0, icon: L.divIcon({ className: '', iconSize: [t.w, t.h], html: `<div class="mw">${t.html}</div>` }) }).addTo(map); if (t.spot) m.on('click', () => { if (!aiming) tap(t.spot); else map.panTo(t.p); }); return m; });
}
let runsBySize = [], peaks = [], favNames = new Set();
function buildIndex() {
  runsBySize = D.runs.filter((r) => r.refs.length).sort((a, b) => b.m - a.m); peaks = D.peaks.slice().sort((a, b) => b[3] - a[3]); favNames = new Set(Object.values(FAV).map((f) => f[0]));
  index = [{ type: 'chalet', name: 'Our chalet', sub: 'Chalet Silian, Buchenauweg 429', at: CHALET, key: 'CHALET' }];
  const by = {}; runsBySize.forEach((r) => r.refs.forEach((x) => (by[x.toUpperCase()] = by[x.toUpperCase()] || []).push(r)));
  const mid = (r) => along(r.l, 0.5), town = (p) => D.towns.filter((t) => t[3] === 0).map((t) => [metres(p, [t[1], t[2]]), t[0]]).sort((x, y) => x[0] - y[0])[0]?.[1];
  for (const k in by) { // the same number can be used in two far apart valleys: list those separately
    const sets = []; for (const r of by[k]) { const m = mid(r), g = sets.find((x) => x.some((o) => metres(mid(o), m) < 2500 || town(mid(o)) === town(m))); if (g) g.push(r); else sets.push([r]); }
    const real = sets.filter((g, i) => !i || g.reduce((t, r) => t + r.m, 0) > 150);
    for (const g of real) index.push({ type: 'run', key: k, name: 'Run ' + g[0].refs.find((x) => x.toUpperCase() === k), sub: KIND[g[0].c] + (real.length > 1 ? ', near ' + town(mid(g[0])) : ''), c: g[0].c, lines: g.map((r) => r.l), at: mid(g[0]) });
  }
  for (const l of D.lifts) if (l.name) index.push({ type: 'lift', key: l.ref, name: (l.ref ? l.ref + ' ' : '') + l.name, sub: ['Gondola', 'Chairlift', 'Drag lift'][l.k], lines: [l.l], at: l.l[0], lift: true });
  for (const p of window.PLACES) if (FAV[p.id]) index.push({ type: 'place', id: p.id, name: p.name, sub: p.place, at: [FAV[p.id][1], FAV[p.id][2]] });
  for (const p of D.pts) if (!favNames.has(p[0])) index.push({ type: 'place', name: p[0], sub: { a: 'Bar', h: 'Mountain hut', s: 'Supermarket', m: 'Doctor or pharmacy' }[p[3]], at: [p[1], p[2]] });
  for (const s of D.stops) index.push({ type: 'stop', key: s[0], name: s[0], sub: 'Bus stop', at: [s[1], s[2]] });
}
const flat = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
function find(q) {
  const t = flat(q).replace(/^(run|piste|lift|number|no\.?)\s+/, '').trim(); if (!t) return [];
  const score = (x) => { const k = flat(x.key || ''), n = flat(x.name); if (x.type !== 'stop' && k === t) return x.type === 'run' ? 0 : 1; if (n.startsWith(t)) return 2; if ((x.type === 'run' || x.type === 'lift') && k.startsWith(t)) return 3; if (n.split(/[\s-]/).some((w) => w.startsWith(t))) return 4; return t.length > 2 && n.includes(t) ? 5 : 9; };
  return index.map((x) => [score(x), x]).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].name.length - b[1].name.length).slice(0, 6).map((x) => x[1]);
}
function show(x, centre) { // centre: put the spot itself in the middle, for placing a pin
  glow.clearLayers();
  if (x.lines) { L.polyline(x.lines, { color: '#ffc629', weight: 18, opacity: 0.95, interactive: false, lineCap: 'round' }).addTo(glow); layers.k.bringToFront(); layers.c.forEach((l) => l.bringToFront()); [layers.lw, layers.l, layers.t].forEach((l) => l.bringToFront()); if (centre) map.flyTo(x.at, 15.5, { duration: 0.7 }); else map.flyToBounds(L.latLngBounds(x.lines.flat()), { padding: [46, 46], maxZoom: 15.5, duration: 0.7 }); }
  else map.flyTo(x.at, Math.max(map.getZoom(), 15.5), { duration: 0.7 });
}
/* ---- what is this spot next to? ---- */
function near(lat, lng) {
  const p = [lat, lng]; if (!inside(lat, lng)) return null; let best = null;
  const take = (d, t, max) => { if (d <= max && (!best || d < best.d)) best = { d, t }; };
  if (metres(p, CHALET) < 60) return { d: 0, t: 'At the chalet' };
  for (const x of index) if (x.type === 'place') take(metres(p, x.at) * 0.7, 'By ' + x.name, 45);
  for (const l of D.lifts) if (l.ref) { take(metres(p, l.l[0]), 'Bottom of ' + l.ref + ' ' + l.name, 70); take(metres(p, l.l[l.l.length - 1]), 'Top of ' + l.ref + ' ' + l.name, 70); }
  for (const r of D.runs) if (r.refs.length) for (let i = 1; i < r.l.length; i++) { const [a, b] = [r.l[i - 1], r.l[i]], vx = (b[1] - a[1]) * 75300, vy = (b[0] - a[0]) * 111200, wx = (p[1] - a[1]) * 75300, wy = (p[0] - a[0]) * 111200, t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy || 1))); take(Math.hypot(wx - t * vx, wy - t * vy) + 12, 'On run ' + r.refs[0], 95); }
  return best;
}
const inside = (a, b) => !!D && a > D.box[0] && a < D.box[2] && b > D.box[1] && b < D.box[3];
return { start, find, show, near, inside, home, clear: () => glow?.clearLayers(), aim: (v) => { aiming = v; }, chalet: CHALET, fav: (id) => index.find((x) => x.id === id),
  layer: (k, v) => { on[k] = v; if (k === 'challenge') { if (v) { layers.ch.addTo(map); layers.k.bringToFront(); layers.c.forEach((l) => l.bringToFront()); [layers.lw, layers.l, layers.t].forEach((l) => l.bringToFront()); } else layers.ch.remove(); } label(); }, view, get tilted() { return tilted; }, relabel: label };
})();
