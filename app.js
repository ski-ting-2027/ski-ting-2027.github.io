(() => {
'use strict';
const CFG = window.SKI, DEMO = !CFG.url || !CFG.key;
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { const v = localStorage.getItem('st:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('st:' + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } } };

/* ---------- dates: always resort time ---------- */
const dayOf = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna' }).format(d);
const today = () => dayOf(new Date());
const shift = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const gap = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
const wd = (iso, o = { weekday: 'short' }) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
// Before the trip the leaderboard runs in practice mode on recent days. Those days fall outside the trip, so they never count.
const span = () => { const t = today(); if (t < CFG.start) return { practice: true, from: shift(t, -3), to: t }; return { practice: false, from: CFG.start, to: t > CFG.end ? CFG.end : t }; };
const days = () => { const s = span(), r = []; for (let d = s.from; d <= s.to; d = shift(d, 1)) r.push(d); return r; };

/* ---------- shared data ---------- */
let S = store.get('snap', null), sb = null, online = true;
const ui = { tab: 'map', view: 'home', sel: null, day: 'week', kmForm: false, places: 0, addPlace: false, plan: false, addGroup: false, taxi: false, chal: 0, layers: { us: true, runs: true } };
const nameOf = (id) => S?.members.find((m) => m.id === id)?.name || 'Someone';
const mine = (id) => id === S?.me;
const isNet = (e) => !navigator.onLine || /fetch|network|load failed|timeout|aborted/i.test(e?.message || '');

function demoCall(fn, a) {
  const id = (n) => 'demo-' + n;
  let d = store.get('demo', null);
  if (!d) {
    const t = today(), now = Date.now(), ago = (m) => new Date(now - m * 6e4).toISOString();
    const who = ['Ollie', 'Tash', 'Jonno', 'Bex', 'Marv', 'Suze', 'Gaz'];
    d = { me: null, members: who.map((n) => ({ id: id(n), name: n })), coming: [], plan: { [t]: { lunch: 'Wieseralm', lunch_at: '12:45', apres: 'Goaßstall', apres_at: '15:45' } }, groups: { [t]: [{ id: 'g1', name: 'Cruisers', about: 'Long blues, plenty of stops', in: [id('Tash'), id('Bex')] }, { id: 'g2', name: 'Early birds', about: 'First lift, reds and blacks', in: [id('Ollie'), id('Gaz')] }] }, apres: { [t]: who.slice(1, 6).map(id) }, places: [], info: {},
      pins: [['Ollie', 47.4005, 12.6015, 'Waiting at the top', 4], ['Jonno', 47.4085, 12.648, 'Lunch here, six seats', 9], ['Marv', 47.362, 12.613, 'Lapping this one, no queue', 21]].map((p) => ({ member_id: id(p[0]), lat: p[1], lng: p[2], note: p[3], at: ago(p[4]) })),
      km: who.flatMap((n, i) => days().map((x, j) => ({ member_id: id(n), day: x, km: Math.round((22 + ((i * 7 + j * 11) % 29) + i * 1.3) * 10) / 10 }))), votes: [['goass', 'Tash'], ['goass', 'Marv'], ['goass', 'Gaz'], ['hexen', 'Bex'], ['c-hint', 'Ollie']].map((v) => ({ place: v[0], member_id: id(v[1]) })), challenge: [{ member_id: id('Gaz'), start: 0, leg: 14, lifts: 18, bailed: false }, { member_id: id('Suze'), start: 0, leg: 8, lifts: 11, bailed: true }] };
  }
  const me = d.me, put = (l, k, v) => { const i = l.findIndex(k); if (i >= 0) l[i] = v; else l.push(v); }, del = (l, k) => l.filter((x) => !k(x)), D = a.p_day;
  let out = null;
  if (fn === 'join_group_app') { const n = a.p_name.trim(); if (n.length < 2 || n.length > 16) return 'name'; let m = d.members.find((x) => x.name.toLowerCase() === n.toLowerCase()); if (m && !a.p_claim) return 'taken'; if (!m) d.members.push(m = { id: id(n), name: n }); d.me = m.id; out = 'ok'; }
  else if (!me) throw new Error('NOT_IN_GROUP');
  else if (fn === 'snapshot') out = { ...d, now: new Date().toISOString(), pins: d.pins.filter((p) => Date.now() - Date.parse(p.at) < 72e5 || p.member_id !== me), plan: d.plan[D] || null, groups: d.groups[D] || [], apres: d.apres[D] || [] };
  else if (fn === 'set_pin') put(d.pins, (p) => p.member_id === me, { member_id: me, lat: a.p_lat, lng: a.p_lng, note: a.p_note, at: new Date().toISOString() });
  else if (fn === 'clear_pin') d.pins = del(d.pins, (p) => p.member_id === me);
  else if (fn === 'set_coming') { d.coming = del(d.coming, (c) => c.member_id === me); if (a.p_to) d.coming.push({ member_id: me, to_id: a.p_to }); }
  else if (fn === 'set_km') put(d.km, (k) => k.member_id === me && k.day === D, { member_id: me, day: D, km: a.p_km });
  else if (fn === 'clear_km') d.km = del(d.km, (k) => k.member_id === me && k.day === D);
  else if (fn === 'set_plan') d.plan[D] = { lunch: a.p_lunch, lunch_at: a.p_lunch_at, apres: a.p_apres, apres_at: a.p_apres_at };
  else if (fn === 'add_group' || fn === 'pick_group') { let g = d.groups[D || today()] || []; g.forEach((x) => { x.in = x.in.filter((m) => m !== me); }); if (fn === 'add_group') g.push({ id: 'g' + Date.now(), name: a.p_name, about: a.p_about, in: [me] }); else if (a.p_in) g.find((x) => x.id === a.p_group)?.in.push(me); d.groups[D || today()] = g.filter((x) => x.in.length); }
  else if (fn === 'set_apres') { const l = (d.apres[D] || []).filter((m) => m !== me); if (a.p_in) l.push(me); d.apres[D] = l; }
  else if (fn === 'set_vote') { d.votes = del(d.votes, (v) => v.place === a.p_place && v.member_id === me); if (a.p_in) d.votes.push({ place: a.p_place, member_id: me }); }
  else if (fn === 'add_place') d.places.push({ id: 'p' + Date.now(), kind: a.p_kind, name: a.p_name, place: a.p_place, about: a.p_about, by_member: me });
  else if (fn === 'drop_place') d.places = del(d.places, (p) => p.id === a.p_id);
  else if (fn === 'set_challenge') { d.challenge = del(d.challenge, (c) => c.member_id === me); if (a.p_in) d.challenge.push({ member_id: me, start: a.p_start, leg: a.p_leg, lifts: a.p_lifts, bailed: a.p_bailed }); }
  else if (fn === 'set_info') { if (a.p_value) d.info[a.p_key] = a.p_value; else delete d.info[a.p_key]; }
  store.set('demo', d); return out;
}
async function rpc(fn, args = {}) {
  if (DEMO) return demoCall(fn, args);
  const r = await Promise.race([sb.rpc(fn, args), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 15000))]);
  if (r.error) throw r.error;
  return r.data;
}
/* Things worth keeping when there's no signal wait here and send themselves later. */
let box = store.get('box', []), sending = false;
async function flush() {
  if (sending || !box.length) return; sending = true;
  try { while (box.length) { try { await rpc(box[0].fn, box[0].args); } catch (e) { if (isNet(e)) return; toast("One saved update couldn't be sent, so it was skipped"); } box.shift(); store.set('box', box); } } finally { sending = false; }
}
async function refresh(quiet = true) {
  try { await flush(); const d = await rpc('snapshot', { p_day: today() }); online = true; if (!box.length) { S = d; store.set('snap', d); } draw(true); }
  catch (e) { if (/NOT_IN_GROUP|JWT|42501/.test((e.message || '') + (e.code || ''))) { S = null; store.set('snap', null); return welcome(); } online = false; draw(true); if (!quiet) toast('No signal. Showing the last update'); }
}
async function act(fn, args, keep) {
  try { await flush(); if (box.length) throw new Error('network'); await rpc(fn, args); await refresh(); return true; }
  catch (e) {
    if (isNet(e)) {
      if (!keep) { toast('No signal, so that was not sent. Try again in a minute'); return false; }
      const key = fn + (args.p_day || '') + (args.p_place || ''); box = box.filter((b) => b.key !== key); box.push({ key, fn, args }); store.set('box', box); keep(); store.set('snap', S); online = false; draw(); toast('No signal. Saved on your phone and will send itself later'); return true;
    }
    toast(/TOO_MANY/.test(e.message) ? 'That list is full' : "That didn't work. Please try again"); return false;
  }
}
let tt; const toast = (m) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 4200); };

/* ---------- map ---------- */
let map, runs, base, marks = {}, placing = null, chaletMark;
function initMap() {
  map = L.map('map', { zoomControl: false, attributionControl: true, minZoom: 9, maxZoom: 17 }).setView([47.385, 12.62], 13);
  map.attributionControl.setPrefix(false);
  base = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 17, className: 'pale', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
  runs = L.tileLayer('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png', { maxZoom: 17, attribution: 'Pistes © <a href="https://www.opensnowmap.org">OpenSnowMap</a>' }).addTo(map);
  map.on('click', (e) => { if (!placing) return; const p = placing; placing = null; $('#map').classList.remove('placing'); p({ lat: e.latlng.lat, lng: e.latlng.lng }); });
}
const initials = (n) => n.split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase().padEnd(2, (n[1] || '').toUpperCase());
let fitted = false;
function drawPins() {
  if (!map || !S) return;
  if (!fitted) { fitted = true; const near = S.pins.filter((p) => Math.abs(p.lat - 47.41) < 0.12 && Math.abs(p.lng - 12.62) < 0.2); if (near.length) map.fitBounds(L.latLngBounds(near.map((p) => [p.lat, p.lng]).concat([[47.377, 12.595]])), { padding: [44, 44], maxZoom: 14, animate: false }); }
  const seen = {};
  if (ui.layers.us) for (const p of S.pins) {
    seen[p.member_id] = 1; const n = nameOf(p.member_id), on = ui.view === 'person' && ui.sel === p.member_id;
    const icon = L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 40], html: `<span class="pin${mine(p.member_id) ? ' me' : ''}${on ? ' on' : ''}">${esc(initials(n))}</span>` });
    if (marks[p.member_id]) marks[p.member_id].setLatLng([p.lat, p.lng]).setIcon(icon);
    else marks[p.member_id] = L.marker([p.lat, p.lng], { icon, title: n, alt: n }).addTo(map).on('click', () => { ui.view = 'person'; ui.sel = p.member_id; draw(); });
  }
  for (const k in marks) if (!seen[k]) { marks[k].remove(); delete marks[k]; }
  const c = S.info.chalet?.split(',').map(Number);
  if (chaletMark) { chaletMark.remove(); chaletMark = null; }
  if (c?.length === 2 && c.every(isFinite)) chaletMark = L.marker(c, { interactive: false, icon: L.divIcon({ className: '', iconSize: [70, 26], iconAnchor: [35, 13], html: '<span class="chalet">Chalet</span>' }) }).addTo(map);
}
const locate = () => new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }), no, { enableHighAccuracy: true, timeout: 15000, maximumAge: 20000 }) : no({ code: 2 }));
const ago = (iso) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 6e4)); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.floor(m / 60) + ' hr ' + (m % 60) + ' min ago'; };
const askTap = (what) => { ui.view = 'tap'; ui.tapFor = what; draw(); $('#map').classList.add('placing'); return new Promise((r) => { placing = r; }); };
async function dropPin(note, tap) {
  let p;
  if (tap) p = await askTap('where you are');
  else { ui.view = 'finding'; draw(); try { p = await locate(); } catch (e) { ui.view = 'nogps'; ui.note = note; ui.denied = e.code === 1; return draw(); } }
  if (!p) return;
  const ok = await act('set_pin', { p_lat: p.lat, p_lng: p.lng, p_note: note });
  ui.view = ok ? 'person' : 'home'; ui.sel = S.me; draw(); if (ok) map.setView([p.lat, p.lng], Math.max(map.getZoom(), 14));
}
function sheet() {
  const pin = S.pins.find((p) => p.member_id === ui.sel), my = S.pins.find((p) => mine(p.member_id));
  if (ui.view === 'person' && !pin) ui.view = 'home';
  if (ui.view === 'person') {
    const who = S.coming.filter((c) => c.to_id === pin.member_id).map((c) => c.member_id), me = mine(pin.member_id), go = who.includes(S.me);
    return `<div class="row"><div><h2>${me ? 'You' : esc(nameOf(pin.member_id))}</h2><div class="mu">${ago(pin.at)}</div></div><button class="lk" data-a="home">Close</button></div><p class="big">${esc(pin.note || 'Skiing')}</p>${who.length ? `<p class="mu">On the way: ${esc(who.map((w) => (mine(w) ? 'you' : nameOf(w))).join(', '))}</p>` : ''}<div class="two">${me ? '<button class="bt red" data-a="stop">Stop sharing</button><button class="bt" data-a="drop">Update my pin</button>' : `<button class="bt ${go ? 'grn' : 'blu'}" data-a="coming">${go ? "They know you're coming" : 'On my way'}</button><a class="bt ln" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${pin.lat},${pin.lng}">Open in Maps</a>`}</div>`;
  }
  if (ui.view === 'drop') return `<div class="row"><h2>What are you up to?</h2><button class="lk" data-a="home">Cancel</button></div><div class="grid2">${['Skiing, join me', 'Stopped for lunch', 'Après has started', 'Lost, come find me'].map((c) => `<button class="bt ln" data-a="note" data-v="${c}">${c}</button>`).join('')}</div><form data-f="note" class="inl"><input id="note" maxlength="80" placeholder="Or write your own" aria-label="Your note" autocomplete="off"><button class="bt blu">Share</button></form>`;
  if (ui.view === 'finding') return '<h2>Finding you…</h2><p class="mu">This can take a few seconds. Your phone may ask for permission.</p>';
  if (ui.view === 'nogps') return `<h2>Couldn't find you</h2><p class="mu">${ui.denied ? "Location is switched off for this app. You can allow it in your phone's settings, or place the pin yourself." : 'No GPS fix just now. Try again outdoors, or place the pin yourself.'}</p><div class="two"><button class="bt ln" data-a="retry">Try again</button><button class="bt blu" data-a="taphere">Tap on the map</button></div>`;
  if (ui.view === 'tap') return `<div class="row"><h2>Tap the map</h2><button class="lk" data-a="home">Cancel</button></div><p class="mu">Tap ${esc(ui.tapFor)}. You can zoom and drag first.</p>`;
  return `<div class="row"><h2>${S.pins.length ? S.pins.length + ' sharing now' : 'Nobody sharing yet'}</h2><a target="_blank" rel="noopener" href="https://www.saalbach.com/en/live-info/lifts-and-pistes">Lift status</a></div><p class="mu">Your location is only checked when you tap the button. Pins vanish after two hours.</p>${S.info.chalet ? '' : '<button class="lk l" data-a="chalet">Put our chalet on the map</button>'}<button class="bt wide" data-a="drop">${my ? 'Update my pin' : "I'm here"}</button>`;
}

/* ---------- other tabs ---------- */
const fkm = (v) => (Math.round(v * 10) / 10).toLocaleString('en-GB');
const kmFor = (id, d) => { const k = S.km.find((x) => x.member_id === id && x.day === d); return k ? Number(k.km) : null; };
const bar = (w, c) => `<span class="bar"><i style="width:${Math.max(0, Math.min(100, w))}%;background:${c}"></i></span>`;
function board() {
  const D = days(), T = today(), sp = span(), open = T <= CFG.end;
  if (ui.day !== 'week' && !D.includes(ui.day)) ui.day = 'week';
  const tot = (id) => D.reduce((a, d) => a + (kmFor(id, d) || 0), 0);
  const val = (id) => (ui.day === 'week' ? tot(id) : kmFor(id, ui.day));
  const R = S.members.map((m) => ({ ...m, v: val(m.id) })).sort((a, b) => (b.v ?? -1) - (a.v ?? -1) || a.name.localeCompare(b.name));
  const all = S.members.reduce((a, m) => a + tot(m.id), 0), inT = S.members.filter((m) => kmFor(m.id, T) != null).length;
  const strip = `<div class="strip"><b>${fkm(all)} km between us</b><span>${inT} in for today</span></div>`;
  if (ui.kmForm) {
    const d = ui.kmDay;
    return strip + `<form data-f="km" class="pad col"><div><h2>How far did you ski ${d === T ? 'today' : 'on ' + wd(d, { weekday: 'long' })}?</h2><p class="mu">In Ski Tracks, open that day and copy <b>Ski Distance</b>, top right. Not the Total underneath, as that includes lifts.</p></div><div class="st"><div><small>Max speed</small><b>72.3</b><small>km/h</small></div><div class="hi"><small><b>Ski Distance</b></small><b>45.9</b><small>Set to km, not miles</small></div></div><label class="km"><input id="kmv" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Kilometres skied" value="${kmFor(S.me, d) ?? ''}"><span>km</span></label><div id="kmsg" role="status"></div>${D.length > 1 ? `<label class="mu">Which day? <select id="kmd">${D.slice().reverse().map((x) => `<option value="${x}"${x === d ? ' selected' : ''}>${x === T ? 'Today' : wd(x, { weekday: 'long', day: 'numeric', month: 'short' })}</option>`).join('')}</select></label>` : ''}<div class="two c"><button type="button" class="bt ln" data-a="kmx">Cancel</button><button class="bt blu">Share with everyone</button></div></form>`;
  }
  const pod = [1, 0, 2].map((i, c) => { const r = R[i], ok = r && r.v; return `<div><div class="pn">${ok ? esc(mine(r.id) ? 'You' : r.name) : ' '}</div><div class="ps" style="${['height:84px;background:#0b56bf;color:#fff', 'height:120px;background:#ffc629', 'height:62px;background:#d8232a;color:#fff'][c]}">${ok ? fkm(r.v) + '<small> km</small>' : ''}</div></div>`; }).join('');
  const top = R[0]?.v || 1, me = kmFor(S.me, T);
  return `<div class="pod"><svg viewBox="0 0 390 206" preserveAspectRatio="none" aria-hidden="true"><path d="M-20 206 90 40l60 76 60-98 90 108 40-50 90 130Z" fill="#fff"/><path d="m210 18 90 108-20 80-44-100ZM90 40l60 76-10 90-36-100Z" fill="#c3daef"/></svg><div class="pg">${pod}</div></div>${strip}${sp.practice ? `<div class="note">Practice mode until ${wd(CFG.start, { weekday: 'long', day: 'numeric', month: 'long' })}. These numbers won't count.</div>` : ''}<div class="chips"><button data-a="day" data-v="week" class="${ui.day === 'week' ? 'on' : ''}">Week</button>${D.map((d) => `<button data-a="day" data-v="${d}" class="${ui.day === d ? 'on' : ''}">${wd(d)}</button>`).join('')}</div><div class="pad0">${R.map((r, i) => `<div class="kr"><span class="mu">${r.v == null ? '' : i + 1}</span><b>${esc(mine(r.id) ? 'You' : r.name)}</b>${bar(((r.v || 0) / top) * 100, mine(r.id) ? '#ffc629' : '#0b56bf')}<span class="r">${r.v == null ? 'Not in' : fkm(r.v) + ' km'}</span></div>`).join('')}</div><div class="foot"><button class="bt wide" data-a="km">${!open ? 'Fix one of my days' : me == null ? "Add today's km" : "Change today's km (" + fkm(me) + ')'}</button></div>`;
}
function todayTab() {
  const p = S.plan || {}, T = today(), n = gap(T, CFG.start), inA = S.apres.includes(S.me);
  if (ui.plan) return `<form data-f="plan" class="pad col"><h2>Today's plan</h2><p class="mu">Anyone can change this, and everyone sees it.</p><label>Lunch<input id="pl" maxlength="60" value="${esc(p.lunch)}" placeholder="Where?"></label><label>Lunch time<input id="plt" type="time" value="${esc(p.lunch_at)}"></label><label>Après<input id="pa" maxlength="60" value="${esc(p.apres)}" placeholder="Where?"></label><label>Après time<input id="pat" type="time" value="${esc(p.apres_at)}"></label><div class="two c"><button type="button" class="bt ln" data-a="planx">Cancel</button><button class="bt blu">Save for everyone</button></div></form>`;
  return `<div class="lunch"><div><div class="lb">${p.lunch ? 'Everyone meets for lunch' : 'Lunch'}</div><div class="lh">${p.lunch ? esc([p.lunch_at, p.lunch].filter(Boolean).join(', ')) : 'Not decided yet'}</div></div><button class="bt nv" data-a="plan">${p.lunch || p.apres ? 'Change' : 'Set it'}</button></div>${n > 0 ? `<div class="note">${n} ${n === 1 ? 'day' : 'days'} to go. Have a play, today's plans clear themselves each night.</div>` : ''}
  <div class="pad"><h2>Who's skiing with who</h2>${S.groups.map((g) => { const on = g.in.includes(S.me); return `<div class="gr"><div><b>${esc(g.name)}</b><div class="mu">${esc(g.in.map((m) => (mine(m) ? 'You' : nameOf(m))).join(', '))}${g.about ? '. ' + esc(g.about) : ''}</div></div><button class="sm ${on ? 'on' : ''}" data-a="grp" data-v="${esc(g.id)}" data-on="${on ? 1 : ''}">${on ? "You're in" : 'Join'}</button></div>`; }).join('') || '<p class="mu">No groups yet today.</p>'}${ui.addGroup ? '<form data-f="grp" class="col top"><input id="gn" maxlength="30" placeholder="Group name" aria-label="Group name" required><input id="ga" maxlength="60" placeholder="What\'s the plan? (optional)" aria-label="Plan"><div class="two c"><button type="button" class="bt ln" data-a="grpx">Cancel</button><button class="bt blu">Start group</button></div></form>' : '<button class="lk l" data-a="grpadd">Start a group</button>'}
  <div class="row top"><div><h2>${p.apres ? 'Après at ' + esc([p.apres, p.apres_at].filter(Boolean).join(', ')) : 'Après'}</h2><div class="mu">${S.apres.length} of ${S.members.length} in${S.apres.length ? ': ' + esc(S.apres.map((m) => (mine(m) ? 'you' : nameOf(m))).join(', ')) : ''}</div></div><button class="bt ${inA ? 'grn' : 'red'}" data-a="apres" data-on="${inA ? 1 : ''}">${inA ? "You're in" : 'Count me in'}</button></div></div>
  <div class="about"><h2>Getting about</h2><dl><dt>Out</dt><dd>Ski bus stop is about a minute from the chalet. Mitteregg lift is roughly 500m on foot.</dd><dt>Back</dt><dd>Daytime buses finish around 17:00. <a target="_blank" rel="noopener" href="https://www.saalbach.com/en/winter/ski-resort">Check the timetable</a></dd><dt>Late</dt><dd>${ui.taxi ? `<form data-f="taxi" class="inl"><input id="tx" type="tel" maxlength="40" aria-label="Taxi number" placeholder="Taxi number" value="${esc(S.info.taxi)}"><button class="bt blu">Save</button></form>` : S.info.taxi ? `Taxi: <a href="tel:${esc(S.info.taxi.replace(/[^\d+]/g, ''))}">${esc(S.info.taxi)}</a> <button class="lk" data-a="taxi">Change</button>` : '<button class="lk l" data-a="taxi">Add a taxi number for everyone</button>'}</dd></dl></div>`;
}
function placesTab() {
  const K = ['Après', 'Runs', 'Huts'], all = window.PLACES.concat(S.places).filter((p) => p.kind === ui.places).map((p) => ({ ...p, v: S.votes.filter((v) => v.place === p.id) })).sort((a, b) => b.v.length - a.v.length);
  return `<div class="chips three">${K.map((k, i) => `<button data-a="kind" data-v="${i}" class="${ui.places === i ? 'on' : ''}">${k}</button>`).join('')}</div><div class="pad0">${all.map((p) => { const on = p.v.some((v) => mine(v.member_id)); return `<div class="pl"><div><h2>${esc(p.name)}</h2><div class="mu">${esc(p.place)}</div><div>${esc(p.about)}</div><div class="lks">${p.kind === 1 ? '' : `<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + ' Saalbach-Hinterglemm')}">Find on a map</a>`}${p.by_member && mine(p.by_member) ? `<button class="lk" data-a="plx" data-v="${esc(p.id)}">Remove</button>` : ''}</div></div><button class="vt ${on ? 'on' : ''}" data-a="vote" data-v="${esc(p.id)}" data-on="${on ? 1 : ''}" aria-label="Up for ${esc(p.name)}"><b>${p.v.length}</b>up for it</button></div>`; }).join('')}</div><div class="foot">${ui.addPlace ? `<form data-f="place" class="col"><input id="pn" maxlength="40" placeholder="Name" aria-label="Name" required><input id="pp" maxlength="50" placeholder="Where is it?" aria-label="Where"><input id="pt" maxlength="90" placeholder="Why go?" aria-label="Why"><div class="two c"><button type="button" class="bt ln" data-a="plcx">Cancel</button><button class="bt blu">Add for everyone</button></div></form>` : '<button class="bt ln wide" data-a="plcadd">Add a place</button>'}</div>`;
}
const legs = (start) => (start === 0 ? window.ROUTE.slice(24).concat(window.ROUTE.slice(0, 24)) : window.ROUTE);
const liftsAt = (R, i) => R.slice(0, i).reduce((a, l) => a + l[2], 0);
const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const myCh = () => { const c = S.challenge.find((x) => mine(x.member_id)), l = store.get('route', { start: 0, leg: 0 }); return c ? { in: true, ...c } : { in: false, ...l, bailed: false }; };
function challenge() {
  const c = myCh(), R = legs(c.start), i = c.leg, done = liftsAt(R, i), tabs = `<div class="chips two2"><button data-a="ch" data-v="0" class="${ui.chal === 0 ? 'on' : ''}">Who's up for it</button><button data-a="ch" data-v="1" class="${ui.chal === 1 ? 'on' : ''}">Route</button></div>`;
  if (ui.chal === 0) {
    const P = S.challenge.slice().sort((a, b) => b.lifts - a.lifts);
    return tabs + `<div class="blue"><div class="h">32 lifts, one day</div><p>About 65km and 12,400m down, through Saalbach, Hinterglemm, Leogang and Fieberbrunn. Allow 6 to 7 hours without long stops.</p><button class="bt wide ${c.in ? 'wh' : ''}" data-a="chin">${c.in ? "You're in. Tap to drop out" : "I'm up for it"}</button></div><div class="pad"><h2>${P.length ? P.length + ' up for it' : 'Nobody yet. Go on.'}</h2>${P.map((p) => `<div class="kr c3"><b>${esc(mine(p.member_id) ? 'You' : nameOf(p.member_id))}</b>${bar((p.lifts / 32) * 100, p.bailed ? '#9aa9bb' : mine(p.member_id) ? '#ffc629' : '#0b56bf')}<span class="r">${p.bailed ? 'Bailed at ' + p.lifts : p.lifts === 32 ? 'Finished' : p.lifts ? 'Lift ' + p.lifts : 'Ready'}</span></div>`).join('')}${c.in ? `<button class="bt ln red2 wide top" data-a="bail">${c.bailed ? "I've changed my mind" : "I'm bailing for a beer"}</button>` : ''}</div><div class="about"><b>Fancy something shorter?</b> Saalbach circuit, about 2 hours. Hinterglemm circuit, about 3½ hours. None of this affects the leaderboard.</div>`;
  }
  const cur = R[i], nx = R[i + 1], e5 = R.findIndex((l) => l[0] === 'E5'), e6 = R.findIndex((l) => l[0] === 'E6');
  const warn = i === e5 ? "Decision point. If it's after 13:30, turn back here. The Fieberbrunn loop takes over two hours and E6, your lift home, shuts at 16:00." : i > e5 && i < e6 ? 'Be at E6 TirolS II before 16:00. It is your lift back from the Fieberbrunn side.' : i === e6 ? 'This is your lift back from the Fieberbrunn side. It shuts at 16:00.' : '';
  return tabs + `<div class="blue"><div class="row"><b>${done} of 32 lifts</b><b>${cur ? 'Aim to be on by ' + hm(Math.max(cur[4], Math.floor(510 + done * 14.5))) : 'Finished'}</b></div><div class="pg2"><i style="width:${(done / 32) * 100}%"></i></div>${cur ? `<div class="nx"><span class="cd">${cur[0]}</span><div>Ride<br><b>${cur[1]}</b></div></div><div class="ps2"><span>${cur[3] ? 'Then ski' : 'Then follow the signs'}</span>${cur[3] ? cur[3].split(' ').map((x) => `<i>${x}</i>`).join('') : ''}<span>${nx ? 'to ' + nx[0] : 'and you have finished'}</span></div>` : '<div class="h">All 32 done. Get the beers in.</div>'}${warn ? `<div class="warn" role="alert">${warn}</div>` : ''}<div class="two w"><button class="bt" data-a="leg" data-v="1">${cur ? 'Done, show me the next' : 'Start again'}</button><button class="bt gh" data-a="leg" data-v="-1">Undo</button></div></div><div class="pad">${i === 0 ? `<b>Where are you starting?</b><div class="grid2 top">${[['Hinterglemm', 'Best from the chalet'], ['Saalbach', "The resort's order"]].map((s, j) => `<button class="bt ${c.start === j ? 'blu' : 'ln'} two-l" data-a="start" data-v="${j}">${s[0]}<small>${s[1]}</small></button>`).join('')}</div>` : ''}${R.slice(i).map((l, j) => `<div class="lg"><span class="${j ? '' : 'cu'}">${l[0]}</span><div><b>${l[1]}</b><div class="mu">${l[3] ? (l[3].includes(' ') ? 'Pistes ' : 'Piste ') + l[3].split(' ').join(', ') : 'No piste listed, follow the signs'}</div></div><small>shuts<br><b>${hm(l[5])}</b></small></div>`).join('')}<p class="mu top">Lift order, pistes and core hours are from the resort, checked 23 December 2026. Target times are our estimate. Check what's open that morning on the <a target="_blank" rel="noopener" href="https://www.saalbach.com/en/winter/ski-resort/piste-map">live piste map</a>. To claim the resort's reward, track it in the Home of Lässig or iSKI app.</p></div>`;
}
const setCh = (o) => { const c = { ...myCh(), ...o }, lifts = liftsAt(legs(c.start), c.leg); store.set('route', { start: c.start, leg: c.leg }); if (!c.in) return draw(); return act('set_challenge', { p_in: true, p_start: c.start, p_leg: c.leg, p_lifts: lifts, p_bailed: c.bailed }, () => { const x = S.challenge.find((y) => mine(y.member_id)), v = { member_id: S.me, start: c.start, leg: c.leg, lifts, bailed: c.bailed }; if (x) Object.assign(x, v); else S.challenge.push(v); }); };

/* ---------- SOS ---------- */
let here = null;
async function sos() {
  $('#sos').hidden = false; $('#sosx').focus(); here = null; sosText('Finding your position…');
  try { here = await locate(); sosText(); } catch (e) { sosText(e.code === 1 ? "Location is switched off for this app. Read out the nearest lift or piste number instead." : 'No GPS fix. Read out the nearest lift or piste number instead.'); }
}
function sosText(m) {
  const t = here ? `${here.lat.toFixed(5)}, ${here.lng.toFixed(5)}` : '';
  $('#where').innerHTML = here ? `<b class="cds">${t}</b><br>Accurate to about ${Math.round(here.acc)}m. Say "latitude" for the first number and "longitude" for the second, plus the nearest lift or piste number.` : esc(m);
  $('#wa').href = 'https://wa.me/?text=' + encodeURIComponent('HELP NEEDED. ' + (S ? nameOf(S.me) + ' here. ' : '') + (here ? 'My location: https://www.google.com/maps/search/?api=1&query=' + here.lat.toFixed(5) + ',' + here.lng.toFixed(5) : 'I will send my location.'));
}

/* ---------- drawing and clicks ---------- */
const TITLES = { today: () => wd(today(), { weekday: 'long' }), chal: () => 'The Challenge', places: () => 'Runs and bars', board: () => 'Leaderboard' };
function draw(auto) {
  if (!S) return;
  const f = document.activeElement; if (auto && f && /INPUT|SELECT|TEXTAREA/.test(f.tagName)) return;
  document.body.dataset.tab = ui.tab;
  document.querySelectorAll('nav button').forEach((b) => b.setAttribute('aria-current', b.dataset.v === ui.tab ? 'page' : 'false'));
  $('#off').hidden = online && !box.length; $('#off').textContent = box.length ? 'No signal. ' + box.length + ' waiting to send' : 'No signal. Showing the last update';
  if (ui.tab === 'map') { $('#sheet').innerHTML = sheet(); drawPins(); document.querySelectorAll('#layers button').forEach((b) => b.setAttribute('aria-pressed', ui.layers[b.dataset.v])); return; }
  $('#title').textContent = TITLES[ui.tab]();
  const p = $('#page'), y = p.scrollTop; p.innerHTML = { today: todayTab, chal: challenge, places: placesTab, board }[ui.tab](); p.scrollTop = auto ? y : ui.keep ? y : 0; ui.keep = false;
}
const again = () => { ui.keep = true; draw(); };
const A = {
  tab: (v) => { placing = null; ui.tab = v; ui.view = 'home'; Object.assign(ui, { kmForm: false, plan: false, addGroup: false, addPlace: false, taxi: false }); draw(); if (v === 'map') setTimeout(() => map.invalidateSize(), 0); refresh(); },
  layer: (v) => { ui.layers[v] = !ui.layers[v]; if (v === 'runs') ui.layers.runs ? runs.addTo(map) : runs.remove(); draw(); },
  home: () => { placing = null; $('#map').classList.remove('placing'); ui.view = 'home'; draw(); }, drop: () => { ui.view = 'drop'; draw(); },
  note: (v) => dropPin(v), retry: () => dropPin(ui.note), taphere: () => dropPin(ui.note, true),
  stop: async () => { if (await act('clear_pin', {})) toast('Your pin is gone'); ui.view = 'home'; draw(); },
  coming: () => { const on = S.coming.some((c) => mine(c.member_id) && c.to_id === ui.sel); act('set_coming', { p_to: on ? null : ui.sel }); },
  chalet: async () => { const p = await askTap('where the chalet is'); ui.view = 'home'; if (p) await act('set_info', { p_key: 'chalet', p_value: p.lat.toFixed(5) + ',' + p.lng.toFixed(5) }); draw(); },
  day: (v) => { ui.day = v; again(); }, km: () => { const T = today(); ui.kmDay = T <= CFG.end ? T : CFG.end; ui.kmForm = true; draw(); $('#kmv')?.focus(); }, kmx: () => { ui.kmForm = false; draw(); },
  plan: () => { ui.plan = true; draw(); }, planx: () => { ui.plan = false; draw(); }, grpadd: () => { ui.addGroup = true; again(); $('#gn').focus(); }, grpx: () => { ui.addGroup = false; again(); },
  grp: (v, on) => { ui.keep = true; act('pick_group', { p_group: v, p_in: !on }); }, taxi: () => { ui.taxi = true; again(); $('#tx').focus(); },
  apres: (_, on) => { ui.keep = true; act('set_apres', { p_day: today(), p_in: !on }, () => { S.apres = S.apres.filter((m) => !mine(m)); if (!on) S.apres.push(S.me); }); },
  kind: (v) => { ui.places = +v; draw(); }, vote: (v, on) => { ui.keep = true; act('set_vote', { p_place: v, p_in: !on }, () => { S.votes = S.votes.filter((x) => !(x.place === v && mine(x.member_id))); if (!on) S.votes.push({ place: v, member_id: S.me }); }); },
  plcadd: () => { ui.addPlace = true; again(); $('#pn').focus(); }, plcx: () => { ui.addPlace = false; again(); }, plx: (v) => act('drop_place', { p_id: v }),
  ch: (v) => { ui.chal = +v; draw(); }, chin: () => { const c = myCh(); if (c.in) act('set_challenge', { p_in: false, p_start: 0, p_leg: 0, p_lifts: 0, p_bailed: false }); else setCh({ in: true }); }, bail: () => setCh({ bailed: !myCh().bailed }),
  start: (v) => setCh({ start: +v, leg: 0 }), leg: (v) => { const c = myCh(), n = c.leg + +v; setCh({ leg: n > 26 ? 0 : Math.max(0, n) }); },
  sos, sosx: () => { $('#sos').hidden = true; }, copy: async () => { try { await navigator.clipboard.writeText(here ? here.lat.toFixed(5) + ', ' + here.lng.toFixed(5) : ''); toast('Copied'); } catch { toast("Couldn't copy, read it out instead"); } }
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.tagName === 'BUTTON') e.preventDefault(); A[b.dataset.a](b.dataset.v, b.dataset.on); });
document.addEventListener('input', (e) => { if (e.target.id === 'kmv') kmHint(); });
document.addEventListener('change', (e) => { if (e.target.id === 'kmd') { ui.kmDay = e.target.value; e.target.blur(); draw(); } });
const readKm = () => { const t = $('#kmv').value.trim().replace(',', '.'); return /^\d{1,3}(\.\d+)?$/.test(t) && +t <= 200 ? Math.round(+t * 10) / 10 : null; };
function kmHint() {
  const v = readKm(), m = $('#kmsg'); if (v == null) { m.textContent = ''; return; }
  const D = days(), tot = (id) => D.reduce((a, d) => a + (kmFor(id, d) || 0), 0), my = tot(S.me) - (kmFor(S.me, ui.kmDay) || 0) + v, pos = S.members.filter((x) => !mine(x.id) && tot(x.id) > my).length + 1;
  m.className = ''; m.textContent = v > 120 ? "That's a huge day. Are you sure it isn't the Total?" : `That puts you on ${fkm(my)} km for the week, number ${pos}`;
}
const F = {
  note: () => dropPin($('#note').value.trim() || 'Skiing'),
  km: async () => { const v = readKm(), d = ui.kmDay; if (v == null) { $('#kmsg').className = 'bad'; $('#kmsg').textContent = 'Enter a number between 0 and 200'; return; } document.activeElement.blur(); if (await act('set_km', { p_day: d, p_km: v }, () => { S.km = S.km.filter((k) => !(mine(k.member_id) && k.day === d)); S.km.push({ member_id: S.me, day: d, km: v }); })) { ui.kmForm = false; ui.day = 'week'; draw(); } },
  plan: async () => { const v = (i) => $(i).value.trim(); const a = { p_day: today(), p_lunch: v('#pl'), p_lunch_at: v('#plt'), p_apres: v('#pa'), p_apres_at: v('#pat') }; document.activeElement.blur(); if (await act('set_plan', a)) { ui.plan = false; draw(); } },
  grp: async () => { const a = { p_day: today(), p_name: $('#gn').value.trim(), p_about: $('#ga').value.trim() }; if (!a.p_name) return; document.activeElement.blur(); if (await act('add_group', a)) { ui.addGroup = false; again(); } },
  place: async () => { const a = { p_kind: ui.places, p_name: $('#pn').value.trim(), p_place: $('#pp').value.trim(), p_about: $('#pt').value.trim() }; if (a.p_name.length < 2) return; document.activeElement.blur(); if (await act('add_place', a)) { ui.addPlace = false; again(); } },
  taxi: async () => { const v = $('#tx').value.trim(); document.activeElement.blur(); if (await act('set_info', { p_key: 'taxi', p_value: v })) { ui.taxi = false; again(); } },
  join: async (form) => {
    const m = $('#jm'), claim = form.dataset.claim === '1'; m.textContent = 'Joining…';
    try {
      if (!DEMO && !(await sb.auth.getSession()).data.session) { const r = await sb.auth.signInAnonymously(); if (r.error) throw r.error; }
      const r = await rpc('join_group_app', { p_code: $('#jc').value, p_name: $('#jn').value, p_claim: claim });
      if (r === 'ok') { document.activeElement.blur(); $('#join').hidden = true; await refresh(false); setTimeout(() => map.invalidateSize(), 0); return; }
      if (r === 'taken') { form.dataset.claim = '1'; $('#jb').textContent = "Yes, that's me"; m.textContent = 'Someone called that has already joined. Is that you on a new phone? If not, pick a different name.'; return; }
      m.textContent = { code: "That passcode isn't right. It's in the WhatsApp group.", name: 'Use a name between 2 and 16 letters.', wait: 'Too many wrong passcodes. Try again in 15 minutes.', full: 'The group is full.' }[r] || "That didn't work. Please try again.";
    } catch (e) { m.textContent = isNet(e) ? 'No signal. Try again in a minute.' : "Couldn't join just now. Please try again."; }
  }
};
document.addEventListener('submit', (e) => { e.preventDefault(); F[e.target.dataset.f](e.target); });
function welcome() { $('#join').hidden = false; $('#jcode').hidden = DEMO; $('#jc').required = !DEMO; $('#jdemo').hidden = !DEMO; }
document.addEventListener('input', (e) => { if (e.target.id === 'jn') { $('#join form').dataset.claim = ''; $('#jb').textContent = "Let's go"; } });

/* ---------- start ---------- */
let fresh = true; try { fresh = !sessionStorage.getItem('st:open'); sessionStorage.setItem('st:open', '1'); } catch { /* private mode */ }
const op = $('#open'), shut = () => op.remove();
if (!fresh) shut(); else { op.addEventListener('click', shut); setTimeout(shut, matchMedia('(prefers-reduced-motion: reduce)').matches ? 900 : 3500); }
if (!DEMO) sb = window.supabase.createClient(CFG.url, CFG.key);
initMap(); if (S) draw(); $('#demo').hidden = !DEMO;
(async () => { if (!DEMO) { try { const { data } = await sb.auth.getSession(); if (!data.session && navigator.onLine) return welcome(); } catch { /* offline */ } } refresh(); })();
// Only checks for news while the app is on screen, to spare the battery.
setInterval(() => { if (!document.hidden && S) refresh(); }, 45000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S) refresh(); });
addEventListener('online', () => S && refresh());
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js');
})();
