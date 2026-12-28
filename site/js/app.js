import { RailMap, REGIONS } from './map.js';
import { buildGraph, findRoute, dist } from './route.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const url = u => /^https:\/\//.test(u || '') ? esc(u) : '#/';
export const LV = {
  suspended: ['Suspended', 'No trains on all or most of the line'], partial: ['Partly cancelled', 'Some trains or sections are not running'],
  delay: ['Delayed', 'Trains are running late'], notice: ['Notice', 'The operator has posted information'],
  normal: ['Normal', 'No disruption reported'], nofeed: ['No live feed', 'This operator is not covered by a live source; check its own site'],
};
const KEYS = Object.keys(LV), BAD = KEYS.slice(0, 3);
const TYPE = { shinkansen: 'Shinkansen', jr: 'JR conventional', private: 'Private and third-sector', subway: 'Subway', tram: 'Tram', monorail: 'Monorail', agt: 'Automated guideway', maglev: 'Maglev', cable: 'Cable railway' };
const store = { get: () => { try { return JSON.parse(localStorage.jtFav || '[]'); } catch { return []; } }, set: v => { try { localStorage.jtFav = JSON.stringify(v); } catch { } } };
let fav = new Set(store.get()), N, S = { lines: {} }, G, map, near = null;
const f = { q: '', region: '', type: '', level: '' };
let home = ''; // search text on the status page

const get = async (n, opt) => { const r = await fetch(`data/${n}.json`, opt); if (!r.ok) throw Error(n + ' ' + r.status); return r.json(); };
const live = l => S.lines[l.i]?.s || 'nofeed';
// Known long-term closures count even where there is no live feed.
const level = l => { const k = live(l); return l.lt && ['normal', 'nofeed', 'notice'].includes(k) ? (l.lt.full ? 'suspended' : 'partial') : k; };
const said = l => { const s = S.lines[l.i]; return s && live(l) === level(l) ? s.en : l.lt ? `Closed long term: ${l.lt.sec}` : N.ops[l.o].n; };
const opLink = o => o.u || `https://www.google.com/search?q=${encodeURIComponent(o.ja + ' 運行情報')}`;
const st = i => N.st[i], en = s => s[1] || s[0];
const badge = k => `<span class="b ${k}"><i></i>${LV[k][0]}</span>`;
const plural = (n, w) => `${n.toLocaleString('en')} ${w}${n === 1 ? '' : 's'}`;
const jst = (t, o = { hour: '2-digit', minute: '2-digit' }) => new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Tokyo', ...o });
const ago = t => { const m = Math.round((Date.now() - new Date(t)) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 2880 ? `${plural(Math.round(m / 60), 'hour')} ago` : `${Math.round(m / 1440)} days ago`; };
const age = () => S.generatedAt ? (Date.now() - new Date(S.generatedAt)) / 6e4 : Infinity;

const row = (l, x = '') => { const k = level(l); return `<li><a class="row" href="#/line/${esc(l.i)}"><span class="nm"><b>${esc(l.n)}</b><small lang="ja">${esc(l.ja)}</small></span>${badge(k)}<span class="sub">${x || esc(k === 'normal' ? N.ops[l.o].n : said(l))}</span></a></li>`; };
const bySev = (a, b) => KEYS.indexOf(level(a)) - KEYS.indexOf(level(b)) || a.n.localeCompare(b.n);

function freshness() {
  const m = age(), el = $('#fresh');
  el.className = m > 90 ? 'old' : ''; 
  el.textContent = m === Infinity ? 'No live data loaded' : `${m > 90 ? 'Out of date: ' : ''}checked ${jst(S.generatedAt)} JST, ${ago(S.generatedAt)}`;
}

const views = {
  '': () => {
    const c = Object.fromEntries(KEYS.map(k => [k, 0])); N.lines.forEach(l => c[level(l)]++);
    const bad = N.lines.filter(l => BAD.includes(live(l))).length, fed = Object.keys(S.lines).length, blind = N.lines.length - fed, mine = N.lines.filter(l => fav.has(l.i)).sort(bySev);
    const hit = N.lines.filter(l => [...BAD, 'notice'].includes(live(l))).sort(bySev), lt = N.lines.filter(l => l.lt);
    const groups = N.regions.map((r, i) => [r, hit.filter(l => l.r[0] === i)]).filter(g => g[1].length);
    return `<h1>${!fed ? 'Live status is not available' : bad ? `${plural(bad, 'line')} disrupted today` : 'No disruption reported today'}</h1>
    ${age() > 90 && age() < Infinity ? `<p class="warn">This status was last checked ${ago(S.generatedAt)}. Check the operator before you travel.</p>` : ''}
    <input id="hq" type="search" value="${esc(home)}" aria-label="Find a line or station" placeholder="Find a line or station" autocomplete="off"><div id="hout" aria-live="polite">${findAll(home)}</div>
    <div id="hrest"${home ? ' hidden' : ''}>${groups.map(([r, ls]) => `<h2>${esc(r)}</h2><ul class="list">${ls.map(l => row(l)).join('')}</ul>`).join('')}
    ${S.other?.length ? `<h2>Other reports</h2><ul class="list">${S.other.map(o => `<li><span class="row"><span class="nm"><b lang="ja">${esc(o.ja)}</b></span>${badge(o.s)}<span class="sub">${esc(o.en)}</span></span></li>`).join('')}</ul>` : ''}
    ${mine.length ? `<h2>My lines</h2><ul class="list">${mine.map(l => row(l)).join('')}</ul>` : ''}
    <h2>All ${N.lines.length} lines</h2>
    <div class="bar" role="img" aria-label="${KEYS.map(k => LV[k][0] + ' ' + c[k]).join(', ')}">${KEYS.map(k => c[k] ? `<i class="${k}" style="flex-grow:${c[k]}"></i>` : '').join('')}</div>
    <div class="keys">${KEYS.map(k => `<button data-level="${k}" title="${LV[k][1]}">${badge(k)}<b>${c[k]}</b></button>`).join('')}</div>
    <p class="hint">${fed ? `Live status covers ${fed} of ${N.lines.length} lines. The other ${blind} have no open data feed, so they are shown as “No live feed” with a link to the operator.` : 'No live source could be read, so no line has a live status.'}</p>
    ${lt.length ? `<h2>Closed long term</h2><p>Sections shut for months or years after disaster damage. These are separate from today's live status.</p><ul class="list">${lt.sort((a, b) => a.n.localeCompare(b.n)).map(l => row(l, esc(l.lt.sec))).join('')}</ul>` : ''}
    ${mine.length ? '' : '<p class="hint">Open any line and choose “Follow” to keep it on this page.</p>'}</div>`;
  },
  lines: () => {
    const o = (v, t, c) => `<option value="${v}"${String(c) === String(v) ? ' selected' : ''}>${t}</option>`;
    return `<h1>All lines</h1>
    <div class="form"><label for="lq">Line or operator</label><input id="lq" type="search" value="${esc(f.q)}" placeholder="Yamanote, 近鉄, Hokkaido" autocomplete="off">
    <div class="sel"><label>Region<select id="fr">${o('', 'All regions', f.region)}${N.regions.map((r, i) => o(i, r, f.region)).join('')}</select></label>
    <label>Type<select id="ft">${o('', 'All types', f.type)}${Object.entries(TYPE).map(([k, v]) => N.lines.some(l => l.t === k) ? o(k, v, f.type) : '').join('')}</select></label>
    <label>Status<select id="fl">${o('', 'Any status', f.level)}${KEYS.map(k => o(k, LV[k][0], f.level)).join('')}</select></label></div></div><div id="out">${lineList()}</div>`;
  },
  line: id => {
    const l = N.lines.find(l => l.i === id); if (!l) return missing('line');
    const s = S.lines[id], k = level(l), op = N.ops[l.o], own = new Set(l.s.flat());
    return `<p class="crumb"><a href="#/lines">All lines</a></p><h1>${esc(l.n)}</h1><p class="ja" lang="ja">${esc(l.ja)}</p>
    <section class="now ${k}">${badge(k)}<p>${esc(s ? s.en : l.lt ? said(l) + '. No live feed for the rest of the line.' : `There is no open live feed for ${op.n}. Check with the operator before you travel.`)}</p>${s?.text && s.s !== 'normal' ? `<p lang="ja">${esc(s.text)}</p>` : ''}
    ${s ? `<small>${s.url ? `Read from the <a href="${url(s.url)}" target="_blank" rel="noopener">${esc(s.src)} status page</a>` : esc(s.src)}, ${jst(s.at || S.generatedAt)} JST</small>` : ''}</section>
    ${l.lt ? `<p class="warn"><b>Closed long term:</b> ${esc(l.lt.sec)}. ${esc(l.lt.why)} <a href="${url(l.lt.src)}" rel="noopener" target="_blank">Source</a></p>` : ''}
    <div class="acts"><button id="fav" data-id="${esc(id)}" aria-pressed="${fav.has(id)}">${fav.has(id) ? 'Following' : 'Follow'}</button><a class="btn" href="${url(opLink(op))}" rel="noopener" target="_blank">${op.u ? esc(op.n) + ' official site' : 'Find official status'}</a></div>
    <dl><dt>Operator</dt><dd><a href="#/operators/${esc(op.i)}">${esc(op.n)}</a></dd><dt>Type</dt><dd>${TYPE[l.t]}</dd><dt>Length</dt><dd>${l.km < 10 ? l.km.toFixed(1) : Math.round(l.km)} km of track route</dd><dt>Stations</dt><dd>${own.size}</dd><dt>Prefectures</dt><dd>${l.p.map(p => esc(N.prefs[p])).join(', ')}</dd></dl>
    ${l.note ? `<p>${esc(l.note)}</p>` : ''}
    <h2>Stations</h2>${l.s.map((b, i) => `${i ? '<p class="hint">Branch</p>' : ''}<ol class="stops ${k}">${b.map(x => { const o = N.at[x].filter(j => N.lines[j] !== l); return `<li><a href="#/station/${x}"><b>${esc(en(st(x)))}</b> <span lang="ja">${esc(st(x)[0])}</span></a>${o.length ? `<small>${o.slice(0, 4).map(j => `<a href="#/line/${esc(N.lines[j].i)}">${esc(N.lines[j].n)}</a>`).join(', ')}${o.length > 4 ? ` and ${o.length - 4} more` : ''}</small>` : ''}</li>`; }).join('')}</ol>`).join('')}`;
  },
  stations: () => `<h1>Stations</h1><div class="form"><label for="sq">Station name in English or Japanese</label><input id="sq" type="search" placeholder="Shinjuku, 新大阪" autocomplete="off"><button id="near">Stations near me</button></div><div id="out">${stationList('')}</div>`,
  station: id => {
    const s = st(+id); if (!s) return missing('station');
    const ls = N.at[id].map(j => N.lines[j]).sort(bySev), nb = near5(s).filter(x => x[0] !== +id).slice(0, 5), g = encodeURIComponent(s[0] + '駅');
    return `<p class="crumb"><a href="#/stations">Stations</a></p><h1>${esc(en(s))}</h1><p class="ja" lang="ja">${esc(s[0])}駅</p><p>${esc(N.prefs[s[4]] || '')}</p>
    <div class="acts"><a class="btn" href="#/route/${id}/">Route from here</a><a class="btn" href="https://www.google.com/maps/search/?api=1&query=${g}" target="_blank" rel="noopener">Departures and exits on Google Maps</a></div>
    <h2>${plural(ls.length, 'line')} here</h2><ul class="list">${ls.map(l => row(l)).join('')}</ul>
    <h2>Closest stations</h2><ul class="plain">${nb.map(([i, d]) => `<li><a href="#/station/${i}">${esc(en(st(i)))}</a> <small>${d.toFixed(1)} km</small></li>`).join('')}</ul>`;
  },
  route: (a, b) => {
    const v = i => i !== '' && st(+i) ? esc(en(st(+i))) : '';
    return `<h1>Route check</h1><p>Find a way between two stations and see whether any line on it is disrupted.</p>
    <form class="form" id="rf"><div class="ac"><label for="ra">From</label><input id="ra" data-i="${esc(a || '')}" value="${v(a ?? '')}" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="rao"><ul id="rao" role="listbox" hidden></ul></div>
    <div class="ac"><label for="rb">To</label><input id="rb" data-i="${esc(b || '')}" value="${v(b ?? '')}" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="rbo"><ul id="rbo" role="listbox" hidden></ul></div><button type="button" id="swap">Swap</button></form><div id="out">${a && b ? routes(+a, +b) : ''}</div>`;
  },
  operators: id => {
    const row1 = o => { const ls = N.lines.filter(l => N.ops[l.o] === o), bad = ls.filter(l => BAD.includes(level(l))).length; return `<li><a class="row" href="#/operators/${esc(o.i)}"><span class="nm"><b>${esc(o.n)}</b><small lang="ja">${esc(o.ja)}</small></span><span class="ct">${bad ? `${bad} disrupted of ` : ''}${plural(ls.length, 'line')}</span></a></li>`; };
    const o = id && N.ops.find(o => o.i === id);
    if (o) { const ls = N.lines.filter(l => N.ops[l.o] === o).sort(bySev); return `<p class="crumb"><a href="#/operators">Operators</a></p><h1>${esc(o.n)}</h1><p class="ja" lang="ja">${esc(o.ja)}</p><div class="acts"><a class="btn" href="${url(opLink(o))}" target="_blank" rel="noopener">${o.u ? 'Official site' : 'Find official status'}</a></div><ul class="list">${ls.map(l => row(l)).join('')}</ul>`; }
    return `<h1>${N.ops.length} operators</h1><p>Every company and city that runs passenger trains in Japan, largest networks first.</p><ul class="list">${[...N.ops].sort((a, b) => b.c - a.c || a.n.localeCompare(b.n)).map(row1).join('')}</ul>`;
  },
  guide: () => $('#guide').innerHTML + `<h2>Data and coverage</h2><ul class="plain">${(S.sources || []).map(s => `<li><b>${esc(s.name)}</b>: ${s.ok ? `${plural(s.count, 'line')} read ${ago(s.at)}` : esc(s.error || 'not available')}</li>`).join('')}</ul>${$('#credits').innerHTML}`,
};
const missing = w => `<h1>That ${w} isn't listed</h1><p><a href="#/${w}s">See all ${w}s</a></p>`;

const fold = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFKC').toLowerCase().replace(/[-'’\s・]/g, '').replace(/ou|oo/g, 'o').replace(/uu/g, 'u');
function match() {
  const q = fold(f.q);
  return N.lines.filter(l => (!q || l.key.includes(q)) && (f.region === '' || l.r.includes(+f.region)) && (!f.type || l.t === f.type) && (!f.level || level(l) === f.level));
}
function lineList() {
  const m = match(), by = new Map; m.forEach(l => (by.get(l.o) || by.set(l.o, []).get(l.o)).push(l));
  return m.length ? `<p aria-live="polite">${plural(m.length, 'line')}</p>` + [...by].sort((a, b) => b[1].length - a[1].length || N.ops[a[0]].n.localeCompare(N.ops[b[0]].n)).map(([o, ls]) => `<h2>${esc(N.ops[o].n)}</h2><ul class="list">${ls.sort((a, b) => a.n.localeCompare(b.n)).map(l => row(l)).join('')}</ul>`).join('') : '<p>No line matches. Try a shorter name or clear a filter.</p>';
}
function findSt(q, n = 30) {
  q = fold(q); if (!q) return [];
  const o = []; N.st.forEach((s, i) => { const k = s.k; let r = -1; if (k[0] === q || k[1] === q) r = 0; else if (k[0].startsWith(q) || k[1].startsWith(q)) r = 1; else if (q.length > 1 && (k[0].includes(q) || k[1].includes(q))) r = 2; if (r >= 0) o.push([r, -N.at[i].length, i]); });
  return o.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, n).map(x => x[2]);
}
const near5 = p => N.st.map((s, i) => [i, dist(p, s)]).sort((a, b) => a[1] - b[1]).slice(0, 12);
function stationList(q, n) {
  const li = (i, d) => { const ls = N.at[i].map(j => N.lines[j]), w = [...ls].sort(bySev)[0]; return `<li><a class="row" href="#/station/${i}"><span class="nm"><b>${esc(en(st(i)))}</b><small lang="ja">${esc(st(i)[0])}</small></span>${BAD.includes(level(w)) ? badge(level(w)) : ''}<span class="sub">${esc(N.prefs[st(i)[4]] || '')}${d != null ? `, ${d.toFixed(1)} km away` : ''} · ${ls.slice(0, 3).map(l => esc(l.n)).join(', ')}${ls.length > 3 ? ` +${ls.length - 3}` : ''}</span></a></li>`; };
  if (q) { const r = findSt(q, n); return r.length ? `<ul class="list">${r.map(i => li(i)).join('')}</ul>` : '<p>No station matches that name.</p>'; }
  if (near) return `<h2>Near you</h2><ul class="list">${near.map(([i, d]) => li(i, d)).join('')}</ul>`;
  return `<h2>Biggest interchanges</h2><ul class="list">${N.rank.slice(0, 20).map(i => li(i)).join('')}</ul>`;
}
function findAll(v) {
  const q = fold(v); if (!q) return '';
  const first = l => +fold(l.n).startsWith(q), ls = N.lines.filter(l => l.key.includes(q)).sort((a, b) => first(b) - first(a) || bySev(a, b)).slice(0, 8);
  return (ls.length ? `<h2>Lines</h2><ul class="list">${ls.map(l => row(l)).join('')}</ul>` : '') + (findSt(v, 1).length ? `<h2>Stations</h2>${stationList(v, 8)}` : '') || '<p>No line or station matches. Try a shorter name.</p>';
}
function routes(a, b) {
  if (a === b) return '<p>Choose two different stations.</p>';
  G ||= buildGraph(N.lines, N.st);
  const best = findRoute(G, a, b), hurt = r => r.legs.some(l => !l.walk && BAD.includes(level(N.lines[l.line])));
  if (!best) { map.trip = null; return '<p>These stations are not connected by rail. One of them may be on a separate network, such as Okinawa.</p>'; }
  const opts = [['Usual route', best]];
  if (hurt(best)) { const alt = findRoute(G, a, b, li => ({ suspended: Infinity, partial: 4, delay: 1.6 })[level(N.lines[li])] || 1); if (alt && alt.path.join() !== best.path.join()) opts.unshift(['Avoiding disruption', alt]); }
  map.trip = opts[0][1].path;
  const hm = m => m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')} min`;
  const o = encodeURIComponent(st(a)[0] + '駅'), d = encodeURIComponent(st(b)[0] + '駅');
  return opts.map(([t, r]) => { const rail = r.legs.filter(l => !l.walk); return `<h2>${t}</h2><p><b>About ${hm(r.min)}</b>, ${Math.round(r.km)} km, ${rail.length < 2 ? 'direct' : plural(rail.length - 1, 'change')}</p><ol class="legs">${r.legs.map(l => { const s0 = esc(en(st(l.st[0]))), s1 = esc(en(st(l.st.at(-1)))); if (l.walk) return `<li class="walk">Walk from ${s0} to ${s1}, about ${Math.round(l.min)} min</li>`; const L = N.lines[l.line], k = level(L); return `<li class="${k}"><a href="#/line/${esc(L.i)}"><b>${esc(L.n)}</b></a> ${badge(k)}<div>${s0} to ${s1}</div><small>${plural(l.st.length - 1, 'stop')}, about ${hm(l.min)}</small></li>`; }).join('')}</ol>`; }).join('') +
    `<p class="hint">Times are estimates from distance and typical speeds, not a timetable, and assume trains stop everywhere on local lines.</p><a class="btn" href="https://www.google.com/maps/dir/?api=1&origin=${o}&destination=${d}&travelmode=transit" target="_blank" rel="noopener">Timetable and fares on Google Maps</a>`;
}

function render(keep) {
  const [v = '', ...a] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent), name = views[v] ? v : '';
  map.sel = name === 'line' ? a[0] : null; map.trip = null; map.pin = name === 'station' ? +a[0] : null;
  const p = $('#panel'), y = p.scrollTop; p.innerHTML = views[name](...a); if (keep) p.scrollTop = y; else p.scrollTop = 0;
  document.querySelectorAll('nav a').forEach(x => { const h = x.getAttribute('href').slice(2); x.toggleAttribute('aria-current', h === name || h === name + 's'); });
  document.title = (p.querySelector('h1')?.textContent || 'Status') + ' – Japan Trains';
  map.show = name === 'lines' ? (s => l => s.has(l))(new Set(match())) : () => true;
  if (!keep) { if (map.sel) map.focusLine(map.sel); else if (map.pin != null) map.focusStation(map.pin); else if (map.trip) fitTrip(); }
  map.draw(); freshness();
}
const fitTrip = () => { const p = map.trip.map(i => map.st[i]); map.fitKm([Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))]); };

// The panel floats over the map, so tell the map which part of it is covered.
const phone = matchMedia('(max-width:820px)');
function inset() {
  const m = $('#map').getBoundingClientRect(), p = $('#panel').getBoundingClientRect();
  map.il = phone.matches ? 0 : p.right - m.left; map.ib = phone.matches ? m.height * .42 + 44 : 0;
}
function sheet(open) {
  document.body.classList.toggle('tall', open); const b = $('#sheet');
  b.textContent = open ? 'Show the map' : 'Show more of the list'; b.setAttribute('aria-expanded', open);
}
function events() {
  const p = $('#panel');
  addEventListener('hashchange', () => { render(); p.focus({ preventScroll: true }); });
  p.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'hq') { home = t.value.trim(); $('#hout').innerHTML = findAll(home); $('#hrest').hidden = !!home; return; }
    if (t.id === 'lq') f.q = t.value; else if (t.id === 'fr') f.region = t.value; else if (t.id === 'ft') f.type = t.value; else if (t.id === 'fl') f.level = t.value;
    else if (t.id === 'sq') { $('#out').innerHTML = stationList(t.value.trim()); return; }
    else if (t.id === 'ra' || t.id === 'rb') return suggest(t); else return;
    $('#out').innerHTML = lineList(); const s = new Set(match()); map.show = l => s.has(l); map.draw();
  });
  p.addEventListener('keydown', e => {
    const t = e.target; if (t.id !== 'ra' && t.id !== 'rb') return; const u = $('#' + t.id + 'o'), o = [...u.children]; let i = o.findIndex(x => x.ariaSelected === 'true');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!o.length) return; i = (i + (e.key === 'ArrowDown' ? 1 : -1) + o.length) % o.length; o.forEach((x, j) => x.ariaSelected = j === i); t.setAttribute('aria-activedescendant', o[i].id); }
    else if (e.key === 'Enter') { e.preventDefault(); const x = o[Math.max(i, 0)]; if (x) pick(t, x.dataset.i); } else if (e.key === 'Escape') u.hidden = true;
  });
  p.addEventListener('submit', e => e.preventDefault());
  p.addEventListener('focusout', e => { const u = e.target.id && $('#' + e.target.id + 'o'); if (u) setTimeout(() => u.hidden = true, 150); });
  p.addEventListener('pointerdown', e => { const o = e.target.closest('.ac li'); if (o) { e.preventDefault(); pick($('#' + o.parentNode.id.slice(0, 2)), o.dataset.i); } });
  p.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.level) { Object.assign(f, { q: '', region: '', type: '', level: b.dataset.level }); location.hash = '#/lines'; }
    if (b.id === 'fav') { const i = b.dataset.id; fav.has(i) ? fav.delete(i) : fav.add(i); store.set([...fav]); render(true); $('#fav').focus(); }
    if (b.id === 'swap') { const [x, y] = [$('#ra').dataset.i, $('#rb').dataset.i]; location.hash = `#/route/${y}/${x}`; }
    if (b.id === 'near') { b.textContent = 'Finding you…'; if (!navigator.geolocation) b.textContent = 'Location is not available'; else navigator.geolocation.getCurrentPosition(g => { near = near5([0, 0, g.coords.longitude, g.coords.latitude]); $('#sq').value = ''; $('#out').innerHTML = stationList(''); b.textContent = 'Stations near me'; map.focusStation(near[0][0]); }, () => b.textContent = 'Location was not shared', { timeout: 1e4 }); }
  });
  $('#regions').innerHTML = '<button data-r="-1">Japan</button>' + REGIONS.map((r, i) => `<button data-r="${i}">${r[0]}</button>`).join('');
  $('#regions').addEventListener('click', e => { const r = e.target.dataset.r; if (r) r < 0 ? map.home() : map.fit(REGIONS[r][1]); });
  const h = $('#sheet'); let y0 = 0, dragged = false;
  h.onpointerdown = e => { y0 = e.clientY; dragged = false; h.setPointerCapture(e.pointerId); };
  h.onpointerup = e => { const d = e.clientY - y0; if (Math.abs(d) > 24) { dragged = true; sheet(d < 0); } };
  h.onclick = () => { if (!dragged) sheet(!document.body.classList.contains('tall')); dragged = false; };
  p.addEventListener('focusin', e => { if (phone.matches && e.target.tagName === 'INPUT') sheet(true); }); // room for the keyboard
  addEventListener('hashchange', () => sheet(false));
  addEventListener('resize', inset);
  phone.addEventListener('change', () => { sheet(false); inset(); map.resize(); if (map.sel) map.focusLine(map.sel); else if (map.pin != null) map.focusStation(map.pin); else if (map.trip) fitTrip(); else map.home(); });
  $('#in').onclick = () => map.zoom(1.6); $('#out-z').onclick = () => map.zoom(1 / 1.6);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => map.theme());
  new MutationObserver(() => map.theme()).observe(document.documentElement, { attributeFilter: ['data-theme'] });
}
function suggest(t) { const u = $('#' + t.id + 'o'), r = findSt(t.value, 8); t.dataset.i = ''; u.innerHTML = r.map((i, n) => `<li role="option" id="${t.id}-${n}" data-i="${i}" aria-selected="false"><b>${esc(en(st(i)))}</b> <span lang="ja">${esc(st(i)[0])}</span> <small>${esc(N.prefs[st(i)[4]] || '')}</small></li>`).join(''); u.hidden = !r.length; t.setAttribute('aria-expanded', !!r.length); }
function pick(t, i) { t.dataset.i = i; t.value = en(st(+i)); $('#' + t.id + 'o').hidden = true; const a = $('#ra').dataset.i, b = $('#rb').dataset.i; if (a && b) location.hash = `#/route/${a}/${b}`; else $(a ? '#rb' : '#ra').focus(); }

async function poll() { try { const s = await get('status', { cache: 'no-cache' }); if (s.generatedAt !== S.generatedAt) { S = s; if (N && !/^(INPUT|SELECT)$/.test(document.activeElement.tagName)) render(true); else map.draw(); } } catch { } freshness(); }

async function start() {
  map = new RailMap($('#map'), {
    onLine: l => location.hash = '#/line/' + encodeURIComponent(l.i), onStation: i => location.hash = '#/station/' + i,
    describe: h => h.line ? `${h.line.n}: ${LV[level(h.line)][0]}` : en(st(h.st)),
  });
  map.level = level; map.live = live; inset();
  const net = get('network'), geo = get('geo'); map.setBase(await get('base'));
  const [n, g, s] = await Promise.all([net, geo, get('status', { cache: 'no-cache' }).catch(() => ({ lines: {} }))]);
  S = s; N = n; N.at = N.st.map(() => []);
  N.lines.forEach((l, j) => { for (const i of new Set(l.s.flat())) N.at[i].push(j); N.ops[l.o].c = (N.ops[l.o].c || 0) + 1; l.key = [l.n, l.ja, N.ops[l.o].n, N.ops[l.o].ja].map(fold).join('|'); });
  N.st.forEach(s => s.k = [fold(s[0]), fold(s[1] || '')]);
  N.rank = N.st.map((_, i) => i).sort((a, b) => N.at[b].length - N.at[a].length);
  map.rank = N.rank; map.setLines(N.lines, g, N.st); events(); render(); setInterval(poll, 12e4); document.addEventListener('visibilitychange', () => document.hidden || poll());
}
start().catch(e => { console.error(e); $('#panel').innerHTML = '<h1>The map data did not load</h1><p>Check your connection and reload the page.</p>'; });
