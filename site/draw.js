// Tegneverktøy for grafene, bygd som venstrestripen i TradingView: én knapp per verktøygruppe, en pil som åpner en liste med alle
// verktøyene i gruppen (husker sist brukte), hurtigtaster (⌥T, ⌥H …), magnet (svak/sterk), Cmd/Ctrl = lås til nærmeste veke,
// bli i tegnemodus, lås, skjul, angre (Cmd/Ctrl+Z) og en liten verktøylinje for farge/tykkelse når en tegning er valgt.
// Tegningene lagres i nettleseren per coin som punkter (tid + pris), så de følger med når du bytter tidsramme eller fane.
// Bruk: const D = DRAW.create({ ch, series, host, bars: () => B, step: () => ms, key: () => 'BTC', toTime: t => sek, onScale, onChange });
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg', LS = 'ms-draw2', LSU = 'ms-draw-ui';
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), ALT = MAC ? '⌥' : 'Alt+';
  const FIB = [[0, '#787b86'], [0.236, '#f23645'], [0.382, '#ff9800'], [0.5, '#4caf50'], [0.618, '#089981'], [0.702, '#00bcd4'], [0.786, '#2962ff'], [1, '#787b86'], [1.618, '#9c27b0']];
  const FIBX = [[0, '#787b86'], [0.618, '#f23645'], [1, '#089981'], [1.272, '#00bcd4'], [1.618, '#2962ff'], [2, '#9c27b0'], [2.618, '#e91e63']];
  const FT = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
  const SW = ['#2962ff', '#089981', '#f23645', '#ff9800', '#9c27b0', '#e4e7eb', '#787b86'];
  // ---------------------------------------------------------------- ikoner (20×20, strek)
  const P = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>`;
  const O = (x, y, r = 1.8) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--panel)" stroke="currentColor" stroke-width="1.2"/>`;
  const ICON = {
    cross: P('M10 2v6M10 12v6M2 10h6M12 10h6'), arrowc: '<path d="M5 3l11 6.5-4.8 1.2L9 15.5z" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/>',
    trend: P('M4 16L16 4') + O(4, 16) + O(16, 4), arrow: P('M4 16L16 4M10.5 4H16v5.5') + O(4, 16), ray: P('M4 16L19 1') + O(4, 16) + O(10, 10), info: P('M3 14L12 5') + O(3, 14) + O(12, 5) + P('M12 12h6v5h-6z'),
    xline: P('M1 19L19 1') + O(7, 13) + O(13, 7), hline: P('M1 10h18') + O(10, 10), hray: P('M6 10h13') + O(6, 10), vline: P('M10 1v18') + O(10, 10), crossl: P('M10 1v18M1 10h18') + O(10, 10),
    channel: P('M2 12L12 2M8 18L18 8') + O(2, 12) + O(12, 2) + O(13, 13, 1.4),
    fib: P('M2 3h16M2 7h16M2 11h16M2 15h16M2 18h16'), fibext: P('M7 4h11M7 8h11M7 12h11') + P('M2 17l4-9 3 5') + O(2, 17, 1.4) + O(9, 13, 1.4),
    pitchfork: P('M2 11L18 4M2 11h16M2 11l16 7M17 3v15') + O(2, 11), fibtime: P('M3 2v16M5 2v16M7 2v16M10 2v16M15 2v16'),
    brush: P('M3 16c2-.5 3-3 4-5 1-2 3-1.5 3 .5s-1 3 1 3 3-6 6-11'), rect: '<rect x="3" y="5" width="14" height="10" fill="none" stroke="currentColor" stroke-width="1.35"/>' + O(3, 5, 1.5) + O(17, 15, 1.5),
    ellipse: '<ellipse cx="10" cy="10" rx="7.5" ry="5.5" fill="none" stroke="currentColor" stroke-width="1.35"/>', path: P('M2 15l5-7 4 4 7-9') + O(2, 15, 1.4) + O(7, 8, 1.4) + O(11, 12, 1.4) + O(18, 3, 1.4), tri: P('M3 16L10 3l7 13z'),
    text: P('M4 4h12M10 4v13M7.5 17h5'), label: P('M2 6.5h11l4.5 3.5-4.5 3.5H2z'), arrowup: P('M10 17V4M5 9l5-5 5 5'), arrowdn: P('M10 3v13M5 11l5 5 5-5'),
    xabcd: P('M2 15L6 4l4 8 4-9 4 12') + P('M2 15l8-3M6 4l8-1'), abcd: P('M2 15l5-11 5 8 6-9'), hs: P('M1 15l3-6 3 4 3-9 3 9 3-4 3 6') + '<path d="M4 13h12" stroke="currentColor" stroke-dasharray="2 2" stroke-width="1"/>',
    ew: P('M1 16l4-6 3 3 4-9 3 4 4-6'), ewabc: P('M2 4l6 11 4-5 6 8'),
    long: '<rect x="3" y="3" width="14" height="7" fill="none" stroke="#089981" stroke-width="1.3"/><rect x="3" y="10" width="14" height="6" fill="none" stroke="#f23645" stroke-width="1.3"/>',
    short: '<rect x="3" y="4" width="14" height="6" fill="none" stroke="#f23645" stroke-width="1.3"/><rect x="3" y="10" width="14" height="7" fill="none" stroke="#089981" stroke-width="1.3"/>',
    daterange: P('M3 4v12M17 4v12M3 10h14M14 7.5l3 2.5-3 2.5'), pricerange: P('M4 3h12M4 17h12M10 3v14M7.5 14l2.5 3 2.5-3'),
    barpat: P('M4 5v10M3 7h2M3 12h2M9 3v9M8 5h2M8 10h2') + P('M14 8v9M13 10h2M13 15h2') + P('M11 18h7', ) , flipv: P('M3 10h14M10 2v5M8 5l2 2 2-2M10 18v-5M8 15l2-2 2 2'), fliph: P('M10 3v14M2 10h5M5 8l2 2-2 2M18 10h-5M15 8l-2 2 2 2'),
    measure: P('M2 14L14 2l4 4L6 18z') + P('M6 10l2 2M9 7l2 2M12 4l2 2'), zoom: '<circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.35"/>' + P('M12.5 12.5L18 18M6 8.5h5M8.5 6v5'),
    magnet: P('M5 3v7a5 5 0 0010 0V3h-3v7a2 2 0 01-4 0V3zM5 6h3M12 6h3'), keep: P('M13 3l4 4-9 9H4v-4zM11 5l4 4') + P('M3 18h7'), lock: '<rect x="4.5" y="9" width="11" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.35"/>' + P('M7 9V6.5a3 3 0 016 0V9'),
    unlock: '<rect x="4.5" y="9" width="11" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.35"/>' + P('M7 9V6.5a3 3 0 016-.5'),
    eye: P('M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z') + '<circle cx="10" cy="10" r="2.2" fill="currentColor"/>', eyeoff: P('M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5zM3 17L17 3'),
    trash: P('M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11')
  };
  // ---------------------------------------------------------------- verktøy: navn, antall punkter (k), hurtigtast
  // k: 0 = peker, 1 = ett klikk, 2 = dra eller to klikk, 3+ = ett klikk per punkt, 'free' = pensel, 'multi' = sti (dobbeltklikk avslutter)
  const TD = {
    cross: ['Krysshår', 0], arrowc: ['Pil', 0],
    trend: ['Trendlinje', 2, 'KeyT'], arrow: ['Pil', 2], ray: ['Stråle', 2], info: ['Infolinje', 2], xline: ['Forlenget linje', 2], hline: ['Horisontal linje', 1, 'KeyH'], hray: ['Horisontal stråle', 1, 'KeyJ'],
    vline: ['Vertikal linje', 1, 'KeyV'], crossl: ['Krysslinje', 1, 'KeyC'], channel: ['Parallell kanal', 3],
    fib: ['Fib-retracement', 2, 'KeyF'], fibext: ['Trendbasert Fib-forlengelse', 3], pitchfork: ['Pitchfork', 3], fibtime: ['Fib-tidssoner', 2],
    brush: ['Pensel', 'free'], rect: ['Rektangel', 2, 'ShiftKeyR'], ellipse: ['Ellipse', 2], path: ['Sti', 'multi'], tri: ['Trekant', 3],
    text: ['Tekst', 1], label: ['Prisetikett', 1], arrowup: ['Pil opp', 1], arrowdn: ['Pil ned', 1],
    xabcd: ['XABCD-mønster', 5], abcd: ['ABCD-mønster', 4], hs: ['Hode og skuldre', 7], ew: ['Elliott-impuls (12345)', 6], ewabc: ['Elliott-korreksjon (ABC)', 4],
    long: ['Long-posisjon', 1], short: ['Short-posisjon', 1], daterange: ['Datoområde', 2], pricerange: ['Prisområde', 2], measure: ['Dato- og prisområde', 2], barpat: ['Barmønster', 2], zoom: ['Zoom inn', 2]
  };
  const GROUPS = [['cur', 'Krysshår', ['cross', 'arrowc']], null, ['lines', 'Trendlinjeverktøy', ['trend', 'arrow', 'ray', 'info', 'xline', 'hline', 'hray', 'vline', 'crossl', 'channel']],
    ['fibs', 'Fibonacci og pitchfork', ['fib', 'fibext', 'pitchfork', 'fibtime']], ['shapes', 'Former og pensel', ['brush', 'rect', 'ellipse', 'path', 'tri']], ['text', 'Tekst og merknader', ['text', 'label', 'arrowup', 'arrowdn']],
    ['pat', 'Mønstre', ['xabcd', 'abcd', 'hs', 'ew', 'ewabc']], ['pred', 'Prognose og måling', ['long', 'short', 'barpat', 'daterange', 'pricerange', 'measure']], null, ['ruler', 'Linjal', ['measure']], ['zm', 'Zoom inn', ['zoom']]];
  const LAB = { xabcd: ['X', 'A', 'B', 'C', 'D'], abcd: ['A', 'B', 'C', 'D'], hs: ['', 'Venstre skulder', '', 'Hode', '', 'Høyre skulder', ''], ew: ['(0)', '(1)', '(2)', '(3)', '(4)', '(5)'], ewabc: ['(0)', '(A)', '(B)', '(C)'] };
  const keyHint = c => c ? (c.startsWith('Shift') ? ALT + '⇧' + c.slice(8) : ALT + c.slice(3)) : '';
  let store = {}; try { store = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { store = {}; }
  // eldre format (a/b) → punkter
  for (const k in store) (store[k] || []).forEach(d => { if (!d.pts) { d.pts = [d.a, d.b].filter(Boolean); delete d.a; delete d.b; } });
  let ui = { g: {}, mag: 1, keep: false }; try { ui = Object.assign(ui, JSON.parse(localStorage.getItem(LSU) || '{}')); } catch (e) { /* standard */ }
  const persist = () => { try { localStorage.setItem(LS, JSON.stringify(store)); } catch (e) { /* ingen lagring */ } };
  const saveUi = () => { try { localStorage.setItem(LSU, JSON.stringify(ui)); } catch (e) { /* ignorer */ } };
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const nf = (v, d = 2) => Number(v).toLocaleString('nb-NO', { maximumFractionDigits: d });
  const defCol = t => t === 'fib' || t === 'fibext' || t === 'fibtime' ? css('--fg') : t === 'hline' || t === 'hray' || t === 'vline' || t === 'crossl' || t === 'label' ? css('--orange') : t === 'rect' || t === 'ellipse' || t === 'tri' ? '#9c27b0' : t === 'arrowup' ? css('--up') : t === 'arrowdn' ? css('--down') : t === 'text' ? css('--fg') : '#2962ff';

  function create(o) {
    const { ch, series, host } = o, S = { tool: 'cross', sel: null, pend: null, drag: null, down: false, tb: null, sig: '', hide: false, lock: false, cmd: false, undo: [] };
    const list = () => store[o.key()] || (store[o.key()] = []);
    const changed = () => { persist(); if (o.onChange) o.onChange(); };
    const snap0 = () => S.undo.push(JSON.stringify(list())) > 50 && S.undo.shift();
    const layer = document.createElement('div'); layer.className = 'dlayer'; host.append(layer);
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'dsvg'); layer.append(svg);
    const ov = document.createElementNS(NS, 'svg'); ov.setAttribute('class', 'dsvg dov'); host.append(ov); // magnet-prikken
    const sbar = document.createElement('div'); sbar.className = 'dsel'; sbar.hidden = true; host.append(sbar);
    const mk = (tag, at, parent = svg) => { const e = document.createElementNS(NS, tag); for (const k in at) if (at[k] != null) e.setAttribute(k, at[k]); parent.append(e); return e; };
    // ------------------------------------------------ koordinater (tid ↔ x, pris ↔ y)
    const B = () => o.bars() || [], step = () => o.step() || 864e5;
    function idxOfT(t) { const b = B(), n = b.length; if (!n) return null; if (t >= b[n - 1].t) return n - 1 + (t - b[n - 1].t) / step(); if (t <= b[0].t) return (t - b[0].t) / step();
      let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m].t <= t) lo = m; else hi = m; } return lo + (t - b[lo].t) / (b[hi].t - b[lo].t); }
    function xOfI(i) { const ts = ch.timeScale(), f = Math.floor(i), x0 = ts.logicalToCoordinate(f); if (x0 == null || i === f) return x0; const x1 = ts.logicalToCoordinate(f + 1); return x1 == null ? x0 : x0 + (x1 - x0) * (i - f); }
    const xOfT = t => { const i = idxOfT(t); return i == null ? null : xOfI(i); };
    function tOfIdx(i) { const b = B(), n = b.length; if (i >= 0 && i <= n - 1) return b[i].t; return i > n - 1 ? b[n - 1].t + (i - n + 1) * step() : b[0].t + i * step(); }
    const yOfP = p => series.priceToCoordinate(p), pOfY = y => series.coordinateToPrice(y);
    const W = () => ch.timeScale().width(), H = () => Math.max(0, host.clientHeight - (ch.timeScale().height ? ch.timeScale().height() : 28));
    const magMode = () => S.cmd ? 2 : ui.mag; // 0 av, 1 svak, 2 sterk (Cmd/Ctrl = sterk)
    // punkt fra skjermkoordinat: tiden festes til nærmeste lys; magneten fester prisen til åpning/høy/lav/lukk (svak: innen 26 px, sterk: alltid)
    function ptAt(x, y, mode) { const l = ch.timeScale().coordinateToLogical(x); if (l == null || !B().length) return null; const i = Math.round(l), t = tOfIdx(i); let p = pOfY(y); if (p == null) return null;
      const b = B()[i]; let snapped = false; if (mode && b) { let best = null, bd = mode === 2 ? Infinity : 26; for (const v of [b.o, b.h, b.l, b.c]) { const yy = yOfP(v); if (yy != null && Math.abs(yy - y) < bd) { bd = Math.abs(yy - y); best = v; } } if (best != null) { p = best; snapped = true; } }
      return { t, p, i, snapped }; }
    const xy = pt => ({ x: xOfT(pt.t), y: yOfP(pt.p) });
    const fmtT = t => { const st = step(); return new Date(t).toLocaleString('nb-NO', st >= 864e5 ? { day: 'numeric', month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
    const fmtP = p => { try { return series.priceFormatter().format(p); } catch (e) { return String(Math.round(p)); } };
    const pc = (a, b) => `${b >= a ? '+' : '−'}${nf(Math.abs(b / a - 1) * 100)} %`;
    const nBars = (a, b) => Math.round(Math.abs((idxOfT(b.t) || 0) - (idxOfT(a.t) || 0)));
    // ------------------------------------------------ tegning
    function render() {
      const w = W(), h = H(); for (const s of [svg, ov]) { s.setAttribute('width', w); s.setAttribute('height', h); } svg.replaceChildren(); if (!B().length) { sbar.hidden = true; return; }
      const items = S.hide ? [] : list().filter(d => !d.hid); if (S.pend) items.push(S.pend);
      for (const d of items) { try { draw1(d, w, h); } catch (e) { /* hopper over en ødelagt tegning */ } }
      selBar();
    }
    function draw1(d, w, h) {
      const g = mk('g', { class: 'dshape' + (d === S.pend ? ' pend' : '') + (S.sel === d.id ? ' sel' : '') }); g.dataset.id = d.id || '';
      const col = d.col || defCol(d.type), lw = d.w || (['hline', 'vline', 'hray', 'crossl'].includes(d.type) ? 1.5 : 2), P2 = d.pts.map(xy);
      const line = (a, b, at = {}) => mk('line', Object.assign({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: col, 'stroke-width': lw }, at), g);
      const poly = (pts, at = {}) => mk('path', Object.assign({ d: pts.map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join('') + (at.z ? 'Z' : ''), fill: 'none', stroke: col, 'stroke-width': lw }, at), g);
      const txt = (x, y, s, at = {}) => { const t = mk('text', Object.assign({ x, y, fill: col, class: 'dlab' }, at), g); t.textContent = s; return t; };
      const box = (x, y, s, fill, anchor = 'middle') => { const bw = s.length * 6.3 + 12, x0 = anchor === 'middle' ? x - bw / 2 : anchor === 'end' ? x - bw : x; mk('rect', { x: x0, y, width: bw, height: 19, rx: 3, fill }, g); txt(x0 + bw / 2, y + 13.5, s, { 'text-anchor': 'middle', fill: '#fff', class: 'dlab nos' }); };
      const extend = (A, Bp, both) => { const dx = Bp.x - A.x; if (Math.abs(dx) < 0.5) return [A, Bp]; const s = (Bp.y - A.y) / dx, R = dx > 0 ? w : 0, L = dx > 0 ? 0 : w; return [both ? { x: L, y: A.y + s * (L - A.x) } : A, { x: R, y: A.y + s * (R - A.x) }]; };
      const hitP = (path, wd = 12) => { if (d === S.pend) return; const p = mk('path', { d: path, stroke: 'transparent', 'stroke-width': wd, fill: 'none', class: 'dhit' }, g); p.addEventListener('pointerdown', e => startDrag(e, d, 'all')); };
      const hitL = pts => hitP(pts.map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(''));
      const hitR = (x, y, rw, rh) => hitP(`M${x} ${y}H${x + rw}V${y + rh}H${x}Z`);
      const t = d.type, A = P2[0], Bp = P2[1] || P2[0], C = P2[2];
      if (A.x == null) return;
      // én-punkts verktøy
      if (t === 'hline' || t === 'hray' || t === 'crossl' || t === 'vline') { const y = A.y;
        if (t !== 'vline' && y != null) { line({ x: t === 'hray' ? A.x : 0, y }, { x: w, y }); box(w - 2, y - 9.5, fmtP(d.pts[0].p), col, 'end'); hitP(`M${t === 'hray' ? A.x : 0} ${y}L${w} ${y}`); }
        if (t === 'vline' || t === 'crossl') { line({ x: A.x, y: 0 }, { x: A.x, y: h }); box(A.x, h - 21, fmtT(d.pts[0].t), col); hitP(`M${A.x} 0L${A.x} ${h}`); }
        handles(g, d, [t === 'hline' ? { x: Math.min(w - 40, Math.max(20, A.x)), y } : { x: A.x, y: y == null ? h / 2 : y }]); return; }
      if (A.y == null) return;
      if (t === 'text') { const s = d.text || 'Tekst', tt = txt(A.x, A.y, s, { 'font-size': 13, 'font-weight': 600, class: 'dlab dtext' }); const bb = { w: s.length * 7.4 + 4 }; hitR(A.x - 2, A.y - 14, bb.w, 18); void tt; handles(g, d, [A]); return; }
      if (t === 'label') { const s = fmtP(d.pts[0].p), bw = s.length * 6.4 + 16; mk('path', { d: `M${A.x} ${A.y}l8 -9.5h${bw}v19h-${bw}z`, fill: col }, g); txt(A.x + 8 + bw / 2, A.y + 4, s, { 'text-anchor': 'middle', fill: '#fff', class: 'dlab nos' }); hitR(A.x, A.y - 10, bw + 8, 20); handles(g, d, [A]); return; }
      if (t === 'arrowup' || t === 'arrowdn') { const s = t === 'arrowup' ? 1 : -1; mk('path', { d: `M${A.x} ${A.y}l-8 ${10 * s}h5v${10 * s}h6v${-10 * s}h5z`, fill: col }, g); txt(A.x, A.y + s * 34, fmtP(d.pts[0].p), { 'text-anchor': 'middle' }); hitR(A.x - 10, s > 0 ? A.y : A.y - 22, 20, 22); handles(g, d, [A]); return; }
      if (t === 'long' || t === 'short') { posit(g, d, P2, col, w); return; }
      if (t === 'barpat' && d.src) { barpat(g, d, A, w); return; }
      if (Bp.x == null || Bp.y == null) return;
      // to punkter og mer
      if (t === 'trend' || t === 'arrow' || t === 'info') { line(A, Bp); hitL([A, Bp]);
        if (t === 'arrow') { const an = Math.atan2(Bp.y - A.y, Bp.x - A.x), L = 11; mk('path', { d: `M${Bp.x} ${Bp.y}L${Bp.x - L * Math.cos(an - 0.45)} ${Bp.y - L * Math.sin(an - 0.45)}L${Bp.x - L * Math.cos(an + 0.45)} ${Bp.y - L * Math.sin(an + 0.45)}Z`, fill: col }, g); }
        if (t === 'info') { const a = d.pts[0], b = d.pts[1], dd = Math.abs(b.t - a.t) / 864e5; box(Bp.x + 6, Bp.y + 6, `${pc(a.p, b.p)} · ${nBars(a, b)} lys${dd >= 1 ? ' · ' + nf(Math.round(dd), 0) + ' d' : ''}`, col, 'start'); } }
      if (t === 'ray' || t === 'xline') { const [E1, E2] = extend(A, Bp, t === 'xline'); line(E1, E2); hitL([E1, E2]); }
      if (t === 'channel') { line(A, Bp); hitL([A, Bp]);
        if (C && C.y != null) { const ia = idxOfT(d.pts[0].t), ib = idxOfT(d.pts[1].t), ic = idxOfT(d.pts[2].t), base = ib === ia ? d.pts[0].p : d.pts[0].p + (d.pts[1].p - d.pts[0].p) * (ic - ia) / (ib - ia), off = d.pts[2].p - base;
          const A2 = xy({ t: d.pts[0].t, p: d.pts[0].p + off }), B2 = xy({ t: d.pts[1].t, p: d.pts[1].p + off }), Am = xy({ t: d.pts[0].t, p: d.pts[0].p + off / 2 }), Bm = xy({ t: d.pts[1].t, p: d.pts[1].p + off / 2 });
          if (A2.y != null && B2.y != null) { mk('path', { d: `M${A.x} ${A.y}L${Bp.x} ${Bp.y}L${B2.x} ${B2.y}L${A2.x} ${A2.y}Z`, fill: col, 'fill-opacity': 0.08, stroke: 'none' }, g); line(A2, B2); hitL([A2, B2]); if (Am.y != null) line(Am, Bm, { 'stroke-width': 1, 'stroke-dasharray': '4 4', opacity: 0.7 }); } } }
      if (t === 'fib' || t === 'fibext') { const a = d.pts[0].p, b = d.pts[1].p, base = t === 'fibext' ? (d.pts[2] ? d.pts[2].p : null) : null; if (t === 'fibext' && base == null) { line(A, Bp, { 'stroke-dasharray': '4 3' }); }
        else { const L = t === 'fib' ? FIB.map(([f, c]) => ({ f, c, p: b + (a - b) * f })) : FIBX.map(([f, c]) => ({ f, c, p: base + (b - a) * f })), x1 = t === 'fib' ? Math.min(A.x, Bp.x) : C.x;
          const lv = L.map(l => Object.assign(l, { y: yOfP(l.p) })).filter(l => l.y != null);
          for (let i = 0; i + 1 < lv.length; i++) mk('rect', { x: x1, y: Math.min(lv[i].y, lv[i + 1].y), width: Math.max(0, w - x1), height: Math.abs(lv[i + 1].y - lv[i].y), fill: lv[i + 1].c, opacity: 0.06 }, g);
          for (const l of lv) { mk('line', { x1, x2: w, y1: l.y, y2: l.y, stroke: l.c, 'stroke-width': l.f === 0.618 || l.f === 0.5 ? 1.5 : 1 }, g); txt(x1 + 4, l.y - 3, `${nf(l.f, 3)} (${fmtP(l.p)})`, { fill: l.c }); hitP(`M${x1} ${l.y}L${w} ${l.y}`, 8); }
          poly(t === 'fib' ? [A, Bp] : [A, Bp, C], { stroke: css('--axis'), 'stroke-width': 1, 'stroke-dasharray': '3 3' }); hitL(t === 'fib' ? [A, Bp] : [A, Bp, C]); } }
      if (t === 'fibtime') { const ia = idxOfT(d.pts[0].t), u = idxOfT(d.pts[1].t) - ia; if (Math.abs(u) >= 0.5) for (const f of FT) { const x = xOfI(ia + u * f); if (x == null || x < 0 || x > w) continue; mk('line', { x1: x, x2: x, y1: 0, y2: h, stroke: col, 'stroke-width': 1, opacity: f < 2 ? 0.9 : 0.6 }, g); txt(x + 3, 12, String(f)); hitP(`M${x} 0L${x} ${h}`, 8); } line(A, Bp, { 'stroke-dasharray': '3 3', 'stroke-width': 1 }); }
      if (t === 'pitchfork') { if (!C || C.y == null) { line(A, Bp); } else { const M = { x: (Bp.x + C.x) / 2, y: (Bp.y + C.y) / 2 }, [, E] = extend(A, M, false), dx = E.x - A.x, dy = E.y - A.y;
          line(A, E); line(Bp, C, { 'stroke-width': 1 }); for (const Q of [Bp, C]) line(Q, { x: Q.x + dx, y: Q.y + dy }); mk('path', { d: `M${Bp.x} ${Bp.y}L${Bp.x + dx} ${Bp.y + dy}L${C.x + dx} ${C.y + dy}L${C.x} ${C.y}Z`, fill: col, 'fill-opacity': 0.06, stroke: 'none' }, g); hitL([A, E]); hitL([Bp, C]); } }
      if (t === 'barpat') { const x1 = Math.min(A.x, Bp.x), rw = Math.abs(Bp.x - A.x); mk('rect', { x: x1, y: 0, width: rw, height: h, fill: '#2962ff', 'fill-opacity': 0.1, stroke: '#2962ff', 'stroke-opacity': 0.5 }, g); box(x1 + rw / 2, 8, `${nBars(d.pts[0], d.pts[1]) + 1} lys`, '#2962ff'); return; }
      if (t === 'rect' || t === 'ellipse' || t === 'measure' || t === 'daterange' || t === 'pricerange' || t === 'zoom') { const x1 = Math.min(A.x, Bp.x), y1 = Math.min(A.y, Bp.y), rw = Math.abs(Bp.x - A.x), rh = Math.abs(Bp.y - A.y), a = d.pts[0], b = d.pts[1], upv = b.p >= a.p;
        if (t === 'zoom') { mk('rect', { x: x1, y: 0, width: rw, height: h, fill: css('--blue'), 'fill-opacity': 0.14, stroke: css('--blue'), 'stroke-opacity': 0.5 }, g); return; }
        if (t === 'rect') { mk('rect', { x: x1, y: y1, width: rw, height: rh, fill: col, 'fill-opacity': 0.12, stroke: col, 'stroke-width': lw }, g); hitR(x1, y1, rw, rh); }
        if (t === 'ellipse') { mk('ellipse', { cx: x1 + rw / 2, cy: y1 + rh / 2, rx: rw / 2, ry: rh / 2, fill: col, 'fill-opacity': 0.1, stroke: col, 'stroke-width': lw }, g); hitR(x1, y1, rw, rh); }
        if (t === 'measure' || t === 'daterange' || t === 'pricerange') { const c2 = t === 'measure' ? (upv ? css('--up') : css('--down')) : '#2962ff', cx = x1 + rw / 2, cy = y1 + rh / 2;
          mk('rect', { x: x1, y: y1, width: rw, height: rh, fill: c2, 'fill-opacity': 0.16, stroke: c2, 'stroke-width': 1 }, g);
          if (t !== 'pricerange') line({ x: A.x, y: cy }, { x: Bp.x, y: cy }, { stroke: c2, 'stroke-width': 1.3 }); if (t !== 'daterange') line({ x: cx, y: A.y }, { x: cx, y: Bp.y }, { stroke: c2, 'stroke-width': 1.3 });
          const n = nBars(a, b), dd = Math.abs(b.t - a.t) / 864e5, ds = `${n} lys${dd >= 1 ? ', ' + nf(Math.round(dd), 0) + ' d' : ', ' + nf(dd * 24, 1) + ' t'}`, ps = `${b.p >= a.p ? '+' : '−'}${fmtP(Math.abs(b.p - a.p))} (${pc(a.p, b.p)})`;
          box(cx, upv ? y1 - 25 : y1 + rh + 6, t === 'daterange' ? ds : t === 'pricerange' ? ps : `${ps} · ${ds}`, c2); hitR(x1, y1, rw, rh); } }
      if (t === 'brush' || t === 'path' || t === 'tri') { const pts = P2.filter(p => p.x != null && p.y != null); if (pts.length < 2) return; poly(pts, t === 'tri' && pts.length === 3 ? { z: 1, fill: col, 'fill-opacity': 0.1 } : {}); hitL(pts); }
      if (LAB[t]) { const pts = P2.filter(p => p.x != null && p.y != null), lb = LAB[t];
        if (t === 'xabcd' && pts.length >= 3) { mk('path', { d: `M${pts[0].x} ${pts[0].y}L${pts[1].x} ${pts[1].y}L${pts[2].x} ${pts[2].y}Z`, fill: col, 'fill-opacity': 0.1, stroke: 'none' }, g); if (pts.length === 5) mk('path', { d: `M${pts[2].x} ${pts[2].y}L${pts[3].x} ${pts[3].y}L${pts[4].x} ${pts[4].y}Z`, fill: col, 'fill-opacity': 0.1, stroke: 'none' }, g); }
        if (t === 'hs' && pts.length >= 5) { const [E1, E2] = extend(pts[2], pts[4], true); line(E1, E2, { 'stroke-width': 1, 'stroke-dasharray': '5 4' }); }
        poly(pts); hitL(pts);
        pts.forEach((p, i) => { if (!lb[i]) return; const prev = pts[i - 1] || pts[i + 1], top = prev ? p.y <= prev.y : true; box(p.x, top ? p.y - 24 : p.y + 5, lb[i], col); });
        if ((t === 'abcd' || t === 'xabcd') && d.pts.length >= 3) { const q = d.pts, r = (i, j, k) => Math.abs((q[k].p - q[j].p) / (q[j].p - q[i].p)); for (let i = 0; i + 2 < q.length && i + 2 < pts.length; i++) { const m = { x: (pts[i].x + pts[i + 2].x) / 2, y: (pts[i].y + pts[i + 2].y) / 2 }; line(pts[i], pts[i + 2], { 'stroke-width': 1, 'stroke-dasharray': '3 3', opacity: 0.6 }); txt(m.x, m.y - 3, nf(r(i, i + 1, i + 2), 3), { 'text-anchor': 'middle' }); } } }
      if (d !== S.pend) handles(g, d, P2);
    }
    // barmønster: en kopi av lysene i et utvalg, festet i pts[0] (første lys sin åpning). Prisene lagres relativt (×), så kopien kan flyttes
    // til et annet prisnivå. «Opp ned» speiler i prosent (+100 % blir −50 %), «speilvendt» snur tidsrekkefølgen. Lys eller linje (lukk).
    function barSeq(d) { let a = d.src.map(r => r.slice()); if (d.mir) a = a.reverse().map(([o, h2, l, c]) => [c, h2, l, o]); if (d.flip) a = a.map(([o, h2, l, c]) => [1 / o, 1 / l, 1 / h2, 1 / c]); const k = 1 / a[0][0]; return a.map(r => r.map(v => v * k)); }
    function barpat(g, d, A, w) {
      const seq = barSeq(d), p0 = d.pts[0].p, t0 = d.pts[0].t, st = d.st || step(), pc2 = d.col || '#2962ff', X = i => xOfT(t0 + i * st), bw = Math.max(1, Math.abs((X(1) || 0) - (X(0) || 0)) * 0.7);
      let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity; const cl = [];
      seq.forEach(([o, h2, l, c], i) => { const x = X(i), yo = yOfP(o * p0), yh = yOfP(h2 * p0), yl = yOfP(l * p0), yc = yOfP(c * p0); if ([x, yo, yh, yl, yc].some(v => v == null)) return;
        x1 = Math.min(x1, x - bw / 2); x2 = Math.max(x2, x + bw / 2); y1 = Math.min(y1, yh); y2 = Math.max(y2, yl); cl.push({ x, y: yc });
        if (d.mode === 'line') return; mk('line', { x1: x, x2: x, y1: yh, y2: yl, stroke: pc2, 'stroke-width': 1 }, g); // opp = hult lys, ned = fylt (én farge, så kopien skiller seg fra de ekte lysene)
        mk('rect', { x: x - bw / 2, y: Math.min(yo, yc), width: bw, height: Math.max(1, Math.abs(yc - yo)), fill: c >= o ? css('--bg') || '#131722' : pc2, stroke: pc2, 'stroke-width': 1 }, g); });
      if (!cl.length) return;
      if (d.mode === 'line') mk('path', { d: cl.map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(''), fill: 'none', stroke: pc2, 'stroke-width': d.w || 2 }, g);
      mk('rect', { x: x1 - 3, y: y1 - 3, width: x2 - x1 + 6, height: y2 - y1 + 6, fill: 'none', stroke: css('--axis'), 'stroke-dasharray': '3 3', 'stroke-width': 1, opacity: S.sel === d.id ? 0.9 : 0.35 }, g);
      const tag = [`${d.src.length} lys`, d.from ? 'fra ' + fmtT(d.from) : '', d.flip ? 'opp ned' : '', d.mir ? 'speilvendt' : ''].filter(Boolean).join(' · ');
      const tt = mk('text', { x: x1, y: y1 - 8, fill: css('--muted') || '#888', class: 'dlab' }, g); tt.textContent = tag;
      if (d !== S.pend) { const hp = mk('path', { d: `M${x1} ${y1}H${x2}V${y2}H${x1}Z`, fill: 'transparent', class: 'dhit' }, g); hp.addEventListener('pointerdown', ev => startDrag(ev, d, 'all')); handles(g, d, [A]); }
    }
    // long/short: pts = [inngang, mål (tid = høyre kant), stopp]
    function posit(g, d, P2, col, w) {
      const [E, T, Sl] = P2, e = d.pts[0].p, tp = d.pts[1].p, sl = d.pts[2].p, x2 = T.x; if ([E.y, T.y, Sl.y, x2].some(v => v == null)) return; const x1 = E.x, rw = Math.max(4, x2 - x1);
      const zone = (ya, yb, c) => mk('rect', { x: x1, y: Math.min(ya, yb), width: rw, height: Math.abs(yb - ya), fill: c, 'fill-opacity': 0.18, stroke: 'none' }, g);
      const up = css('--up'), dn = css('--down'); zone(E.y, T.y, up); zone(E.y, Sl.y, dn); mk('line', { x1, x2: x1 + rw, y1: E.y, y2: E.y, stroke: css('--axis'), 'stroke-width': 1.2 }, g);
      const rr = Math.abs(tp - e) / Math.max(1e-9, Math.abs(e - sl)), last = B()[B().length - 1].c, isL = d.type === 'long', pnl = isL ? last / e - 1 : e / last - 1;
      const lab = (y, s, c) => { const bw = s.length * 6.3 + 12; mk('rect', { x: x1 + rw / 2 - bw / 2, y: y - 9.5, width: bw, height: 19, rx: 3, fill: c }, g); const t2 = mk('text', { x: x1 + rw / 2, y: y + 4, 'text-anchor': 'middle', fill: '#fff', class: 'dlab nos' }, g); t2.textContent = s; };
      lab(T.y + (T.y < E.y ? -12 : 12), `Mål ${fmtP(tp)} (${pc(e, tp)})`, up); lab(Sl.y + (Sl.y > E.y ? 12 : -12), `Stopp ${fmtP(sl)} (${pc(e, sl)})`, dn);
      lab(E.y, `${isL ? 'Long' : 'Short'} · R:R ${nf(rr, 2)} · nå ${pnl >= 0 ? '+' : '−'}${nf(Math.abs(pnl) * 100)} %`, pnl >= 0 ? up : dn);
      const hp = (x, y, rh2) => { if (d === S.pend) return; const p = mk('path', { d: `M${x} ${y}H${x + rw}V${y + rh2}H${x}Z`, fill: 'transparent', class: 'dhit' }, g); p.addEventListener('pointerdown', ev => startDrag(ev, d, 'all')); };
      hp(x1, Math.min(E.y, T.y), Math.abs(T.y - E.y)); hp(x1, Math.min(E.y, Sl.y), Math.abs(Sl.y - E.y));
      if (S.sel === d.id) { const hs = [[x1, E.y, 'p0'], [x1, T.y, 'ptp'], [x1, Sl.y, 'psl'], [x1 + rw, E.y, 'pr']]; for (const [x, y, part] of hs) { const c = mk('rect', { x: x - 4.5, y: y - 4.5, width: 9, height: 9, class: 'dhandle' }, g); c.addEventListener('pointerdown', ev => startDrag(ev, d, part)); } }
    }
    function handles(g, d, P2) { if (S.sel !== d.id || d === S.pend) return; P2.forEach((p, i) => { if (p.x == null || p.y == null) return; const c = mk('circle', { cx: p.x, cy: p.y, r: 5.5, class: 'dhandle' }, g); c.addEventListener('pointerdown', e => startDrag(e, d, i)); }); }
    // ------------------------------------------------ valgt tegning: farge, tykkelse, skjul, slett
    function selBar() {
      const d = S.sel && list().find(x => x.id === S.sel); if (!d || S.drag) { sbar.hidden = true; return; } sbar.hidden = false;
      const b = (h2, title, fn, on) => { const x = document.createElement('button'); x.type = 'button'; x.className = 'tb ic'; x.title = title; x.setAttribute('aria-label', title); if (on != null) x.setAttribute('aria-pressed', on ? 'true' : 'false'); x.innerHTML = h2; x.addEventListener('click', e => { e.stopPropagation(); fn(); }); return x; };
      const lab = document.createElement('span'); lab.className = 'muted small'; lab.textContent = TD[d.type] ? TD[d.type][0] : d.type;
      const cols = SW.map(c => { const x = b(`<i style="background:${c}"></i>`, 'Farge', () => { snap0(); d.col = c; changed(); render(); }, (d.col || defCol(d.type)) === c); x.classList.add('sw'); return x; });
      const ws = [1, 2, 3].map(v => b(`<svg viewBox="0 0 20 20" width="16" height="16"><path d="M3 10h14" stroke="currentColor" stroke-width="${v}"/></svg>`, `Tykkelse ${v}`, () => { snap0(); d.w = v; changed(); render(); }, (d.w || 2) === v));
      if (d.type === 'text') ws.push(b('<b style="font-size:12px">Aa</b>', 'Endre tekst', () => editText(d)));
      if (d.type === 'barpat') { const tg = (k, v) => () => { snap0(); d[k] = v; changed(); render(); };
        ws.push(Object.assign(document.createElement('span'), { className: 'tsep' }), b(`<svg viewBox="0 0 20 20" width="16" height="16">${ICON.flipv}</svg>`, 'Snu opp ned', tg('flip', !d.flip), !!d.flip), b(`<svg viewBox="0 0 20 20" width="16" height="16">${ICON.fliph}</svg>`, 'Speilvend (snu tidsrekkefølgen)', tg('mir', !d.mir), !!d.mir),
          b('<b style="font-size:11px">' + (d.mode === 'line' ? 'Linje' : 'Lys') + '</b>', d.mode === 'line' ? 'Vis som lys' : 'Vis som linje (lukkekurs)', tg('mode', d.mode === 'line' ? null : 'line'))); }
      sbar.replaceChildren(lab, ...cols, Object.assign(document.createElement('span'), { className: 'tsep' }), ...ws, Object.assign(document.createElement('span'), { className: 'tsep' }),
        b(`<svg viewBox="0 0 20 20" width="16" height="16">${ICON.eyeoff}</svg>`, 'Skjul tegningen', () => { d.hid = true; S.sel = null; changed(); render(); }),
        b(`<svg viewBox="0 0 20 20" width="16" height="16">${ICON.trash}</svg>`, 'Slett (Delete)', () => remove(d.id)));
    }
    // ------------------------------------------------ flytte og velge (pekeren)
    function startDrag(e, d, part) { if (S.tool !== 'cross' && S.tool !== 'arrowc') return; e.preventDefault(); e.stopPropagation(); S.sel = d.id; if (o.onChange) o.onChange(); if (S.lock || d.lock) { render(); return; }
      snap0(); const r = host.getBoundingClientRect(); S.drag = { d, part, x0: e.clientX - r.left, y0: e.clientY - r.top, pts: d.pts.map(p => ({ ...p })), P: d.pts.map(xy), moved: false }; tbar(); render();
      window.addEventListener('pointermove', onDrag); window.addEventListener('pointerup', endDrag, { once: true }); }
    function onDrag(e) { const D = S.drag; if (!D) return; S.cmd = e.metaKey || e.ctrlKey; const r = host.getBoundingClientRect(), dx = e.clientX - r.left - D.x0, dy = e.clientY - r.top - D.y0; if (Math.abs(dx) + Math.abs(dy) > 2) D.moved = true;
      const d = D.d, at = (P, mode) => ptAt(P.x + dx, (P.y == null ? H() / 2 : P.y) + dy, mode);
      if (D.part === 'all') { const q = D.P.map(P => at(P, 0)); if (q.every(Boolean)) d.pts = q.map((x, i) => ({ t: d.type === 'hline' ? D.pts[i].t : x.t, p: d.type === 'vline' ? D.pts[i].p : x.p })); }
      else if (typeof D.part === 'number') { const q = at(D.P[D.part], magMode()); if (q) d.pts[D.part] = d.type === 'hline' ? { t: D.pts[0].t, p: q.p } : d.type === 'vline' ? { t: q.t, p: D.pts[0].p } : { t: q.t, p: q.p }; snapDot(q); }
      else { const P0 = D.P[0]; if (D.part === 'p0') { const q = at(P0, magMode()); if (q) { const dp = q.p - D.pts[0].p; d.pts[0] = { t: q.t, p: q.p }; d.pts[1].p = D.pts[1].p + dp; d.pts[2].p = D.pts[2].p + dp; } }
        if (D.part === 'ptp' || D.part === 'psl') { const k = D.part === 'ptp' ? 1 : 2, p = pOfY(D.P[k].y + dy); if (p != null) d.pts[k].p = p; }
        if (D.part === 'pr') { const q = at(D.P[1], 0); if (q && q.t > d.pts[0].t) { d.pts[1].t = q.t; d.pts[2].t = q.t; } } }
      render(); }
    function endDrag() { window.removeEventListener('pointermove', onDrag); if (S.drag && S.drag.moved) changed(); else S.undo.pop(); S.drag = null; snapDot(null); render(); }
    // ------------------------------------------------ tegne nye (verktøy valgt)
    const local = e => { const r = host.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const kOf = t => TD[t] ? TD[t][1] : 2;
    function longShort(type, p) { const b = B(), n = b.length, j = Math.max(0, Math.min(n - 1, p.i)); let r = 0, c = 0; for (let i = Math.max(1, j - 13); i <= j; i++) { r += (b[i].h - b[i].l) / b[i].c; c++; } r = Math.max(0.002, r / Math.max(1, c));
      const s = type === 'long' ? 1 : -1, right = tOfIdx(p.i + 20); return [{ t: p.t, p: p.p }, { t: right, p: p.p * (1 + s * 3 * r) }, { t: right, p: p.p * (1 - s * 1.5 * r) }]; }
    layer.addEventListener('pointerdown', e => { if (S.tool === 'cross' || S.tool === 'arrowc') return; e.preventDefault(); S.cmd = e.metaKey || e.ctrlKey; const { x, y } = local(e), p = ptAt(x, y, magMode()); if (!p) return; const k = kOf(S.tool), pt = { t: p.t, p: p.p };
      if (S.tool === 'long' || S.tool === 'short') { finish({ type: S.tool, pts: longShort(S.tool, p) }); return; }
      if (k === 1) { if (S.tool === 'text') { editText({ type: 'text', pts: [pt] }, x, y); return; } finish({ type: S.tool, pts: [pt] }); return; }
      if (k === 'free') { S.pend = { type: S.tool, pts: [pt] }; S.down = true; S.lx = x; S.ly = y; try { layer.setPointerCapture(e.pointerId); } catch (x2) { /* ok */ } render(); return; }
      if (!S.pend) { S.pend = { type: S.tool, pts: [pt, { ...pt }] }; S.down = true; S.dx = x; S.dy = y; try { layer.setPointerCapture(e.pointerId); } catch (x2) { /* ok */ } render(); return; }
      const L = S.pend.pts; L[L.length - 1] = pt;
      if (k === 'multi') { if (e.detail >= 2 || (L.length > 2 && Math.hypot(x - S.lastX, y - S.lastY) < 5)) { L.pop(); if (L.length >= 2) finish(S.pend); else { S.pend = null; render(); } return; } L.push({ ...pt }); S.lastX = x; S.lastY = y; render(); return; }
      if (L.length >= k) finish(S.pend); else { L.push({ ...pt }); render(); } });
    layer.addEventListener('pointermove', e => { S.cmd = e.metaKey || e.ctrlKey; const { x, y } = local(e), p = ptAt(x, y, magMode()); snapDot(p && (S.tool !== 'cross' && S.tool !== 'arrowc') ? p : null); if (!S.pend || !p) return; const L = S.pend.pts;
      if (kOf(S.pend.type) === 'free') { if (S.down && Math.hypot(x - S.lx, y - S.ly) > 3) { L.push({ t: p.t, p: pOfY(y) }); S.lx = x; S.ly = y; render(); } return; }
      L[L.length - 1] = { t: p.t, p: p.p }; render(); });
    layer.addEventListener('pointerup', e => { if (!S.pend || !S.down) return; S.down = false; const { x, y } = local(e), k = kOf(S.pend.type);
      if (k === 'free') { if (S.pend.pts.length > 1) finish(S.pend); else { S.pend = null; render(); } return; }
      if (Math.hypot(x - S.dx, y - S.dy) > 8) { if (k === 2) finish(S.pend); else if (typeof k === 'number' && k > 2) { S.pend.pts.push({ ...S.pend.pts[S.pend.pts.length - 1] }); render(); } else if (k === 'multi') { S.pend.pts.push({ ...S.pend.pts[S.pend.pts.length - 1] }); S.lastX = x; S.lastY = y; } } else if (k === 'multi') { S.lastX = x; S.lastY = y; } });
    layer.addEventListener('dblclick', () => { if (S.pend && kOf(S.pend.type) === 'multi') { const L = S.pend.pts; while (L.length > 2 && JSON.stringify(L[L.length - 1]) === JSON.stringify(L[L.length - 2])) L.pop(); finish(S.pend); } });
    layer.addEventListener('pointerleave', () => snapDot(null));
    function finish(d) {
      if (d.type === 'zoom') { S.pend = null; const ia = idxOfT(d.pts[0].t), ib = idxOfT(d.pts[1].t); if (ia != null && ib != null && Math.abs(ib - ia) >= 2) { ch.timeScale().setVisibleLogicalRange({ from: Math.min(ia, ib), to: Math.max(ia, ib) }); try { ch.priceScale('right').applyOptions({ autoScale: true }); } catch (x) { /* ok */ } } setTool('cross'); render(); return; }
      if (d.type === 'barpat' && !d.src) { const b = B(), ia = Math.max(0, Math.round(Math.min(idxOfT(d.pts[0].t), idxOfT(d.pts[1].t)))), ib = Math.min(b.length - 1, Math.round(Math.max(idxOfT(d.pts[0].t), idxOfT(d.pts[1].t)))); S.pend = null;
        if (!(ib - ia >= 1)) { render(); return; } const sel = b.slice(ia, ib + 1), base = sel[0].o, r5 = v => Math.round(v / base * 1e6) / 1e6;
        d = { type: 'barpat', src: sel.map(x => [r5(x.o), r5(x.h), r5(x.l), r5(x.c)]), st: step(), from: sel[0].t, pts: [{ t: tOfIdx(ib + 1), p: sel[sel.length - 1].c }] }; }
      snap0(); const nd = { id: Math.random().toString(36).slice(2, 9), type: d.type, pts: d.pts.map(p => ({ t: p.t, p: p.p })) }; if (d.text) nd.text = d.text; if (d.src) Object.assign(nd, { src: d.src, st: d.st, from: d.from }); list().push(nd); S.pend = null; S.sel = nd.id; changed(); if (!ui.keep) setTool('cross'); render(); }
    // tekst: et lite felt der man klikket
    function editText(d, x, y) { const old = host.querySelector('.dinput'); if (old) old.remove(); const P0 = xy(d.pts[0]), inp = document.createElement('input'); inp.className = 'dinput'; inp.value = d.text || ''; inp.placeholder = 'Skriv tekst …';
      inp.style.left = (x != null ? x : P0.x) + 'px'; inp.style.top = ((y != null ? y : P0.y) - 22) + 'px'; host.append(inp); setTimeout(() => inp.focus(), 0); let done = false;
      const ok = save => { if (done) return; done = true; inp.remove(); const v = inp.value.trim(); if (!save || !v) return; if (d.id) { snap0(); d.text = v; changed(); render(); } else finish({ type: 'text', pts: d.pts, text: v }); };
      inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') ok(true); if (e.key === 'Escape') ok(false); }); inp.addEventListener('blur', () => ok(true)); }
    // ------------------------------------------------ Cmd/Ctrl: krysshåret låses til nærmeste veke (åpning/høy/lav/lukk), med en prikk der
    function snapDot(p) { ov.replaceChildren(); if (!p || !p.snapped) return; const P0 = xy(p); if (P0.x == null || P0.y == null) return; const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', P0.x); c.setAttribute('cy', P0.y); c.setAttribute('r', 4); c.setAttribute('class', 'dsnap'); ov.append(c);
      if (o.toTime) try { ch.setCrosshairPosition(p.p, o.toTime(p.t), series); } catch (x) { /* utenfor data */ } }
    host.addEventListener('mousemove', e => { S.cmd = e.metaKey || e.ctrlKey; if (S.drag || (S.tool !== 'cross' && S.tool !== 'arrowc')) return; if (!S.cmd) { if (ov.firstChild) snapDot(null); return; } const { x, y } = local(e); if (x > W()) return; snapDot(ptAt(x, y, 2)); });
    host.addEventListener('pointerdown', e => { if ((S.tool === 'cross' || S.tool === 'arrowc') && !e.target.closest('.dshape, .dsel') && S.sel) { S.sel = null; if (o.onChange) o.onChange(); tbar(); render(); } }, true);
    // ------------------------------------------------ tastatur
    const visible = () => host.isConnected && host.offsetParent != null;
    const onKey = e => { if (e.key === 'Meta' || e.key === 'Control') { S.cmd = e.type === 'keydown'; if (!S.cmd) snapDot(null); } if (e.type !== 'keydown' || !visible()) return; const tg = e.target; if (tg && /INPUT|TEXTAREA|SELECT/.test(tg.tagName)) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel) { e.preventDefault(); remove(S.sel); return; }
      if (e.key === 'Escape') { if (S.pend && kOf(S.pend.type) === 'multi' && S.pend.pts.length > 2) { S.pend.pts.pop(); finish(S.pend); return; } S.pend = null; S.sel = null; setTool('cross'); render(); return; }
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ' && !e.shiftKey) { const u = S.undo.pop(); if (u != null) { e.preventDefault(); store[o.key()] = JSON.parse(u); S.sel = null; persist(); if (o.onChange) o.onChange(); tbar(); render(); } return; }
      if (e.altKey && !e.metaKey && !e.ctrlKey) { const code = (e.shiftKey ? 'Shift' : '') + e.code, hit = Object.keys(TD).find(k => TD[k][2] === code); if (hit) { e.preventDefault(); pickTool(hit); } } };
    document.addEventListener('keydown', onKey); document.addEventListener('keyup', onKey); window.addEventListener('blur', () => { S.cmd = false; snapDot(null); });
    function remove(id) { snap0(); const L = list(), i = L.findIndex(d => d.id === id); if (i >= 0) L.splice(i, 1); S.sel = null; changed(); tbar(); render(); }
    function setTool(t) { S.tool = t; S.pend = null; layer.classList.toggle('on', t !== 'cross' && t !== 'arrowc'); host.classList.toggle('carrow', t === 'arrowc'); if (o.onCursor) o.onCursor(t); tbar(); }
    function pickTool(t) { const g = GROUPS.find(x => x && x[2].includes(t)); if (g) { ui.g[g[0]] = t; saveUi(); } setTool(S.tool === t && t !== 'cross' ? 'cross' : t); }
    // ------------------------------------------------ verktøystripen (loddrett, som i TradingView)
    let fly = null;
    function closeFly() { if (fly) { fly.remove(); fly = null; } }
    document.addEventListener('pointerdown', e => { if (fly && !fly.contains(e.target) && !e.target.closest('.dexp')) closeFly(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFly(); });
    window.addEventListener('scroll', closeFly, true);
    const svgI = n => `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">${ICON[n] || ''}</svg>`;
    function openFly(btn, items, title) { closeFly(); const r = btn.closest('.dgrp').getBoundingClientRect(); fly = document.createElement('div'); fly.className = 'dfly'; fly.setAttribute('role', 'menu'); fly.setAttribute('aria-label', title);
      fly.append(...items.map(([icon, name, hint, on, fn]) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); if (on) b.classList.add('on'); b.innerHTML = svgI(icon); const s = document.createElement('span'); s.textContent = name; const k = document.createElement('kbd'); k.textContent = hint || ''; b.append(s, k); b.addEventListener('click', () => { closeFly(); fn(); }); return b; }));
      document.body.append(fly); const fh = fly.offsetHeight; fly.style.left = (r.right + 4) + 'px'; fly.style.top = Math.max(8, Math.min(window.innerHeight - fh - 8, r.top)) + 'px'; }
    function toolbar() { const box = document.createElement('div'); box.className = 'dtools'; box.setAttribute('role', 'toolbar'); box.setAttribute('aria-label', 'Tegneverktøy'); box.setAttribute('aria-orientation', 'vertical'); S.tb = box; tbar(); return box; }
    function grp(id, title, icon, on, main, items, extraTitle) { const g = document.createElement('div'); g.className = 'dgrp';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tb ic'; b.title = extraTitle || title; b.setAttribute('aria-label', extraTitle || title); if (on != null) b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.innerHTML = svgI(icon); b.addEventListener('click', main); g.append(b);
      if (items) { const x = document.createElement('button'); x.type = 'button'; x.className = 'dexp'; x.title = title; x.setAttribute('aria-label', `${title}: vis alle`); x.setAttribute('aria-haspopup', 'menu'); x.innerHTML = '<svg viewBox="0 0 6 10" width="5" height="9"><path d="M1 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
        x.addEventListener('click', e => { e.stopPropagation(); if (fly && fly.dataset.g === id) { closeFly(); return; } openFly(x, items(), title); fly.dataset.g = id; }); g.append(x);
        b.addEventListener('contextmenu', e => { e.preventDefault(); x.click(); }); }
      return g; }
    function tbar() { const box = S.tb; if (!box) return; const n = list().length, sep = () => { const d = document.createElement('span'); d.className = 'tsep'; return d; };
      const els = GROUPS.map(G => { if (!G) return sep(); const [id, title, tools] = G, cur = tools.includes(ui.g[id]) ? ui.g[id] : tools[0], on = tools.includes(S.tool);
        return grp(id, title, on ? S.tool : cur, on, () => pickTool(on ? S.tool : cur), tools.length > 1 ? () => tools.map(t => [t, TD[t][0], keyHint(TD[t][2]), t === S.tool, () => pickTool(t)]) : null, `${TD[on ? S.tool : cur][0]}${TD[cur][2] ? ' (' + keyHint(TD[on ? S.tool : cur][2]) + ')' : ''}`); });
      els.push(sep(), grp('mag', 'Magnet', 'magnet', ui.mag > 0, () => { ui.mag = ui.mag ? 0 : 1; saveUi(); tbar(); }, () => [['magnet', 'Svak magnet (innen 26 px)', '', ui.mag === 1, () => { ui.mag = 1; saveUi(); tbar(); }], ['magnet', 'Sterk magnet (alltid)', '', ui.mag === 2, () => { ui.mag = 2; saveUi(); tbar(); }], ['magnet', 'Av', '', ui.mag === 0, () => { ui.mag = 0; saveUi(); tbar(); }]],
          `Magnet: ${['av', 'svak', 'sterk'][ui.mag]} – hold Cmd/Ctrl for å låse til nærmeste veke`),
        grp('keep', 'Bli i tegnemodus', 'keep', ui.keep, () => { ui.keep = !ui.keep; saveUi(); tbar(); }, null, 'Bli i tegnemodus (tegn flere uten å velge verktøyet på nytt)'),
        grp('lock', 'Lås alle tegninger', S.lock ? 'lock' : 'unlock', S.lock, () => { S.lock = !S.lock; S.sel = null; tbar(); render(); }, null, S.lock ? 'Lås opp tegningene' : 'Lås alle tegninger'),
        grp('hide', 'Skjul alle tegninger', S.hide ? 'eyeoff' : 'eye', S.hide, () => { S.hide = !S.hide; S.sel = null; tbar(); render(); }, null, S.hide ? 'Vis tegningene' : 'Skjul alle tegninger'),
        grp('del', 'Slett', 'trash', null, () => { if (S.sel) remove(S.sel); else if (n && confirm(`Slette alle ${n} tegninger for ${o.key()}?`)) { snap0(); store[o.key()] = []; changed(); tbar(); render(); } }, null, S.sel ? 'Slett valgt tegning (Delete)' : `Slett alle tegninger for ${o.key()} (${n})`));
      box.replaceChildren(...els); }
    // ------------------------------------------------ tegn på nytt når grafen flyttes, zoomes eller prisskalaen endres
    ch.timeScale().subscribeVisibleLogicalRangeChange(() => requestAnimationFrame(render));
    if (window.ResizeObserver) new ResizeObserver(() => requestAnimationFrame(render)).observe(host);
    const loop = () => { if (visible() && B().length) { const b = B(), y = yOfP(b[b.length - 1].c), sig = `${y}|${W()}|${H()}|${ch.timeScale().logicalToCoordinate(0)}`;
      if (sig !== S.sig) { S.sig = sig; render(); if (o.onScale) o.onScale(); } } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    // ------------------------------------------------ for objekttreet
    const items = () => list().map(d => ({ id: d.id, type: d.type, name: TD[d.type] ? TD[d.type][0] : d.type, hid: !!d.hid, sel: S.sel === d.id, col: d.col || defCol(d.type), t: d.pts[0] && d.pts[0].t, p: d.pts[0] && d.pts[0].p, text: d.text }));
    return { render, toolbar, setTool, refresh: () => { S.sel = null; tbar(); render(); }, items, icon: n => svgI(n),
      toggle: id => { const d = list().find(x => x.id === id); if (d) { d.hid = !d.hid; changed(); render(); } }, remove, select: id => { S.sel = id; const d = list().find(x => x.id === id); if (d) d.hid = false; render(); if (o.onChange) o.onChange(); },
      get count() { return list().length; }, get tool() { return S.tool; } };
  }
  window.DRAW = { create, FIB, ICON, TD };
})();
