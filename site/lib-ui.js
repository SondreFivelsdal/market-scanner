// Fanen «Grafbibliotek»: alle analysegrafene samlet (inspirert av IntoTheCryptoverse). Venstre: søk, favoritter og kategorier.
// Hovedfelt: rutenett med miniatyrgrafer, eller én graf med innstillinger øverst og beskrivelse, bruk og datakilde under.
(() => {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const NS = 'http://www.w3.org/2000/svg', sv = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const rc = c => typeof c === 'string' && c.startsWith('var(') ? css(c.slice(4, -1)) : c;
  const S = { c: null, q: '', fav: new Set(), p: {}, lin: {}, fng: null, fngErr: false, thumbs: {}, tkey: '', chs: [], built: false };
  try { S.fav = new Set(JSON.parse(localStorage.getItem('ms-libfav') || '[]')); } catch (e) { /* ingen lagring */ }
  const saveFav = () => { try { localStorage.setItem('ms-libfav', JSON.stringify([...S.fav])); } catch (e) { /* ignorer */ } };
  const C = () => LIBC.C.filter(c => !c.avail || c.avail()), // grafer med avail() vises bare når dataene finnes
    nf = (v, d) => LIBC.nf(v, d), pct = (v, d) => LIBC.pct(v, d);
  // ---------------------------------------------------------------- data
  function data() { const ev = dash.data('events'), cy = dash.data('cycle');
    if (!S.fng && !S.fngErr && !S.fngP) S.fngP = fetch('https://api.alternative.me/fng/?limit=0').then(r => r.json()).then(j => { S.fng = (j.data || []).map(x => ({ d: Math.floor(+x.timestamp / 86400), v: +x.value })).reverse(); render(); }).catch(() => { S.fngErr = true; render(); });
    return { ev: ev && ev.status === 'ok' ? ev.data : null, cy: cy && cy.status === 'ok' ? cy.data : null, fng: S.fng, st: { ev: ev && ev.status, cy: cy && cy.status, fng: S.fng ? 'ok' : S.fngErr ? 'error' : 'loading' } }; }
  const ready = (c, D) => (c.need || []).every(k => D[k]);
  const missing = (c, D) => (c.need || []).filter(k => !D[k]).map(k => D.st[k] === 'error' || D.st[k] === 'missing' ? `${({ ev: 'kursdata', cy: 'on-chain-data', fng: 'Fear & Greed' })[k]} mangler` : 'henter …');
  const params = c => { const p = S.p[c.id] || (S.p[c.id] = {}); (c.ctl || []).forEach(x => { if (p[x.k] == null) p[x.k] = x.def; }); return p; };
  function calc(c, D, p) { if (!c.calc || !ready(c, D)) return null; try { return c.calc(D, p || params(c)); } catch (e) { console.error(c.id, e); return null; } }
  // ---------------------------------------------------------------- miniatyr
  function thumb(c, D) {
    const box = sv('svg', { viewBox: '0 0 240 96', class: 'lthumb', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    if (c.link && !c.calc) { const t = sv('text', { x: 120, y: 54, 'text-anchor': 'middle', fill: css('--muted'), 'font-size': 13 }); t.textContent = '→ ' + c.link.lab; box.append(t); return box; }
    const o = ready(c, D) ? (S.thumbs[c.id] !== undefined ? S.thumbs[c.id] : (S.thumbs[c.id] = calc(c, D, Object.fromEntries((c.ctl || []).map(x => [x.k, x.def]))))) : null;
    if (!o) { const t = sv('text', { x: 120, y: 54, 'text-anchor': 'middle', fill: css('--muted'), 'font-size': 12 }); t.textContent = ready(c, D) ? 'Ingen data' : missing(c, D)[0] || ''; box.append(t); return box; }
    if (o.kind === 'heat') { const H = o.heat, R = Math.min(H.rows.length, 9), Cn = H.cols.length - 1, w = 240 / Cn, h = 96 / R; for (let i = 0; i < R; i++) for (let j = 0; j < Cn; j++) { const v = H.vals[i][j]; box.append(sv('rect', { x: j * w + 0.5, y: i * h + 0.5, width: w - 1, height: h - 1, fill: v == null ? 'transparent' : heatCol(v, 0.25) })); } return box; }
    if (o.kind === 'bars') { const mx = Math.max(...o.bars.map(b => b.v)) || 1, w = 240 / o.bars.length; o.bars.forEach((b, i) => { const h = b.v / mx * 88; box.append(sv('rect', { x: i * w + 2, y: 96 - h, width: w - 4, height: h, fill: b.on ? b.col : css('--blue'), opacity: b.on ? 1 : 0.7 })); }); return box; }
    const P = o.panes[0], ss = (o.kind === 'overlay' ? P.series : P.series.slice(-3)).filter(s => s.data.length > 1), all = []; ss.forEach(s => s.data.forEach(d => all.push(d)));
    if (!all.length) return box; const f = v => P.log && v > 0 ? Math.log(v) : v, t0 = Math.min(...ss.map(s => s.data[0].time)), t1 = Math.max(...ss.map(s => s.data[s.data.length - 1].time)); let lo = Infinity, hi = -Infinity; for (const d of all) { const v = f(d.value); if (isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    const X = t => (t - t0) / (t1 - t0 || 1) * 238 + 1, Y = v => 92 - (f(v) - lo) / (hi - lo || 1) * 88;
    ss.forEach(s => { const n = s.data.length, step = Math.max(1, Math.floor(n / 140)), q = []; for (let i = 0; i < n; i += step) q.push(s.data[i]); q.push(s.data[n - 1]);
      if (q.some(d => d.color)) for (let i = 1; i < q.length; i++) box.append(sv('line', { x1: X(q[i - 1].time), y1: Y(q[i - 1].value), x2: X(q[i].time), y2: Y(q[i].value), stroke: rc(q[i].color || s.color), 'stroke-width': 1.6 }));
      else box.append(sv('path', { d: q.map((d, i) => (i ? 'L' : 'M') + X(d.time).toFixed(1) + ' ' + Y(d.value).toFixed(1)).join(''), fill: 'none', stroke: rc(s.color), 'stroke-width': s.dash ? 0.8 : 1.4, opacity: s.dash ? 0.7 : 1 })); });
    return box; }
  const heatCol = (v, sc) => { const a = Math.min(1, Math.abs(v) / sc) * 0.8 + 0.08; return v >= 0 ? `rgba(38,166,154,${a})` : `rgba(239,83,80,${a})`; };
  // ---------------------------------------------------------------- oppsett
  function build(root) { root.replaceChildren(); const lay = el('div', 'libgrid'), side = el('aside', 'libside'), main = el('div', 'libmain'); side.id = 'lib-side'; main.id = 'lib-main';
    const q = el('input', 'evsearch'); q.type = 'search'; q.placeholder = 'Søk i grafer'; q.setAttribute('aria-label', 'Søk i grafer'); q.addEventListener('input', () => { S.q = q.value; if (S.c) dash.setParams({ c: null }); else { sideList(); grid(); } });
    const nav = el('nav', 'libnav'); nav.id = 'lib-nav'; side.append(q, nav); lay.append(side, main); root.append(lay); }
  function match(c) { const q = S.q.trim().toLowerCase(); return !q || (c.t + ' ' + (c.d || '') + ' ' + c.cat).toLowerCase().includes(q); }
  function sideList() { const nav = document.getElementById('lib-nav'); if (!nav) return; const it = c => { const b = el('button', 'lni' + (S.c === c.id ? ' on' : ''), c.t); b.type = 'button'; b.addEventListener('click', () => open(c)); return b; };
    const sec = (t, list, key) => { const d = el('details', 'lsec'); d.open = S.q.trim() !== '' || key === 'fav' || (S.c && list.some(c => c.id === S.c)) || S.open === key; d.addEventListener('toggle', () => { if (d.open) S.open = key; }); d.append(el('summary', null, `${t} (${list.length})`), ...list.map(it)); return d; };
    const fav = C().filter(c => S.fav.has(c.id) && match(c)), out = []; if (fav.length) out.push(sec('★ Favoritter', fav, 'fav'));
    for (const cat of LIBC.CATS) { const l = C().filter(c => c.cat === cat && match(c)); if (l.length) out.push(sec(cat, l, cat)); }
    nav.replaceChildren(...(out.length ? out : [el('p', 'muted small', 'Ingen treff.')])); }
  const open = c => { if (c.link && !c.calc) { const L = c.link; dash.setParams(Object.assign({ tab: L.tab }, L.ev ? { ev: L.ev } : {}, L.a ? { a: L.a } : {})); window.scrollTo({ top: 0 }); return; } dash.setParams({ c: c.id }); window.scrollTo({ top: 0 }); };
  function star(c, small) { const b = el('button', 'lstar' + (S.fav.has(c.id) ? ' on' : ''), S.fav.has(c.id) ? '★' : '☆'); b.type = 'button'; b.title = S.fav.has(c.id) ? 'Fjern fra favoritter' : 'Legg til i favoritter'; b.setAttribute('aria-label', b.title);
    b.addEventListener('click', e => { e.stopPropagation(); S.fav.has(c.id) ? S.fav.delete(c.id) : S.fav.add(c.id); saveFav(); sideList(); if (small) grid(); else b.replaceWith(star(c)); }); return b; }
  // ---------------------------------------------------------------- rutenett
  function grid() { const main = document.getElementById('lib-main'), D = data(), out = [];
    for (const cat of LIBC.CATS) { const l = C().filter(c => c.cat === cat && match(c)); if (!l.length) continue; const g = el('div', 'lcards');
      l.forEach(c => { const card = el('div', 'lcard'), b = el('button', 'lcb'); b.type = 'button'; b.append(thumb(c, D), el('b', null, c.t), el('span', 'muted small', c.d || '')); b.addEventListener('click', () => open(c)); card.append(b, star(c, true)); g.append(card); });
      out.push(el('h3', 'lcat', cat), g); }
    main.replaceChildren(...(out.length ? out : [el('p', 'muted', 'Ingen grafer matcher søket.')])); }
  // ---------------------------------------------------------------- én graf
  function detail(c) { const main = document.getElementById('lib-main'), D = data(), p = params(c);
    const bar = el('div', 'lbar'), back = el('button', 'tb', '← Alle grafer'); back.type = 'button'; back.addEventListener('click', () => dash.setParams({ c: null })); bar.append(back, el('span', 'tsep'));
    (c.ctl || []).forEach(x => { const w = el('label', 'lctl'); w.append(el('span', null, x.lab));
      if (x.type === 'asset') { const s = el('select', 'evsel'); x.list.filter(k => D.ev && D.ev.assets[k]).forEach(k => s.append(new Option(D.ev.assets[k].name, k))); s.value = p[x.k]; s.addEventListener('change', () => { p[x.k] = s.value; detail(c); }); w.append(s); }
      else { const g = el('div', 'tgroup'); x.opts.forEach(([v, l]) => { const b = el('button', 'tb', l); b.type = 'button'; b.setAttribute('aria-pressed', p[x.k] === v ? 'true' : 'false'); b.addEventListener('click', () => { p[x.k] = v; detail(c); }); g.append(b); }); w.append(g); }
      bar.append(w); });
    const o = calc(c, D, p), P0 = o && o.panes && o.panes[0];
    if (P0 && P0.log != null) { const lin = !!S.lin[c.id], w = el('label', 'lctl'), g = el('div', 'tgroup'); [['Lineær', true], ['Logaritmisk', false]].forEach(([l, v]) => { const b = el('button', 'tb', l); b.type = 'button'; b.setAttribute('aria-pressed', lin === v ? 'true' : 'false'); b.addEventListener('click', () => { S.lin[c.id] = v; detail(c); }); g.append(b); }); w.append(el('span', null, 'Prisskala'), g); bar.append(w); }
    bar.append(el('span', 'grow'), star(c));
    const head = el('div', 'lhead'); head.append(el('h2', null, c.t), el('span', 'muted small', o && o.head ? o.head : ''));
    const host = el('div', 'lchart'), lg = el('div', 'legend');
    const info = el('div', 'linfo'); info.append(el('h3', null, 'Beskrivelse'), el('p', null, c.desc || c.d || ''), el('h3', null, 'Bruk'), el('p', null, c.use || ''), el('p', 'muted small', 'Datakilde: ' + (c.src || '–')));
    if (c.link) { const a = el('button', 'rlk', c.link.lab); a.type = 'button'; a.addEventListener('click', () => { const L = c.link; dash.setParams(Object.assign({ tab: L.tab, c: null }, L.ev ? { ev: L.ev } : {}, L.a ? { a: L.a } : {})); }); info.append(a); }
    main.replaceChildren(bar, head, host, lg, info);
    if (!o) { host.replaceChildren(el('p', 'muted lempty', ready(c, D) ? 'Ingen data for dette valget.' : missing(c, D).join(', '))); host.classList.add('empty'); return; }
    if (o.kind === 'heat') { host.classList.add('auto'); host.append(heatTable(o.heat)); return; }
    if (o.kind === 'bars') { host.classList.add('auto'); host.append(barsView(o)); return; }
    requestAnimationFrame(() => draw(host, lg, o, c)); }
  // ---------------------------------------------------------------- grafer: én LightweightCharts per panel, synkronisert tid og krysshår
  function draw(host, lg, o, c) {
    const LW = window.LightweightCharts; if (!LW) return; S.chs.forEach(ch => { try { ch.remove(); } catch (e) { /* ok */ } }); S.chs = []; host.replaceChildren();
    const ov = o.kind === 'overlay', dayLab = t => `Dag ${Math.round(t / 86400) - 1}`, H = host.clientHeight || 520, items = [];
    const fmt = f => f === 'x' ? v => nf(v, v < 10 ? 2 : 0) + '×' : f === 'pct' || f === 'pct0' ? v => pct(v) : f === 'pctu' ? v => nf(v * 100, 0) + ' %' : f === 'pctm' ? v => pct(v - 1) : f === 'btc' ? v => Number(v).toPrecision(3) : null;
    o.panes.forEach((P, k) => { const div = el('div', 'lpane'); div.style.height = Math.round(H * P.h) + 'px'; host.append(div); const last = k === o.panes.length - 1, f = fmt(P.fmt);
      const ch = LW.createChart(div, { autoSize: true, localization: Object.assign({ locale: 'nb-NO', dateFormat: 'dd.MM.yy' }, ov ? { timeFormatter: dayLab } : {}, { priceFormatter: f || (v => nf(v, Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 1 ? 2 : 3)) }),
        layout: { background: { type: 'solid', color: css('--panel') }, textColor: css('--muted'), fontFamily: getComputedStyle(document.body).fontFamily, fontSize: 11, attributionLogo: false },
        grid: { vertLines: { visible: false }, horzLines: { color: css('--grid') } }, rightPriceScale: { borderColor: css('--line'), minimumWidth: 76, mode: P.log && !S.lin[c.id] ? 1 : 0, scaleMargins: P.rightTight ? { top: 0.02, bottom: 0.02 } : { top: 0.1, bottom: 0.1 } }, leftPriceScale: { visible: P.series.some(s => s.scale === 'left'), borderColor: css('--line'), mode: P.leftLog && !S.lin[c.id] ? 1 : 0, scaleMargins: P.leftTight ? { top: 0.02, bottom: 0.02 } : { top: 0.1, bottom: 0.1 } },
        timeScale: Object.assign({ borderColor: css('--line'), visible: last, rightOffset: 4, minBarSpacing: 0.01 }, ov ? { tickMarkFormatter: dayLab } : {}), crosshair: { mode: 0 } });
      let first = null; P.series.forEach(s => { const base = { priceLineVisible: false, lastValueVisible: !s.quiet, crosshairMarkerVisible: !s.quiet, title: '', priceScaleId: s.scale === 'left' ? 'left' : 'right' }, col = rc(s.color); let x;
        if (s.type === 'hist') x = ch.addHistogramSeries(Object.assign(base, { color: col, lastValueVisible: false }));
        else if (s.type === 'area') x = ch.addAreaSeries(Object.assign(base, { lineColor: col, topColor: col + '40', bottomColor: col + '05', lineWidth: s.w || 2 }));
        else if (s.type === 'band') x = ch.addBaselineSeries(Object.assign(base, { baseValue: { type: 'price', price: s.base }, topLineColor: 'rgba(0,0,0,0)', bottomLineColor: 'rgba(0,0,0,0)', topFillColor1: s.fill, topFillColor2: s.fill, bottomFillColor1: s.fill, bottomFillColor2: s.fill, lineWidth: 1, lastValueVisible: false, crosshairMarkerVisible: false })); // fast fargefelt mellom base og verdien
        else if (s.type === 'baseline') x = ch.addBaselineSeries(Object.assign(base, { baseValue: { type: 'price', price: s.base || 0 }, topLineColor: '#ef5350', topFillColor1: 'rgba(239,83,80,.25)', topFillColor2: 'rgba(239,83,80,.03)', bottomLineColor: '#26a69a', bottomFillColor1: 'rgba(38,166,154,.03)', bottomFillColor2: 'rgba(38,166,154,.28)', lineWidth: 1.5 }));
        else x = ch.addLineSeries(Object.assign(base, { color: col, lineWidth: s.w || 1.5, lineStyle: s.dash ? 2 : 0, crosshairMarkerVisible: false }));
        x.setData(s.data.map(d => d.color ? Object.assign({}, d, { color: rc(d.color) }) : d)); if (s.markers) x.setMarkers(s.markers); const rg = s.range || (s.scale !== 'left' && P.range); if (rg) x.applyOptions({ autoscaleInfoProvider: () => ({ priceRange: { minValue: rg[0], maxValue: rg[1] } }) });
        if (!first && !s.quiet) first = x; if (s.name) items.push([s.name, s.type === 'baseline' ? '#9ca3af' : col, s.dash]); });
      (P.levels || []).forEach(v => first && first.createPriceLine(typeof v === 'object' ? { price: v.v, color: v.col, lineWidth: v.w || 1, lineStyle: v.dash ? 2 : 0, axisLabelVisible: !!v.title, title: v.title || '' } : { price: v, color: css('--axis'), lineWidth: 1, lineStyle: 2, axisLabelVisible: false }));
      ch.timeScale().fitContent(); S.chs.push(ch); if (window.ZOOM) ZOOM.attach(ch, div, { onReset: () => S.chs.forEach(x => x.timeScale().fitContent()), quiet: k > 0 }); });
    let lock = false; S.chs.forEach(a => a.timeScale().subscribeVisibleLogicalRangeChange(r => { if (lock || !r) return; lock = true; S.chs.forEach(b => { if (b !== a) try { b.timeScale().setVisibleLogicalRange(r); } catch (e) { /* ok */ } }); lock = false; }));
    lg.replaceChildren(...items.map(([n, col, dsh]) => { const s = el('span'), i = el('i'); i.style.borderTopColor = col; if (dsh) i.style.borderTopStyle = 'dashed'; s.append(i, document.createTextNode(n)); return s; })); }
  function heatTable(H) { const all = H.vals.flatMap(r => r.slice(0, -1)).filter(v => v != null).map(Math.abs).sort((a, b) => a - b), sc = all[Math.floor(all.length * 0.9)] || 0.1;
    const t = el('table', 't heat'), hr = el('tr'); hr.append(el('th', 'l', '')); H.cols.forEach(c => hr.append(el('th', null, c))); t.append(hr);
    const td = (v, share, year) => { const d = el('td', null, v == null ? '' : share ? pct(v) : pct(v, Math.abs(v) < 0.1 ? 1 : 0)); if (v != null && !share) d.style.background = heatCol(v, year ? sc * 3 : sc); if (year) d.classList.add('yr'); return d; };
    H.rows.forEach((y, i) => { const tr = el('tr'); tr.append(el('th', 'l', y)); H.vals[i].forEach((v, j) => tr.append(td(v, false, j === H.cols.length - 1))); t.append(tr); });
    H.foot.forEach((f, k) => { const tr = el('tr', k ? 'foot' : 'foot first'); tr.append(el('th', 'l', f.n)); f.v.forEach((v, j) => tr.append(td(v, f.share, j === H.cols.length - 1 && !f.share))); t.append(tr); });
    const w = el('div', 'tw'); w.append(t); return w; }
  function barsView(o) { const mx = Math.max(...o.bars.map(b => b.v)) || 1, g = el('div', 'lbars'); o.bars.forEach(b => { const c = el('div', 'lbar1' + (b.on ? ' on' : '')), f = el('i'); f.style.height = (b.v / mx * 100) + '%'; f.style.background = b.col; c.append(el('span', 'v', o.fmt(b.v)), f, el('span', 'l', b.label)); g.append(c); }); return g; }
  // ---------------------------------------------------------------- inngang
  function render() { const root = document.getElementById('lib-in'); if (!root || typeof LIBC === 'undefined') return; if (!S.built) { S.built = true; build(root); }
    const D = data(), key = `${D.ev ? D.ev.built : ''}|${D.cy ? D.cy.built : ''}|${D.fng ? D.fng.length : 0}`; if (key !== S.tkey) { S.tkey = key; S.thumbs = {}; }
    const p = dash.params(), c = p.c && LIBC.byId[p.c]; S.c = c ? c.id : null; sideList();
    const sig = `${S.c}|${key}`; if (sig === S.sig) return; S.sig = sig; if (c) detail(c); else grid(); }
  window.LIBUI = { render, _S: S };
})();
