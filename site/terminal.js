// Oversikt-fanen: enkel markedsoversikt, coin-liste med trend, interaktiv graf og forklaring i klartekst.
// Kursdata hentes direkte i nettleseren fra Binance (offentlig API). Markedsverdi fra CoinGecko, stemning fra alternative.me.
// Toppkurs og «realistisk spenn» kommer fra data/history.json (bygges av GitHub Actions). Mangler noe, står det at det mangler.
(() => {
  'use strict';
  const BIN = 'https://data-api.binance.vision/api/v3/';
  const MS = { '15m': 9e5, '1h': 36e5, '4h': 144e5, '1d': 864e5, '1w': 6048e5, '1M': 2592e6 };
  // tidsramme (hvert lys) og periode (hvor mye som vises) velges hver for seg, som i TradingView
  const TFL = { '15m': ['15m', '15 minutter'], '1h': ['1t', '1 time'], '4h': ['4t', '4 timer'], '1d': ['1D', '1 dag'], '1w': ['1U', '1 uke'], '1M': ['1M', '1 måned'] };
  const RNG = { '1D': [864e5, '15m'], '5D': [5 * 864e5, '1h'], '1M': [30 * 864e5, '4h'], '3M': [91 * 864e5, '1d'], '1Å': [365 * 864e5, '1d'], '5Å': [1826 * 864e5, '1w'], Alt: [Infinity, '1w'] };
  const OLDPER = { '1D': '1D', '1U': '5D', '1M': '1M', '3M': '3M', '1Å': '1Å', '5Å': '5Å' };
  const POLL = { '15m': 15e3, '1h': 3e4, '4h': 6e4, '1d': 6e4, '1w': 3e5, '1M': 3e5 };
  const IND_ALL = { e200: ['200-dagerslinja (hovedtrend)', true], lv: ['Støtte og motstand', true], tl: ['Trendlinjer', true], vol: ['Volum', true], w200: ['200-ukerslinja', true], w200z: ['200W-soner (Fire sale → Very expensive)', true], halv: ['Bitcoin-halvering ±540 d', true], w50: ['50-ukerslinja', true], rp: ['Realisert pris (on-chain, BTC)', false], s300: ['300-dagerslinja', false], e50: ['50-dagerslinja', false], e20: ['20-dagerslinja', false], vwap: ['VWAP (dagssnitt)', false], bb: ['Bollinger-bånd', false], mk: ['Regelskifter (piler)', false] };
  const T = { uind: [], ctype: 'candles', rtab: 'list', sym: null, tf: '1d', rng: '3M', log: false, pctm: false, view: { from: Date.now() - RNG['3M'][0] }, sub: 'none', ind: Object.fromEntries(Object.entries(IND_ALL).map(([k, v]) => [k, v[1]])), kl: {}, glob: null, fng: null, built: false, chart: null, timer: null, dayAt: 0 };
  try { const s = JSON.parse(localStorage.getItem('ms-term2') || '{}'); if (s.ind && s.ind.tl == null) s.ind.tl = true; if (s.per && OLDPER[s.per] && !s.rng) { T.rng = OLDPER[s.per]; T.tf = RNG[T.rng][1]; }
    if (s.tf && MS[s.tf]) T.tf = s.tf; if (s.rng === null || RNG[s.rng]) T.rng = s.rng; if (s.log != null) T.log = !!s.log; if (s.pctm != null) T.pctm = !!s.pctm; if (s.sub) T.sub = s.sub; if (s.ind) Object.assign(T.ind, s.ind); if (Array.isArray(s.uind)) T.uind = s.uind; if (s.ctype) T.ctype = s.ctype; if (s.rtab !== undefined) T.rtab = s.rtab;
    if (T.sub && T.sub !== 'none' && !s.uind) T.uind.push({ u: 'm' + T.sub, id: T.sub === 'atr' ? 'atrp' : T.sub, p: null }); T.sub = 'none';
    T.view = T.rng ? { from: T.rng === 'Alt' ? 0 : Date.now() - RNG[T.rng][0] } : { bars: 150 }; } catch (e) { /* ingen lagring */ }
  const save = () => { try { localStorage.setItem('ms-term2', JSON.stringify({ tf: T.tf, rng: T.rng, log: T.log, pctm: T.pctm, sub: 'none', ind: T.ind, uind: T.uind, ctype: T.ctype, rtab: T.rtab })); } catch (e) { /* ignorer */ } };

  // ---------------------------------------------------------------- hjelpere
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const nf = (v, o) => v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('nb-NO', o);
  const price = v => v == null || !isFinite(v) ? '–' : (v >= 1000 ? nf(v, { maximumFractionDigits: 0 }) : v >= 1 ? nf(v, { maximumFractionDigits: 2 }) : nf(v, { maximumSignificantDigits: 3 })) + ' $';
  const pct = (v, d = 1) => v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v * 100), { minimumFractionDigits: d, maximumFractionDigits: d }) + ' %';
  const pct0 = v => pct(v, 0);
  const pa = v => v == null || !isFinite(v) ? '–' : nf(Math.abs(v * 100), { maximumFractionDigits: 0 }) + ' %';
  const big = v => v == null ? '–' : v >= 1e12 ? nf(v / 1e12, { maximumFractionDigits: 2 }) + ' billioner $' : nf(v / 1e9, { maximumFractionDigits: 0 }) + ' milliarder $';
  const hm = t => t ? new Date(t).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }) : '–';
  const dmy = t => new Date(t).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' });
  const my = t => new Date(t).toLocaleDateString('nb-NO', { month: 'long', year: 'numeric' });
  const cls = v => v > 0 ? 'up' : v < 0 ? 'down' : '';
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  // Gull og sølv: ekte lys fra Yahoo Finance (COMEX-futures), bygget hvert kvarter til data/metals.json – ikke Binance
  const METALS = ['GOLD', 'SILVER'], isMetal = s => METALS.includes(s);
  const names = () => Object.assign({ GOLD: 'Gull', SILVER: 'Sølv' }, window.NAMES || {}), list = () => (window.COINS || ['BTC']).concat(METALS);
  let metP = null, metAt = 0;
  const metals = force => { if (metP && !(force && Date.now() - metAt > 3e5)) return metP; metAt = Date.now();
    return (metP = fetch('data/metals.json?t=' + Math.floor(Date.now() / 3e5), { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(M => { for (const k of METALS) { const B = M[k] && (M[k]['15m'] || M[k]['1h']); if (!B || !B.length) continue; const L = B[B.length - 1], p0 = B.find(b => b[0] >= L[0] - 864e5);
        window.__live[k] = { p: L[4], chg: p0 ? (L[4] / p0[1] - 1) * 100 : 0, t: (M[k].at || L[0]), metal: true }; } return M; })
      .catch(e => { metP = null; throw e; })); };
  // sett sammen 4t / uke / måned fra 1t og 1d (UTC-grenser, uke = mandag)
  function aggr(B, tf) { const out = []; const bk = t => { if (tf === '4h') return Math.floor(t / 144e5) * 144e5; const d = new Date(t);
      if (tf === '1M') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); const day = Math.floor(t / 864e5); return (day - (new Date(day * 864e5).getUTCDay() + 6) % 7) * 864e5; };
    for (const b of B) { const k = bk(b.t), L = out[out.length - 1]; if (L && L.t === k) { L.h = Math.max(L.h, b.h); L.l = Math.min(L.l, b.l); L.c = b.c; L.v += b.v; L.qv += b.qv; L.ct = b.ct; } else out.push(Object.assign({}, b, { t: k })); }
    return out; }
  function metalBars(M, sym, tf) { const m = M[sym]; if (!m) return null; const src = tf === '4h' ? '1h' : tf === '1w' || tf === '1M' ? '1d' : tf, A = m[src]; if (!A || !A.length) return null;
    const step = { '15m': 9e5, '1h': 36e5, '1d': 864e5 }[src], B = A.map(x => ({ t: x[0], o: x[1], h: x[2], l: x[3], c: x[4], v: x[5], qv: x[5] * x[4], ct: x[0] + step - 1 }));
    const R = src === tf ? B : aggr(B, tf); if (tf !== src) { const end = { '4h': 144e5, '1w': 6048e5 }[tf]; R.forEach((b, i) => { b.ct = i + 1 < R.length ? R[i + 1].t - 1 : end ? b.t + end - 1 : Date.UTC(new Date(b.t).getUTCFullYear(), new Date(b.t).getUTCMonth() + 1, 1) - 1; }); }
    return R; }
  function metalK(sym, tf, c, force) { return metals(force).then(M => { const B = metalBars(M, sym, tf); if (!B || !B.length) throw new Error('ingen data for ' + tf); c.B = B; c.done = true; c.at = Date.now(); c.err = null; return c; })
    .catch(e => { c.err = String(e.message || e); c.errAt = Date.now(); return c; }).finally(() => { c.p = null; }); }
  const getJSON = (url, ms = 12000) => { const c = new AbortController(), to = setTimeout(() => c.abort(), ms);
    return fetch(url, { cache: 'no-store', signal: c.signal }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).finally(() => clearTimeout(to)); };
  const hist = () => { const H = dash.data('history'); return H.status === 'ok' ? H.data : null; };
  const live = s => (window.__live || {})[s];

  // ---------------------------------------------------------------- candles
  const key = (s, tf) => s + '|' + tf;
  const mapK = a => a.map(x => ({ t: x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5], ct: x[6], qv: +x[7] }));
  function loadK(sym, tf, force) {
    const k = key(sym, tf), c = T.kl[k] || (T.kl[k] = { B: null, at: 0, err: null, errAt: 0, p: null });
    if (c.p) return c.p; if (!force && c.B && Date.now() - c.at < 2e4) return Promise.resolve(c);
    if (isMetal(sym)) return (c.p = metalK(sym, tf, c, false));
    c.p = getJSON(`${BIN}klines?symbol=${sym}USDT&interval=${tf}&limit=1000`).then(a => { if (!Array.isArray(a) || !a.length) throw new Error('tomt svar'); const NB = mapK(a);
      c.B = c.B && c.B.length && c.B[0].t < NB[0].t ? c.B.filter(b => b.t < NB[0].t).concat(NB) : NB; if (a.length < 1000) c.done = true; c.at = Date.now(); c.err = null; return c; })
      .catch(e => { c.err = String(e.message || e); c.errAt = Date.now(); return c; }).finally(() => { c.p = null; });
    return c.p;
  }
  function tickK(sym, tf) {
    const c = T.kl[key(sym, tf)]; if (!c || !c.B) return loadK(sym, tf, true); if (c.p) return c.p;
    if (isMetal(sym)) return (c.p = metalK(sym, tf, c, true));
    c.p = getJSON(`${BIN}klines?symbol=${sym}USDT&interval=${tf}&limit=3`).then(a => { for (const b of mapK(a)) { const L = c.B[c.B.length - 1]; if (b.t === L.t) c.B[c.B.length - 1] = b; else if (b.t > L.t) c.B.push(b); } c.at = Date.now(); c.err = null; return c; })
      .catch(e => { c.err = String(e.message || e); c.errAt = Date.now(); return c; }).finally(() => { c.p = null; });
    return c.p;
  }
  // eldre lys: én side à 1000 før det første vi har. Returnerer antall nye lys (0 = ingen flere).
  function loadOlder(sym, tf) {
    const c = T.kl[key(sym, tf)]; if (!c || !c.B || !c.B.length || c.done) return Promise.resolve(0); if (c.op) return c.op;
    c.op = getJSON(`${BIN}klines?symbol=${sym}USDT&interval=${tf}&limit=1000&endTime=${c.B[0].t - 1}`).then(a => { const NB = Array.isArray(a) ? mapK(a).filter(b => b.t < c.B[0].t) : [];
      if (!NB.length || a.length < 1000) c.done = true; if (NB.length) c.B = NB.concat(c.B); return NB.length; }).catch(() => 0).finally(() => { c.op = null; });
    return c.op;
  }
  const closedEnd = B => { let e = B.length - 1; while (e >= 0 && B[e].ct > Date.now()) e--; return e; };
  // 50-ukerslinja regnet fra dagslukk: snittet av de siste 50 fullførte ukelukkene (uke = mandag–søndag UTC). Verdien for en dag
  // er linja fra siste uke som var ferdig da dagen startet – samme som en ukegraf viser.
  // 200-ukerslinja: snittet av de siste 200 fullførte ukelukkene (ukegraf fra Binance). Verdien for en dag er linja fra siste ferdige uke.
  const rpRows = () => { const d = dash.data('cycle'); return d && d.status === 'ok' && d.data.w ? (d.data.w.__rp || (d.data.w.__rp = d.data.w.filter(r => r[4]))) : null; };
  function w200of(sym) { const c = T.kl[key(sym, '1w')]; if (!c || !c.B) return null; const B = c.B, e = closedEnd(B); if (e < 199) return null;
    const S = RG.sma(B.slice(0, e + 1).map(b => b.c), 200), byW = new Map(B.slice(0, e + 1).map((b, k) => [b.t, S[k]])), wk = t => t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5;
    return { now: S[e], at: t => { const v = byW.get(wk(t) - 7 * 864e5); return v == null ? null : v; } }; }
  function w50daily(B) { const wk = t => t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5, W = [];
    B.forEach((b, i) => { const w = wk(b.t); if (!W.length || W[W.length - 1].w !== w) W.push({ w, c: b.c }); else W[W.length - 1].c = b.c; });
    const S = RG.sma(W.map(x => x.c), 50), byW = new Map(W.map((x, k) => [x.w, k]));
    return B.map(b => { const k = byW.get(wk(b.t)); return k > 0 ? S[k - 1] : null; }); }

  // ---------------------------------------------------------------- støtte og motstand: opptil 3 nivåer hver vei, med avstand mellom
  // Nivåene er svingpunkter (der kursen har snudd før), samlet til soner. Neste nivå må ligge et stykke unna det forrige,
  // og innenfor hvert steg velges nivået med flest berøringer. Nivå 2 og 3 er «neste mål» hvis kursen bryter gjennom nivå 1.
  function srLevels(B, e, px, tf) {
    if (e < 30) return { sup: [], res: [] }; const S = B.slice(0, e + 1), A = RG.atr(S)[e] || px * 0.02;
    const lv = RG.levels(S, e, A, tf === '1w' || tf === '1M' ? 2 : 3, tf === '1d' ? 900 : 480);
    const gap = Math.max(1.2 * A, px * ({ '15m': 0.006, '1h': 0.012, '4h': 0.02, '1d': 0.03, '1w': 0.06, '1M': 0.1 }[tf] || 0.03));
    const pick = (arr, dir) => { const out = []; let ref = px, first = true;
      while (out.length < 3) { const c = arr.filter(l => dir * (l.p - ref) >= (first ? 0 : gap)); if (!c.length) break; first = false;
        const w = c.filter(l => Math.abs(l.p - c[0].p) <= gap); const best = w.reduce((a, b) => b.n > a.n ? b : a, w[0]); out.push(best); ref = best.p; }
      return out; };
    return { sup: pick(lv.filter(l => l.p < px).sort((a, b) => b.p - a.p), -1), res: pick(lv.filter(l => l.p > px).sort((a, b) => a.p - b.p), 1), A };
  }

  // ---------------------------------------------------------------- trend fra 200-dagerslinja (dagslukk)
  function trend(sym) {
    const c = T.kl[key(sym, '1d')]; if (!c || !c.B || c.B.length < 220) return null;
    const B = c.B, e = closedEnd(B), cl = B.map(b => b.c), E = RG.ema(cl, 200), E50 = RG.ema(cl, 50), above = cl[e] > E[e], S300 = RG.sma(cl, 300), W50 = w50daily(B);
    let side = 0; for (let i = e; i >= 0 && E[i] != null && (cl[i] > E[i]) === above; i--) side++;
    const L = live(sym), px = L && L.p ? L.p : B[B.length - 1].c, near = Math.abs(px / E[e] - 1) < 0.02;
    const back = n => e - n >= 0 ? px / cl[e - n] - 1 : null; // fra lukk for n dager siden
    const H = hist(), hn = H && H.coins && H.coins[sym] ? H.coins[sym].now : null;
    const ath = hn ? Math.max(hn.ath, px) : null, athT = hn ? (px > hn.ath ? Date.now() : hn.athT) : null;
    const SR = srLevels(B, e, px, '1d'), floor = SR.sup[0], roof = SR.res[0];
    const TL = RG.trendlines(B, e, { look: 180 });
    return { sr: SR, tl: TL, px, e200: E[e], e50: E50[e], above, side, near, d200: px / E[e] - 1, r7: back(7), r30: back(30), ath, athT, dd: ath ? px / ath - 1 : null, floor: floor && floor.p, roof: roof && roof.p, closeT: B[e].t, s300: S300[e], w50: W50[B.length - 1], w200: (w200of(sym) || {}).now };
  }
  const TR = (t, err) => !t ? (err ? ['Data mangler', 'muted'] : ['Henter …', '']) : t.near ? ['Ved trendlinja', 'warn'] : t.above ? ['▲ Opptrend', 'up'] : ['▼ Nedtrend', 'down'];

  // ---------------------------------------------------------------- markedsdata
  function loadGlobal() {
    getJSON('https://api.coingecko.com/api/v3/global').then(j => { const d = j && j.data; if (!d) throw new Error('tomt');
      T.glob = { mcap: d.total_market_cap && d.total_market_cap.usd, chg: d.market_cap_change_percentage_24h_usd / 100, btcD: d.market_cap_percentage && d.market_cap_percentage.btc, t: d.updated_at ? d.updated_at * 1000 : Date.now() }; })
      .catch(e => { T.glob = Object.assign({}, T.glob, { err: String(e.message || e) }); }).finally(drawBar);
    getJSON('https://api.alternative.me/fng/?limit=2').then(j => { const d = j && j.data && j.data[0]; if (!d) throw new Error('tomt');
      T.fng = { v: +d.value, cls: d.value_classification, t: +d.timestamp * 1000, prev: j.data[1] ? +j.data[1].value : null }; })
      .catch(e => { T.fng = Object.assign({}, T.fng, { err: String(e.message || e) }); }).finally(drawBar);
  }
  const FNG = { 'Extreme Fear': ['Ekstrem frykt', 'down'], Fear: ['Frykt', 'down'], Neutral: ['Nøytral', ''], Greed: ['Grådighet', 'up'], 'Extreme Greed': ['Ekstrem grådighet', 'up'] };
  function kpi(k, v, vc, s) { const d = el('div', 'kpi'); d.append(el('span', 'k', k), el('span', 'v ' + (vc || ''), v), el('span', 's', s)); return d; }
  function drawBar() {
    const box = document.getElementById('tm-bar'); if (!box) return; const out = [], sym = T.sym || 'BTC', b = live(sym), nm = names()[sym] || sym, btc = live('BTC');
    // første kort følger coinen som er valgt i lista; Bitcoin vises da i markedskortet
    const t = trend(sym), [lab] = TR(t), sub2 = [`${b && b.chg != null ? pct(b.chg / 100) : '–'} siste døgn`]; if (t) sub2.push(lab.replace(/^[▲▼] /, '').toLowerCase()); if (t && t.dd != null && t.dd < -0.005) sub2.push(`${pct0(t.dd)} fra toppen`);
    out.push(b && b.p ? kpi(`${nm} (valgt)`, price(b.p), '', sub2.join(' · ')) : kpi(nm, 'Ikke tilgjengelig', 'muted', 'Binance svarer ikke akkurat nå'));
    const btcTxt = sym !== 'BTC' && btc && btc.p ? `Bitcoin ${price(btc.p)} (${pct(btc.chg / 100)}) · ` : '';
    const g = T.glob; out.push(g && g.mcap ? kpi('Hele kryptomarkedet', big(g.mcap), '', `${pct(g.chg)} siste døgn · ${btcTxt}Bitcoin er ${nf(g.btcD, { maximumFractionDigits: 0 })} % av markedet`) : kpi('Hele kryptomarkedet', g && g.err ? 'Ikke tilgjengelig' : 'Henter …', 'muted', g && g.err ? 'CoinGecko svarer ikke akkurat nå' : ''));
    const f = T.fng; if (f && f.v != null) { const [w, c] = FNG[f.cls] || [f.cls, '']; out.push(kpi('Stemningen i markedet', `${w} (${f.v})`, c, `Skala 0–100: lavt = folk er redde, høyt = folk er grådige${f.prev != null ? ` · i går ${f.prev}` : ''}`)); }
    else out.push(kpi('Stemningen i markedet', f && f.err ? 'Ikke tilgjengelig' : 'Henter …', 'muted', f && f.err ? 'alternative.me svarer ikke' : ''));
    const mc = window.MACRO && MACRO.summary(); { const k = mc ? kpi('Makrobildet', mc.label, mc.cls, `${mc.counts.gronn} av ${mc.counts.gronn + mc.counts.gul + mc.counts.rod} drivere grønne · trykk for detaljer`) : kpi('Makrobildet', 'Henter …', 'muted', '');
      k.classList.add('mk'); k.setAttribute('role', 'link'); k.tabIndex = 0; const go = () => { dash.setParams({ tab: 'makro' }); window.scrollTo({ top: 0 }); };
      k.addEventListener('click', go); k.addEventListener('keydown', e => { if (e.key === 'Enter') go(); }); out.push(k); }
    box.replaceChildren(...out);
  }

  // ---------------------------------------------------------------- coin-liste
  // oppsett per coin (dagslys, lukkede): fersk trendendring, test av 200-dagerslinja, brudd ut av 30-dagersrange, RSI-ytterpunkt, uvanlig volum
  function setups(s) { const c0 = T.kl[key(s, '1d')]; if (!c0 || !c0.B || c0.B.length < 230) return { sc: 0, tags: [] }; const B = c0.B, e = closedEnd(B); if (e < 220) return { sc: 0, tags: [] };
    const c = B.map(b => b.c), E = RG.ema(c, 200), r = RG.rsi(c)[e], out = []; let cr = null;
    for (let i = e; i > e - 10; i--) if ((c[i] > E[i]) !== (c[i - 1] > E[i - 1])) { cr = i; break; }
    if (cr != null) out.push([4, c[e] > E[e] ? 'Ny opptrend' : 'Ny nedtrend', c[e] > E[e] ? 'up' : 'down', `Krysset 200-dagerslinja for ${e - cr} d siden`]);
    else if (Math.abs(c[e] / E[e] - 1) <= 0.03) out.push([3, 'Ved 200d', 'warn', `${pct(c[e] / E[e] - 1)} fra 200-dagerslinja`]);
    let hi = -Infinity, lo = Infinity; for (let i = e - 30; i < e; i++) { hi = Math.max(hi, B[i].h); lo = Math.min(lo, B[i].l); }
    if (c[e] > hi) out.push([3, 'Brudd opp 30d', 'up', 'Dagslukk over høyeste kurs siste 30 dager']); else if (c[e] < lo) out.push([3, 'Brudd ned 30d', 'down', 'Dagslukk under laveste kurs siste 30 dager']);
    if (r != null && (r <= 30 || r >= 70)) out.push([2, `RSI ${Math.round(r)}`, r <= 30 ? 'up' : 'down', r <= 30 ? 'Oversolgt (RSI under 30)' : 'Overkjøpt (RSI over 70)']);
    let va = 0; for (let i = e - 20; i < e; i++) va += B[i].v || 0; va /= 20; const vr = va ? (B[e].v || 0) / va : 0; if (vr >= 1.8) out.push([2, `Volum ${nf(vr, { maximumFractionDigits: 1 })}×`, '', 'Dagsvolum mot snittet siste 20 dager']);
    const t = trend(s); if (t && t.dd != null && t.dd > -0.05) out.push([1, 'Nær rekord', 'up', `${pct0(t.dd)} fra høyeste dagslukk`]);
    out.sort((a, b) => b[0] - a[0]); return { sc: out.reduce((a, x) => a + x[0], 0), tags: out }; }
  function drawCoins() {
    const box = document.getElementById('tm-coins'); if (!box) return; const ws = T.wsort || 'setup';
    const hd = document.getElementById('tm-wsort'); if (hd && !hd.dataset.b) { hd.dataset.b = 1; hd.className = 'tgroup'; hd.title = 'Sortering'; [['setup', 'Oppsett'], ['std', 'Standard']].forEach(([k, l]) => { const b = el('button', 'tb', l); b.type = 'button'; b.dataset.k = k; b.addEventListener('click', () => { T.wsort = k; drawCoins(); }); hd.append(b); }); }
    if (hd) hd.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === ws ? 'true' : 'false'));
    const L = list().map((s, i) => ({ s, i, u: setups(s) })); if (ws === 'setup') L.sort((a, b) => b.u.sc - a.u.sc || a.i - b.i);
    box.replaceChildren(...L.map(({ s, u }) => { const L = live(s), t = trend(s), dk = T.kl[key(s, '1d')], [lab, c] = TR(t, dk && !dk.B && dk.err);
      const b = el('button', 'coin' + (s === T.sym ? ' on' : '')); b.type = 'button'; b.setAttribute('aria-pressed', s === T.sym ? 'true' : 'false');
      const nm = el('span', 'nm'); nm.append(el('b', null, names()[s] || s), el('span', 'muted', ' ' + s));
      const px = el('span', 'px'); px.append(document.createTextNode(L && L.p ? price(L.p) + ' ' : 'Ikke tilgjengelig '), el('span', cls(L && L.chg) + ' small', L && L.chg != null ? pct(L.chg / 100) : ''));
      const ath = el('span', 'ath', t && t.dd != null ? (t.dd > -0.005 ? 'På rekordnivå' : `${pct0(t.dd)} fra toppen`) : '');
      const tg = el('span', 'tags'); u.tags.slice(0, 2).forEach(x => { const q = el('span', 'tg ' + x[2], x[1]); q.title = x[3]; tg.append(q); });
      b.append(nm, px, el('span', 'pill ' + c, lab), ath); if (u.tags.length) b.append(tg); b.title = u.tags.map(x => x[3]).join(' · ');
      b.addEventListener('click', () => { T.sym = s; dash.setParams({ coin: s }); drawCoins(); drawBar(); controls(); drawDetail(true); const d = document.getElementById('tm-detail'); if (d.getBoundingClientRect().top > window.innerHeight * 0.5) d.scrollIntoView({ behavior: 'smooth' }); });
      return b; }));
  }
  function loadDays(force) { if (!force && Date.now() - T.dayAt < 5 * 6e4) return; T.dayAt = Date.now();
    let i = 0; const L = list(), run = () => { if (i >= L.length) return null; const s = L[i++]; return loadK(s, '1d', true).then(() => { drawCoins(); if (s === T.sym) { drawExplain(); drawLevels(); paint(); } }).then(run); }; run(); run(); }

  // ---------------------------------------------------------------- graf
  // Grafbiblioteket kjenner bare UTC. Vi forskyver alle tider med dagens tidssoneforskjell (én fast verdi), så aksen viser norsk tid.
  // En forskyvning per tidspunkt ga to like klokkeslett da sommertiden sluttet (25. okt.), og 1t-grafen sluttet å tegne. Etiketter regnes tilbake til ekte lokal tid i fmtTime.
  const TZ0 = -new Date().getTimezoneOffset() * 60, ts = t => Math.floor(t / 1000) + TZ0, loc = t => new Date((t - TZ0) * 1000);
  const prec = p => p >= 1000 ? 0 : p >= 100 ? 1 : p >= 1 ? 3 : p >= 0.01 ? 5 : 7;
  // dato på tidsaksen og i krysshåret, som i TradingView: «man 30 nov '26», med klokkeslett bare på timesgraf
  const WD = ['søn', 'man', 'tir', 'ons', 'tor', 'fre', 'lør'], MO = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];
  function fmtTime(t) { const d = loc(t), p2 = x => String(x).padStart(2, '0'), y = `'${String(d.getFullYear()).slice(2)}`;
    if (T.tf === '1M') return `${MO[d.getMonth()]} ${y}`; const s = `${WD[d.getDay()]} ${d.getDate()} ${MO[d.getMonth()]} ${y}`; return MS[T.tf] < MS['1d'] ? `${s}  ${p2(d.getHours())}:${p2(d.getMinutes())}` : s; }
  // tidsaksen: år / måned / dato / klokkeslett i ekte lokal tid (også over sommertidsskiftet)
  function tickFmt(t, k) { const d = loc(t), p2 = x => String(x).padStart(2, '0'); return k === 0 ? String(d.getFullYear()) : k === 1 ? MO[d.getMonth()] : k === 2 ? String(d.getDate()) : `${p2(d.getHours())}:${p2(d.getMinutes())}`; }
  const chartOpt = () => ({ autoSize: true, localization: { locale: 'nb-NO', dateFormat: 'dd.MM.yy', timeFormatter: fmtTime },
      layout: { background: { type: 'solid', color: css('--panel') }, textColor: css('--muted'), fontFamily: getComputedStyle(document.body).fontFamily, fontSize: 12, attributionLogo: false },
      grid: { vertLines: { color: css('--grid') }, horzLines: { color: css('--grid') } }, rightPriceScale: { borderColor: css('--line'), minimumWidth: 74 },
      timeScale: { borderColor: css('--line'), timeVisible: false, secondsVisible: false, rightOffset: 10, tickMarkFormatter: tickFmt }, crosshair: { mode: 0, vertLine: { color: css('--axis'), style: 3, labelBackgroundColor: '#2a2e39' }, horzLine: { color: css('--axis'), style: 3, labelBackgroundColor: '#2a2e39' } }, handleScale: { axisPressedMouseMove: true } });
  function makeChart() {
    const LW = window.LightweightCharts; if (!LW) return null;
    const opt = () => ({ autoSize: true, localization: { locale: 'nb-NO', dateFormat: 'dd.MM.yy' }, layout: { background: { type: 'solid', color: css('--panel') }, textColor: css('--muted'), fontFamily: getComputedStyle(document.body).fontFamily, fontSize: 13 },
      grid: { vertLines: { color: css('--grid') }, horzLines: { color: css('--grid') } }, rightPriceScale: { borderColor: css('--line') },
      timeScale: { borderColor: css('--line'), timeVisible: true, secondsVisible: false, rightOffset: 10 }, crosshair: { mode: 0, vertLine: { color: css('--axis'), style: 3, labelBackgroundColor: css('--fg') }, horzLine: { color: css('--axis'), style: 3, labelBackgroundColor: css('--fg') } }, handleScale: { axisPressedMouseMove: true } });
    void opt; const ch = LW.createChart(document.getElementById('tm-chart'), chartOpt()), sc = LW.createChart(document.getElementById('tm-sub'), Object.assign(chartOpt(), { timeScale: { visible: false } }));
    const up = css('--up'), dn = css('--down'), ln = (color, w = 2, style = 0) => ch.addLineSeries({ color, lineWidth: w, lineStyle: style, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false });
    const S = { candle: ch.addCandlestickSeries({ upColor: up, downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: false }),
      vol: ch.addHistogramSeries({ priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false }),
      e200: ln(css('--orange'), 3), rp: ln('#00bcd4', 2), e50: ln(css('--blue'), 2), e20: ln(css('--purple'), 1), vwap: ln(css('--axis'), 1, 2), bbU: ln(css('--axis'), 1), bbL: ln(css('--axis'), 1),
      tlUp: ln(up, 2), tlDn: ln(dn, 2), w200: ch.addLineSeries({ color: '#d6336c', lineWidth: 3, lineType: 1, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false }), w50: ch.addLineSeries({ color: css('--fg'), lineWidth: 2, lineStyle: 2, lineType: 1, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false }), s300: ln(css('--orange'), 2, 1),
      o1: sc.addLineSeries({ color: css('--blue'), lineWidth: 1, priceLineVisible: false }), o2: sc.addLineSeries({ color: css('--purple'), lineWidth: 1, priceLineVisible: false, lastValueVisible: false }), oh: sc.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false }) };
    ch.priceScale('vol').applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });
    let lock = false; const sync = (a, b) => a.timeScale().subscribeVisibleLogicalRangeChange(r => { if (lock || !r) return; lock = true; b.timeScale().setVisibleLogicalRange(r); lock = false; }); sync(ch, sc); sync(sc, ch);
    ch.subscribeCrosshairMove(p => { const C = T.chart; if (!C || !C.B) return; const b = p && p.time != null ? C.byT.get(p.time) : null; hover(b || C.B[C.B.length - 1], !b && (!p || p.time == null), p && p.time != null ? p.time : null); syncCross(p, null); });
    const host = document.getElementById('tm-chart'); host.style.position = 'relative'; const layer = el('div', 'zlayer'); host.append(layer);
    ch.timeScale().subscribeVisibleLogicalRangeChange(r => { requestAnimationFrame(placeZones); if (r && r.from < 15) older(); syncRange(r, null); }); if (window.ResizeObserver) new ResizeObserver(() => requestAnimationFrame(placeZones)).observe(host);
    ch.priceScale('right').applyOptions({ mode: T.pctm ? 2 : T.log ? 1 : 0 });
    host.addEventListener('pointerup', () => setTimeout(() => { const a = document.querySelector('#tm-range button[title^="Automatisk"]'); if (a) a.setAttribute('aria-pressed', ch.priceScale('right').options().autoScale ? 'true' : 'false'); }, 50));
    document.addEventListener('fullscreenchange', () => { const f = document.querySelector('#tm-tools .fsb'); if (f) f.setAttribute('aria-pressed', document.fullscreenElement ? 'true' : 'false'); });
    const C = { ch, sc, S, lines: [], osc: [], k: null, B: null, byT: new Map(), layer, zones: [] };
    C.D = window.DRAW ? DRAW.create({ ch, series: S.candle, host, bars: () => C.B, step: () => MS[T.tf], key: () => T.sym, onScale: () => placeZones(), toTime: t => ts(t), onChange: () => rpanel(), onCursor: m => ch.applyOptions({ crosshair: { vertLine: { visible: m !== 'arrowc' }, horzLine: { visible: m !== 'arrowc' } } }) }) : null;
    C.U = {}; C.alt = null;
    return C;
  }
  // blar man helt til venstre, hentes eldre lys (som i TradingView), og utsnittet beholdes
  function older() { const C = T.chart; if (!C || !C.B || C.older) return; const sym = T.sym, tf = T.tf; C.older = true;
    loadOlder(sym, tf).then(n => { C.older = false; if (!n || sym !== T.sym || tf !== T.tf) return; const ts2 = C.ch.timeScale(), r = ts2.getVisibleLogicalRange(); paint(); if (r) ts2.setVisibleLogicalRange({ from: r.from + n, to: r.to + n }); }); }
  // sett utsnittet: fra et tidspunkt (periodeknappene) eller et antall lys. Mangler eldre lys, hentes de først.
  function applyView() { const C = T.chart, c = T.kl[key(T.sym, T.tf)]; if (!C || !c || !c.B) return; const B = c.B, n = B.length, v = T.view || { bars: 150 };
    if (v.from != null && B[0].t > v.from && !c.done && (v.tries = (v.tries || 0) + 1) <= 6) { loadOlder(T.sym, T.tf).then(k => { if (k) paint(); applyView(); }); return; }
    let from = v.from != null ? B.findIndex(b => b.t >= v.from) : n - v.bars; if (from < 0) from = n - 30; C.ch.timeScale().setVisibleLogicalRange({ from: Math.max(0, from) - 0.5, to: n + 3 }); }
  // forklaringen oppå grafen (som i TradingView): symbol, tidsramme og OHLC for lyset under pekeren, og verdien til hver indikator
  const LEG = [['e200', '200-dagerslinja', '--orange'], ['s300', '300-dagerslinja', '--orange'], ['e50', '50-dagerslinja', '--blue'], ['e20', '20-dagerslinja', '--purple'], ['w200', '200-ukerslinja', '#d6336c'], ['w50', '50-ukerslinja', '--fg'], ['rp', 'Realisert pris', '#00bcd4'], ['vwap', 'VWAP', '--axis'], ['bb', 'Bollinger', '--axis']];
  function hover(b, last, time) { const box = document.getElementById('tm-hover'), C = T.chart; if (!box || !b || !C) return; const tf = T.tf, n = names()[T.sym] || T.sym;
    const fut = time != null && !C.byT.has(time), when = fmtTime(time != null ? time : ts(b.t));
    const r1 = el('div', 'r'), c = b.c >= b.o ? 'up' : 'down', v = (k, x) => { const s2 = el('span'); s2.append(el('span', 'muted', k), el('b', fut ? 'muted' : c, fut ? '–' : price(x).replace(' $', ''))); return s2; };
    r1.append(el('b', null, `${n} · ${TFL[tf][0]} · ${isMetal(T.sym) ? 'Yahoo Finance (COMEX)' : 'Binance'}`), v('Å', b.o), v('H', b.h), v('L', b.l), v('S', b.c), el('b', fut ? 'muted' : c, fut ? '' : `${b.c >= b.o ? '+' : '−'}${price(Math.abs(b.c - b.o)).replace(' $', '')} (${pct(b.c / b.o - 1)})`), el('span', 'when', when));
    const rows = [r1], tm = time != null ? time : ts(b.t), tr = trend(T.sym);
    for (const [k, nm, col] of LEG) { if (!T.ind[k]) continue; let val = null;
      if (k === 'bb') { const u = C.val && C.val.bbU && C.val.bbU.get(tm), l = C.val && C.val.bbL && C.val.bbL.get(tm); if (u == null) continue; val = `${price(l).replace(' $', '')} – ${price(u).replace(' $', '')}`; }
      else { const m = C.val && C.val[k]; val = m && m.size ? m.get(tm) : k === 'e200' && tr ? tr.e200 : k === 'w200' && tr ? tr.w200 : null; if (val == null) continue; val = price(val).replace(' $', ''); }
      const r = el('div', 'r'), cc = col.startsWith('--') ? css(col) : col, nm2 = el('span', null, nm); nm2.style.color = cc; const x = el('button', 'x', '×'); x.type = 'button'; x.title = `Skjul ${nm}`; x.setAttribute('aria-label', `Skjul ${nm}`);
      x.addEventListener('click', () => { T.ind[k] = false; save(); paint(); rpanel(); }); r.append(nm2, el('b', null, val), x); rows.push(r); }
    const tm2 = time != null ? time : ts(b.t);
    for (const u of T.uind) { const U = C.U[u.u]; if (!U || U.pane) continue; rows.push(legRow(u, U, tm2)); }
    for (const u of T.uind) { const U = C.U[u.u]; if (!U || !U.pane) continue; U.pane.leg.replaceChildren(legRow(u, U, tm2)); }
    box.replaceChildren(...rows); dataWin(b, fut, tm2); }
  const line = (B, a) => B.map((b, i) => a[i] == null ? { time: ts(b.t) } : { time: ts(b.t), value: a[i] });
  function paint(full) {
    const C = T.chart; if (!C || !T.sym) return; const tf = T.tf, c = T.kl[key(T.sym, tf)]; if (!c || !c.B) { if (C.B && C.k !== key(T.sym, tf)) { Object.values(C.S).forEach(x => { try { x.setData([]); } catch (e) { /* ignorer */ } }); C.lines.forEach(l => C.S.candle.removePriceLine(l)); C.lines = []; C.zones = []; C.B = null; C.layer.replaceChildren(); } return; }
    const B = c.B, k = key(T.sym, tf), cl = B.map(b => b.c), up = css('--up'), dn = css('--down'), show = C.visN || 150;
    // dagsverdier (f.eks. 200-dagerslinja) på uke- og månedsgraf: verdien fra siste dag i hvert lys
    const fromDaily = (DB, arr) => { const out = new Array(B.length).fill(null); let j = 0; for (let i = 0; i < B.length; i++) { const end = i + 1 < B.length ? B[i + 1].t : Infinity; while (j + 1 < DB.length && DB[j + 1].t < end) j++; if (DB[j] && DB[j].t < end && DB[j].t >= B[i].t) out[i] = arr[j]; } return out; };
    const big = tf === '1w' || tf === '1M';
    if (full || C.k !== k) { const p = isMetal(T.sym) ? 2 : prec(B[B.length - 1].c); C.S.candle.applyOptions({ priceFormat: { type: 'price', precision: p, minMove: Math.pow(10, -p) } }); C.ch.applyOptions({ timeScale: { timeVisible: MS[tf] < MS['1d'] } }); }
    C.byT = new Map(B.map(b => [ts(b.t), b]));
    C.fut = futTimes(B, FUT); const CB = T.ctype === 'ha' ? heikin(B) : B; C.S.candle.setData(CB.map(b => ({ time: ts(b.t), open: b.o, high: b.h, low: b.l, close: b.c })).concat(C.fut.map(time => ({ time })))); chartType(B);
    C.S.vol.setData(T.ind.vol ? B.map(b => ({ time: ts(b.t), value: b.qv, color: (b.c >= b.o ? up : dn) + '40' })) : []);
    // 200-dagerslinja: regnes alltid på dagslukk. På dagsgraf som linje, på ukegraf der dagsdata finnes, ellers som vannrett strek.
    const D = T.kl[key(T.sym, '1d')], tr = trend(T.sym); C.lines.forEach(l => C.S.candle.removePriceLine(l)); C.lines = [];
    const pl = (p, color, title, style = 2, w = 2) => { if (p == null || !isFinite(p)) return; C.lines.push(C.S.candle.createPriceLine({ price: p, color, lineWidth: w, lineStyle: style, axisLabelVisible: true, title })); };
    if (!T.ind.e200) C.S.e200.setData([]);
    else if (tf === '1d') C.S.e200.setData(line(B, RG.ema(cl, 200)));
    else if (big && D && D.B) C.S.e200.setData(line(B, fromDaily(D.B, RG.ema(D.B.map(b => b.c), 200))));
    else { C.S.e200.setData([]); if (tr && T.ind.e200) pl(tr.e200, css('--orange'), '200-dagerslinja', 0, 2); }
    const isD = tf === '1d'; C.S.e50.setData(T.ind.e50 && isD ? line(B, RG.ema(cl, 50)) : []); C.S.e20.setData(T.ind.e20 && isD ? line(B, RG.ema(cl, 20)) : []);
    // 50-ukers og 300-dagers: linjer på dags- og ukegraf, vannrette streker ellers
    { const W2 = w200of(T.sym); if (T.ind.w200 && isD && W2) C.S.w200.setData(B.map(b => { const v = W2.at(b.t); return v == null ? { time: ts(b.t) } : { time: ts(b.t), value: v }; }));
      else if (T.ind.w200 && tf === '1w') C.S.w200.setData(line(B, RG.sma(cl, 200)));
      else { C.S.w200.setData([]); if (T.ind.w200 && W2 && W2.now) pl(W2.now, '#d6336c', '200-ukerslinja', 0, 2); }
      // grunnlag for 200W-sonene (tegnes i placeZones): én verdi per lys der 200W er kjent
      const WS = tf === '1w' ? RG.sma(cl, 200) : W2 ? B.map(b => W2.at(b.t)) : null; C.w2 = WS ? B.map((b, i) => WS[i] == null ? null : { t: b.t, w: WS[i] }).filter(Boolean) : []; C.w2now = W2 && W2.now; C.tfMs = MS[tf]; }
    if (T.ind.w50 && isD) C.S.w50.setData(line(B, w50daily(B))); else if (T.ind.w50 && tf === '1w') C.S.w50.setData(line(B, RG.sma(cl, 50))); else { C.S.w50.setData([]); if (T.ind.w50 && tr && tr.w50) pl(tr.w50, css('--fg'), '50-ukerslinja', 2, 1); }
    // realisert pris (Coin Metrics via cycle.json, én verdi per dag): verdien for siste dag i hvert lys, bare for BTC
    { const R = T.ind.rp && T.sym === 'BTC' ? rpRows() : null; if (!R) C.S.rp.setData([]);
      else { let j = 0; const out = B.map((b, i) => { const end = Math.floor(Math.min(i + 1 < B.length ? B[i + 1].t - 1 : Date.now(), Date.now()) / 864e5); while (j + 1 < R.length && R[j + 1][0] <= end) j++; return R[j][0] <= end && R[j][0] >= Math.floor(b.t / 864e5) - 8 ? { time: ts(b.t), value: R[j][4] } : { time: ts(b.t) }; }); C.S.rp.setData(out); } }
    if (T.ind.s300 && isD) C.S.s300.setData(line(B, RG.sma(cl, 300)));
    else if (T.ind.s300 && big && D && D.B) C.S.s300.setData(line(B, fromDaily(D.B, RG.sma(D.B.map(b => b.c), 300))));
    else { C.S.s300.setData([]); if (T.ind.s300 && tr && tr.s300) pl(tr.s300, css('--orange'), '300-dagerslinja', 1, 1); }
    if (!isD && !big && tr && T.ind.e50) pl(tr.e50, css('--blue'), '50-dagerslinja', 0, 1);
    C.S.vwap.setData(T.ind.vwap && MS[tf] < MS['1d'] ? line(B, RG.vwap(B)) : []);
    const bb = T.ind.bb ? RG.boll(cl) : null; C.S.bbU.setData(bb ? line(B, bb.up) : []); C.S.bbL.setData(bb ? line(B, bb.lo) : []);
    // støtte/motstand som soner, regnet på tidsrammen som vises (bare lukkede candles)
    const e = closedEnd(B), A = RG.atr(B.slice(0, e + 1))[e] || B[e].c * 0.02, pxNow = B[B.length - 1].c; C.zones = [];
    if (T.ind.lv && e > 30) { const SR = srLevels(B, e, pxNow, tf), half = Math.max(0.25 * A, pxNow * 0.003), below = SR.sup, above = SR.res;
      below.forEach((l, i) => { C.zones.push({ lo: l.p - half, hi: l.p + half, p: l.p, kind: 'up', short: `Støtte ${i + 1}`, label: `Støtte ${i + 1}` }); C.lines.push(C.S.candle.createPriceLine({ price: l.p, color: up, lineWidth: 1, lineVisible: false, axisLabelVisible: true, title: '' })); });
      above.forEach((l, i) => { C.zones.push({ lo: l.p - half, hi: l.p + half, p: l.p, kind: 'down', short: `Motstand ${i + 1}`, label: `Motstand ${i + 1}` }); C.lines.push(C.S.candle.createPriceLine({ price: l.p, color: dn, lineWidth: 1, lineVisible: false, axisLabelVisible: true, title: '' })); }); }
    // trendlinjer
    const TLv = T.ind.tl && e > 40 ? RG.trendlines(B, e, { look: Math.min(250, Math.max(show, 120)), k: big ? 3 : 4 }) : { up: null, down: null }; C.tl = TLv;
    const tlData = x => x ? x.pts.map(p => ({ time: ts(p.t), value: p.v })) : [];
    C.S.tlUp.setData(tlData(TLv.up)); C.S.tlDn.setData(tlData(TLv.down));
    const inc = [...C.zones.filter(z => z.kind === 'up').slice(0, 2), ...C.zones.filter(z => z.kind === 'down').slice(0, 2)];
    C.S.candle.applyOptions({ autoscaleInfoProvider: orig => { const r = orig(); if (!r || !r.priceRange || !inc.length) return r;
      return { priceRange: { minValue: Math.min(r.priceRange.minValue, ...inc.map(z => z.lo)), maxValue: Math.max(r.priceRange.maxValue, ...inc.map(z => z.hi)) }, margins: r.margins }; } });
    requestAnimationFrame(placeZones);
    // ekstra panel
    const sub = document.getElementById('tm-sub'); sub.hidden = T.sub === 'none'; (C.osc || []).forEach(l => C.S.o1.removePriceLine(l)); C.osc = [];
    const oscL = lv => { C.osc = lv.map(v => C.S.o1.createPriceLine({ price: v, color: css('--axis'), lineWidth: 1, lineStyle: 2, axisLabelVisible: false })); };
    if (T.sub === 'rsi') { C.S.o1.setData(line(B, RG.rsi(cl))); C.S.o2.setData([]); C.S.oh.setData(B.map(b => ({ time: ts(b.t) }))); oscL([70, 30]); }
    else if (T.sub === 'macd') { const M = RG.macd(cl); C.S.o1.setData(line(B, M.macd)); C.S.o2.setData(line(B, M.signal)); C.S.oh.setData(B.map((b, i) => M.hist[i] == null ? { time: ts(b.t) } : { time: ts(b.t), value: M.hist[i], color: (M.hist[i] >= 0 ? up : dn) + '99' })); oscL([0]); }
    else if (T.sub === 'atr') { const A = RG.atr(B); C.S.o1.setData(line(B, A.map((v, i) => v == null ? null : v / B[i].c * 100))); C.S.o2.setData([]); C.S.oh.setData(B.map(b => ({ time: ts(b.t) }))); }
    else { C.S.o1.setData([]); C.S.o2.setData([]); C.S.oh.setData([]); }
    C.S.candle.setMarkers(T.ind.mk ? markers(B) : []);
    C.val = {}; for (const kk of ['e200', 'rp', 's300', 'e50', 'e20', 'w200', 'w50', 'vwap', 'bbU', 'bbL']) { try { C.val[kk] = new Map(C.S[kk].data().filter(d => d.value != null).map(d => [d.time, d.value])); } catch (x) { /* ingen data */ } }
    const first = C.k !== k; C.k = k; C.B = B; userInd(B); if (first) applyView(); hover(B[B.length - 1], true); if (C.D) C.D.render(); rpanel();
  }
  function placeZones() { const C = T.chart; if (!C || !C.layer) return; const w = C.ch.timeScale().width();
    C.layer.replaceChildren(...overlays(C, w), ...C.zones.map(z => { const y1 = C.S.candle.priceToCoordinate(z.hi), y2 = C.S.candle.priceToCoordinate(z.lo); if (y1 == null || y2 == null) return null;
      const d = el('div', 'zone ' + z.kind); d.style.top = Math.min(y1, y2) + 'px'; d.style.height = Math.max(3, Math.abs(y2 - y1)) + 'px'; d.style.width = w + 'px'; d.append(el('span', null, w < 520 ? z.short : z.label)); return d; }).filter(Boolean)); }
  // 200W-soner (som Bullmania «200W MA Valuation Zones»: 0,75 / 1 / 1,25 / 1,5 / 1,75 × 200-ukers snitt) og Bitcoin-halveringer ±540 dager.
  // Tegnes som SVG i samme lag som støtte/motstand, med koordinater fra grafen, og tegnes på nytt ved zoom/scroll.
  const W2Z = [[0, 0.75, '#a855f7', 'Fire sale'], [0.75, 1, '#3b82f6', 'Very cheap'], [1, 1.25, '#22c55e', 'Cheap'], [1.25, 1.5, '#eab308', 'Fair value'], [1.5, 1.75, '#f97316', 'Expensive'], [1.75, 1e3, '#ef4444', 'Very expensive']];
  const HALV = [['2012-11-28', false], ['2016-07-09', false], ['2020-05-11', false], ['2024-04-20', false], ['2028-04-15', true]];
  function overlays(C, w) {
    const B = C.B; if (!B || !B.length || isMetal(T.sym) || (!T.ind.w200z && !T.ind.halv)) return []; // halvering og 200W-soner er Bitcoin-modeller
    const NS = 'http://www.w3.org/2000/svg', H = C.ch.timeScale().height ? C.layer.clientHeight - C.ch.timeScale().height() : C.layer.clientHeight - 28;
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', w); svg.setAttribute('height', Math.max(0, H)); svg.style.position = 'absolute'; svg.style.left = '0'; svg.style.top = '0';
    const mk = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); svg.append(e); return e; };
    const yOf = p => { const y = C.S.candle.priceToCoordinate(p); return y == null ? null : Math.max(-5, Math.min(H + 5, y)); };
    const step = C.tfMs || 864e5, n = B.length, idxOf = new Map(B.map((b, i) => [b.t, i]));
    const xOf = t => { let i = idxOf.get(t); if (i == null) { if (t > B[n - 1].t) i = n - 1 + (t - B[n - 1].t) / step; else if (t < B[0].t) i = (t - B[0].t) / step; else { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (B[m].t <= t) lo = m; else hi = m; } i = lo + (t - B[lo].t) / (B[hi].t - B[lo].t); } }
      const ts2 = C.ch.timeScale(), f = Math.floor(i), x0 = ts2.logicalToCoordinate(f); if (i === f || x0 == null) return x0; const x1 = ts2.logicalToCoordinate(f + 1); return x1 == null ? x0 : x0 + (x1 - x0) * (i - f); };
    if (T.ind.w200z && C.w2 && C.w2.length > 1) {
      const pts = C.w2.map(d => ({ x: xOf(d.t), w: d.w })).filter(d => d.x != null && d.x > -50 && d.x < w + 50);
      if (pts.length > 1) {
        W2Z.forEach(([a, b, col]) => { const top = pts.map(d => `${d.x.toFixed(1)},${yOf(d.w * b).toFixed(1)}`), bot = pts.slice().reverse().map(d => `${d.x.toFixed(1)},${yOf(d.w * a).toFixed(1)}`);
          if (top.some(v => v.includes('null')) || bot.some(v => v.includes('null'))) return; mk('polygon', { points: top.concat(bot).join(' '), fill: col, 'fill-opacity': 0.12 }); });
        [0.75, 1.25, 1.5, 1.75].forEach(f => mk('polyline', { points: pts.map(d => `${d.x.toFixed(1)},${yOf(d.w * f).toFixed(1)}`).join(' '), fill: 'none', stroke: css('--axis'), 'stroke-opacity': 0.45, 'stroke-width': 1 }));
        const lw = pts[pts.length - 1].w;
        W2Z.forEach(([a, b, col, lab]) => { const y0 = yOf(lw * a), y1 = yOf(lw * b); if (y0 == null || y1 == null || y0 - y1 < 14) return; const t = mk('text', { x: w - 8, y: (y0 + y1) / 2, dy: '0.35em', 'text-anchor': 'end', fill: col, 'font-size': 11, 'font-weight': 600 }); t.textContent = lab; });
      } }
    if (T.ind.halv) {
      const D = T.kl[key('BTC', '1d')], DB = D && D.B, dIx = DB ? new Map(DB.map((b, i) => [b.t, i])) : null, lastT = B[n - 1].t, gold = '#a16207';
      HALV.forEach(([ds, est]) => { const th = Date.parse(ds + 'T00:00:00Z'), a = th - 540 * 864e5, b2 = th + 540 * 864e5;
        const xa = xOf(a), xh = xOf(th), xb = xOf(b2); if (xa == null || xh == null || xb == null || xb < 0 || xa > w) return;
        const cl = x => Math.max(0, Math.min(w, x));
        if (cl(xh) > cl(xa)) mk('rect', { x: cl(xa), y: 0, width: cl(xh) - cl(xa), height: H, fill: css('--axis'), 'fill-opacity': 0.08 });
        if (cl(xb) > cl(xh)) mk('rect', { x: cl(xh), y: 0, width: cl(xb) - cl(xh), height: H, fill: '#eab308', 'fill-opacity': 0.09 });
        [[xa, '−540 d'], [xb, '+540 d']].forEach(([x, lab]) => { if (x < 0 || x > w) return; mk('line', { x1: x, x2: x, y1: 0, y2: H, stroke: gold, 'stroke-opacity': 0.4, 'stroke-width': 1 }); const t = mk('text', { x: x + 3, y: H - 6, fill: gold, 'font-size': 10 }); t.textContent = lab; });
        if (xh >= 0 && xh <= w) { mk('line', { x1: xh, x2: xh, y1: 0, y2: H, stroke: gold, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' });
          let txt = `Halvering ${ds.split('-').reverse().join('.')}${est ? ' (anslag)' : ''}`;
          if (!est && DB) { const ih = dIx.get(th); if (ih != null) { const j = Math.min(DB.length - 1, ih + 540), r = (DB[j].c / DB[ih].c - 1) * 100; txt += ` · BTC ${j - ih < 540 ? 'hittil' : '+540 d'}: ${r >= 0 ? '+' : '−'}${Math.abs(r).toFixed(0)} %`; } }
          if (est && th > lastT) txt += ` – ${Math.round((th - Date.now()) / 864e5)} d igjen`;
          const t = mk('text', { x: xh + 4, y: 14, fill: gold, 'font-size': 11, 'font-weight': 600 }); t.textContent = txt; }
        else if (est && th > lastT && xa <= w) { const t = mk('text', { x: w - 8, y: 30, 'text-anchor': 'end', fill: gold, 'font-size': 11, 'font-weight': 600 }); t.textContent = `Neste halvering ca. april 2028 – ${Math.round((th - Date.now()) / 864e5)} d igjen`; }
      }); }
    return [svg];
  }
  function markers(B) { const s = RG.biasSeries(B, closedEnd(B)), out = []; let prev = null;
    for (const x of s) { if (x.b !== prev && prev != null && x.b !== 'neutral') out.push({ time: ts(x.t), position: x.b === 'long' ? 'belowBar' : 'aboveBar', color: x.b === 'long' ? css('--up') : css('--down'), shape: x.b === 'long' ? 'arrowUp' : 'arrowDown', text: '' }); prev = x.b; }
    return out; }
  function status() {
    const box = document.getElementById('tm-status'); const tf = T.tf, c = T.kl[key(T.sym, tf)]; if (!box || !c) return;
    if (!c.B) { box.className = 'down small'; box.textContent = c.err ? `Kursdata er ikke tilgjengelig akkurat nå (${isMetal(T.sym) ? 'metalldata mangler' : 'Binance svarte ikke'}). Prøver igjen automatisk.` : 'Henter kurser …'; return; }
    const late = Date.now() - c.at > 5 * 6e4, gaps = RG.gaps(c.B, MS[tf] * (tf === '1M' ? 1.1 : 1));
    let t = `${hm(c.at)} (norsk tid)`;
    if (c.err) t += ` · ⚠ siste oppdatering feilet`; else if (late) t += ' · ⚠ kan være forsinket';
    if (gaps.length) t += ` · ⚠ ${gaps.length} hull i dataene`;
    box.className = (c.err || late || gaps.length ? 'warn' : 'muted') + ' small'; box.textContent = t;
  }

  // ---------------------------------------------------------------- forklaring i klartekst (kort)
  function point(icon, iconCls, title, text) { const d = el('div', 'pt'), i = el('span', 'ic ' + (iconCls || ''), icon), s = el('div', 'stack'); s.style.gap = '2px'; s.append(el('b', null, title), el('span', null, text)); d.append(i, s); return d; }
  const goTab = (a, tab, extra) => { a.href = '#tab=' + tab; a.addEventListener('click', e => { e.preventDefault(); dash.setParams(Object.assign({ tab }, extra || {})); window.scrollTo({ top: 0 }); }); return a; };
  function drawExplain() {
    const box = document.getElementById('tm-explain'); if (!box || !T.sym) return; const n = names()[T.sym] || T.sym, t = trend(T.sym), H = hist();
    document.getElementById('tm-ex-title').textContent = `Hva betyr dette for ${n}?`;
    if (!t) { box.replaceChildren(el('p', 'muted', T.kl[key(T.sym, '1d')] && T.kl[key(T.sym, '1d')].err ? 'Kursdata er ikke tilgjengelig akkurat nå.' : 'Henter …')); return; }
    const out = [], days = t.side === 1 ? '1 dag' : `${t.side} dager`;
    out.push(point(t.above ? '▲' : '▼', t.above ? 'up' : 'down', (t.above ? 'Opptrend' : 'Nedtrend') + (t.near ? ' – helt nær trendlinja' : ''),
      `${pa(t.d200)} ${t.above ? 'over' : 'under'} 200-dagerslinja (${price(t.e200)}) i ${days}. Et dagslukk på den andre siden snur trenden.`));
    if (t.ath) out.push(point('↧', '', t.dd > -0.005 ? 'På rekordnivå' : `${pa(t.dd)} under rekorden`, t.dd > -0.005 ? 'Høyeste kurs noen gang.' : `Rekord ${price(t.ath)} (${my(t.athT)}). Siste uke ${pct(t.r7)}, siste måned ${pct(t.r30)}.`));
    const mc = window.MACRO && MACRO.summary();
    if (mc) { const b = mc.btc90, tot = mc.counts.gronn + mc.counts.gul + mc.counts.rod, pt = point('M', mc.cls, `Makro: ${mc.label.toLowerCase()}`, `${mc.counts.gronn} av ${tot} drivere grønne.${b && b.n ? ` Lignende uker før: ${pct0(b.q50)} etter 3 mnd (median). ` : ' '}`);
      pt.lastChild.lastChild.append(goTab(el('a', null, 'Makrobildet'), 'makro')); out.push(pt); }
    const h = H && H.coins && H.coins[T.sym] && H.coins[T.sym].hz[90], r = h && h.range;
    if (r) { const pt = point('?', '', 'Neste 3 måneder', `Trolig ${price(t.px * (1 + r.lo))} – ${price(t.px * (1 + r.hi))}${r.cover && r.cover.n ? ` (stemt ${nf(r.cover.cover * 10, { maximumFractionDigits: 0 })} av 10 ganger før)` : ''}. Retningen kan ingen spå. `);
      pt.lastChild.lastChild.append(goTab(el('a', null, 'Scenarioer'), 'historikk', { coin: T.sym })); out.push(pt); }
    out.push(el('p', 'muted small', 'Ikke kjøps- eller salgsråd.'));
    box.replaceChildren(...out);
  }

  // ---------------------------------------------------------------- viktige nivåer: kompakt liste under grafen, kort forklaring når man trykker
  function drawLevels() {
    const box = document.getElementById('tm-levels'); if (!box || !T.sym) return; const n = names()[T.sym] || T.sym, t = trend(T.sym);
    document.getElementById('tm-lv-title').textContent = `Viktige nivåer for ${n}`;
    if (!t) { box.replaceChildren(el('p', 'muted', 'Henter …')); return; }
    const md = window.MACRO && MACRO.data(), ML = md && md.lines && md.lines[T.sym], px = t.px, items = [];
    const near = (a, b) => a && b && Math.abs(a / b - 1) < 0.015, dist = p => (p > px ? '+' : '−') + nf(Math.abs(p / px - 1) * 100, { maximumFractionDigits: Math.abs(p / px - 1) < 0.1 ? 1 : 0 }) + ' %';
    const lines = [['e200', t.e200, '200-dagerslinja', 'Hovedtrenden: over = opptrend, under = nedtrend.'], ['s300', t.s300, '300-dagerslinja', 'Tregere trendlinje – ofte siste støtte i et oksemarked.'],
      ['w200', t.w200, '200-ukerslinja', 'Historisk gulv i bjørnemarkeder (bunner fra rett under til ca. 35 % under).'], ['w50', t.w50, '50-ukerslinja', 'Skillet mellom bjørne- og oksemarked. Ukelukket teller.']];
    const histTxt = k => { const x = ML && ML.tests && ML.tests[k]; if (!x || !x.n) return ''; return ` Holdt ${x.held} av ${x.n} tester ovenfra${x.med90held != null ? `; ${pct0(x.med90held)} etter 3 mnd når den holdt` : ''}${x.med90fail != null ? `, ${pct0(x.med90fail)} når den brøt` : ''}.`; };
    for (const [k, p, nm, why] of lines) if (p) items.push({ p, kind: nm, cls: 'ma', n: null, text: why + histTxt(k) });
    const conf = p => { const c = lines.filter(([, q]) => near(p, q)).map(([, , nm]) => nm); return c.length ? ` Sammenfaller med ${c.join(' og ')}.` : ''; };
    t.sr.res.forEach((l, i) => { const nx = t.sr.res[i + 1]; items.push({ p: l.p, kind: `Motstand ${i + 1}`, cls: 'down', n: l.n, text: `Snudd ned her ${l.n === 1 ? 'én gang' : l.n + ' ganger'}${l.last ? `, sist ${my(l.last)}` : ''}.${conf(l.p)}${nx ? ` Neste ved brudd: ${price(nx.p)}.` : ''}` }); });
    t.sr.sup.forEach((l, i) => { const nx = t.sr.sup[i + 1]; items.push({ p: l.p, kind: `Støtte ${i + 1}`, cls: 'up', n: l.n, text: `Snudd opp her ${l.n === 1 ? 'én gang' : l.n + ' ganger'}${l.last ? `, sist ${my(l.last)}` : ''}.${conf(l.p)}${nx ? ` Neste ved brudd: ${price(nx.p)}.` : ''}` }); });
    const tl = t.tl || {};
    if (tl.up && tl.up.now) items.push({ p: tl.up.now, kind: 'Stigende trendlinje', cls: 'up', n: tl.up.touches, text: 'Gjennom stigende bunner. Dagslukk under = faresignal.' });
    if (tl.down && tl.down.now) items.push({ p: tl.down.now, kind: 'Fallende trendlinje', cls: 'down', n: tl.down.touches, text: 'Gjennom fallende topper. Dagslukk over kan bety at nedgangen er brutt.' });
    if (t.ath && t.ath / px < 1.8 && t.dd < -0.005) items.push({ p: t.ath, kind: 'Rekorden', cls: 'ma', n: null, text: `Høyeste dagslukk (${my(t.athT)}). Over den finnes ingen tidligere selgere.` });
    const above = items.filter(x => x.p >= px).sort((a, b) => b.p - a.p), below = items.filter(x => x.p < px).sort((a, b) => b.p - a.p);
    const C = T.chart; let tmp = null; const showLine = (p, col) => { if (!C) return; if (tmp) { C.S.candle.removePriceLine(tmp); tmp = null; } if (p != null) tmp = C.S.candle.createPriceLine({ price: p, color: col, lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title: '' }); };
    const row = x => { const d = el('details', 'lv'), s2 = el('summary'), dot = el('span', 'dot ' + (x.cls === 'ma' ? '' : x.cls)), str = el('span', 'str');
      if (x.n != null) str.append(...[1, 2, 3].map(k => el('i', k <= Math.min(3, x.n) ? 'on' : ''))); else str.append(el('span', 'tag', x.kind === 'Rekorden' ? 'topp' : 'snitt'));
      s2.append(dot, el('span', 'nm', x.kind), el('span', 'p', price(x.p)), el('span', 'ds ' + (x.p > px ? 'down' : 'up'), dist(x.p)), str); d.append(s2, el('p', 'small', x.text));
      s2.addEventListener('mouseenter', () => showLine(x.p, x.cls === 'up' ? css('--up') : x.cls === 'down' ? css('--down') : css('--blue'))); s2.addEventListener('mouseleave', () => showLine(null)); return d; };
    const now = el('div', 'lv now'); now.append(el('span', 'dot'), el('span', 'nm', 'Kursen nå'), el('span', 'p', price(px)), el('span', 'ds'), el('span', 'str'));
    box.replaceChildren(...above.map(row), now, ...below.map(row));
  }

  // ---------------------------------------------------------------- verktøylinje over grafen og periodelinje under (som i TradingView)
  const btn = (txt, on, fn, title, c2) => { const b = el('button', 'tb' + (c2 ? ' ' + c2 : ''), txt); b.type = 'button'; if (on != null) b.setAttribute('aria-pressed', on ? 'true' : 'false'); if (title) b.title = title; b.addEventListener('click', fn); return b; };
  function setTf(tf) { if (tf === T.tf) return; const C = T.chart; let from = null;
    if (C && C.B) { const r = C.ch.timeScale().getVisibleLogicalRange(); if (r) { const i = Math.max(0, Math.min(C.B.length - 1, Math.round(r.from))); from = C.B[i].t; } }
    const bars = from != null ? (Date.now() - from) / MS[tf] : 0; T.tf = tf; T.rng = null; T.view = bars >= 20 && bars <= 1500 ? { from } : { bars: 150 }; save(); controls(); drawDetail(true); }
  function setRng(r) { T.rng = r; const [ms, def] = RNG[r], need = ms / MS[T.tf]; if (r === 'Alt' ? MS[T.tf] < MS['1d'] : need > 1500 || need < 20) T.tf = def;
    T.view = { from: r === 'Alt' ? 0 : Date.now() - ms }; save(); controls(); if (T.chart && T.kl[key(T.sym, T.tf)] && T.chart.k === key(T.sym, T.tf)) applyView(); else drawDetail(true); }
  function indMenu() {
    const dd = el('div', 'dd'), b = btn('Indikatorer ▾', null, () => { p.hidden = !p.hidden; if (!p.hidden) { const r = b.getBoundingClientRect(); p.style.left = r.left + 330 > window.innerWidth ? 'auto' : '0'; p.style.right = r.left + 330 > window.innerWidth ? '0' : 'auto'; } }, 'Linjer og indikatorer i grafen');
    const p = el('div', 'ddp'); p.hidden = true; b.setAttribute('aria-haspopup', 'true');
    const ch = el('div', 'ddl'); Object.entries(IND_ALL).forEach(([k, [l]]) => { const lb = el('label'), i = el('input'); i.type = 'checkbox'; i.checked = !!T.ind[k]; i.addEventListener('change', () => { T.ind[k] = i.checked; save(); paint(); }); lb.append(i, document.createTextNode(' ' + l)); ch.append(lb); });
    const sb = el('div', 'seg sm'); [['none', 'Ingen'], ['rsi', 'RSI'], ['macd', 'MACD'], ['atr', 'ATR %']].forEach(([k, l]) => { const x = el('button', null, l); x.type = 'button'; x.setAttribute('aria-pressed', k === T.sub ? 'true' : 'false'); x.addEventListener('click', () => { T.sub = k; save(); sb.querySelectorAll('button').forEach(y => y.setAttribute('aria-pressed', y === x ? 'true' : 'false')); paint(); }); sb.append(x); });
    p.append(el('b', 'small', 'Vis i grafen'), ch, el('b', 'small', 'Panel under grafen'), sb);
    document.addEventListener('pointerdown', e => { if (!p.hidden && !dd.contains(e.target)) p.hidden = true; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') p.hidden = true; });
    dd.append(b, p); return dd;
  }
  const sep = () => el('span', 'tsep');
  function fullscreen() { const card = document.getElementById('tm-detail'); if (document.fullscreenElement) document.exitFullscreen(); else if (card.requestFullscreen) card.requestFullscreen().catch(() => card.classList.toggle('fs')); else card.classList.toggle('fs'); }
  function scaleMode(m) { if (m === 'log') { T.log = !T.log; if (T.log) T.pctm = false; } if (m === 'pct') { T.pctm = !T.pctm; if (T.pctm) T.log = false; } save(); if (T.chart) T.chart.ch.priceScale('right').applyOptions({ mode: T.pctm ? 2 : T.log ? 1 : 0 }); controls(); }
  function controls() {
    const bar = document.getElementById('tm-tools'); if (!bar) return;
    const g1 = el('div', 'tgroup'); g1.setAttribute('role', 'group'); g1.setAttribute('aria-label', 'Tidsramme for hvert lys');
    Object.entries(TFL).forEach(([k, [s2, l]]) => g1.append(btn(s2, k === T.tf, () => setTf(k), `Hvert lys = ${l}`)));
    const sym = btn('', null, openSym, 'Søk etter symbol', 'symb'); sym.innerHTML = `<svg viewBox="0 0 20 20" width="15" height="15"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12.5 12.5L17 17" stroke="currentColor" stroke-width="1.5"/></svg><b>${isMetal(T.sym) ? { GOLD: 'XAUUSD', SILVER: 'XAGUSD' }[T.sym] : (T.sym || '') + 'USDT'}</b>`;
    const ct = ctMenu(), ib = btn('', null, openInd, 'Indikatorer, mål og strategier ( / )', 'indb'); ib.innerHTML = '<i class="fx">ƒx</i> Indikatorer';
    const fs = btn('⛶', null, fullscreen, 'Fullskjerm', 'fsb');
    bar.replaceChildren(sym, sep(), g1, sep(), ct, sep(), ib, el('span', 'grow'), fs);
    const dr = document.getElementById('tm-draw'); if (dr && T.chart && T.chart.D && !dr.childElementCount) dr.append(T.chart.D.toolbar(true));
    const rb = document.getElementById('tm-range'); if (!rb) return; const g2 = el('div', 'tgroup'); g2.setAttribute('role', 'group'); g2.setAttribute('aria-label', 'Periode');
    Object.keys(RNG).forEach(r => g2.append(btn(r, r === T.rng, () => setRng(r), r === 'Alt' ? 'Hele historikken' : `Vis siste ${r}`)));
    const auto = T.chart ? T.chart.ch.priceScale('right').options().autoScale : true;
    const g3 = el('div', 'tgroup'); g3.append(btn('%', T.pctm, () => scaleMode('pct'), 'Prosentskala: endring fra første synlige lys'), btn('log', T.log, () => scaleMode('log'), 'Loggskala: like store prosentbevegelser er like høye'),
      btn('auto', auto, () => { if (T.chart) { T.chart.ch.priceScale('right').applyOptions({ autoScale: true }); controls(); } }, 'Automatisk prisskala (tilpass høyden)'),
      btn('⤢', null, () => { if (T.chart) { T.chart.ch.priceScale('right').applyOptions({ autoScale: true }); T.view = T.rng ? { from: T.rng === 'Alt' ? 0 : Date.now() - RNG[T.rng][0] } : { bars: 150 }; applyView(); controls(); } }, 'Tilbakestill utsnittet'));
    rb.replaceChildren(g2, sep(), g3);
  }

  // ---------------------------------------------------------------- diagramtype (lys, hule lys, Heikin Ashi, søyler, linje, område)
  const CT = { candles: 'Lys', hollow: 'Hule lys', ha: 'Heikin Ashi', bars: 'Søyler', line: 'Linje', area: 'Område' };
  const CTI = { candles: '<path d="M6 3v14M14 5v12" stroke="currentColor" stroke-width="1.3"/><rect x="4" y="6" width="4" height="7" fill="currentColor"/><rect x="12" y="8" width="4" height="5" fill="none" stroke="currentColor" stroke-width="1.3"/>',
    hollow: '<path d="M6 3v14M14 5v12" stroke="currentColor" stroke-width="1.3"/><rect x="4" y="6" width="4" height="7" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="12" y="8" width="4" height="5" fill="none" stroke="currentColor" stroke-width="1.3"/>',
    ha: '<path d="M6 3v14M14 5v12" stroke="currentColor" stroke-width="1.3"/><rect x="4" y="5" width="4" height="9" fill="currentColor"/><rect x="12" y="7" width="4" height="7" fill="currentColor" opacity=".5"/>', bars: '<path d="M6 3v14M3 6h3M6 14h3M14 5v12M11 13h3M14 8h3" stroke="currentColor" stroke-width="1.4" fill="none"/>',
    line: '<path d="M2 14l5-5 4 3 7-8" stroke="currentColor" stroke-width="1.5" fill="none"/>', area: '<path d="M2 14l5-5 4 3 7-8v13H2z" fill="currentColor" opacity=".35"/><path d="M2 14l5-5 4 3 7-8" stroke="currentColor" stroke-width="1.5" fill="none"/>' };
  function heikin(B) { const o = []; for (let i = 0; i < B.length; i++) { const b = B[i], hc = (b.o + b.h + b.l + b.c) / 4, ho = i ? (o[i - 1].o + o[i - 1].c) / 2 : (b.o + b.c) / 2; o.push({ t: b.t, o: ho, h: Math.max(b.h, ho, hc), l: Math.min(b.l, ho, hc), c: hc }); } return o; }
  function chartType(B) { const C = T.chart, up = css('--up'), dn = css('--down'), clr = 'rgba(0,0,0,0)', t = T.ctype, hid = t === 'bars' || t === 'line' || t === 'area';
    C.S.candle.applyOptions(hid ? { upColor: clr, downColor: clr, wickUpColor: clr, wickDownColor: clr, borderVisible: false } : t === 'hollow' ? { upColor: clr, downColor: dn, borderVisible: true, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn } : { upColor: up, downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: false });
    if (C.alt && C.alt.t !== t) { C.ch.removeSeries(C.alt.s); C.alt = null; }
    if (!hid) return; if (!C.alt) C.alt = { t, s: t === 'bars' ? C.ch.addBarSeries({ upColor: up, downColor: dn, thinBars: false, priceLineVisible: false, lastValueVisible: false }) : t === 'line' ? C.ch.addLineSeries({ color: css('--blue'), lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }) : C.ch.addAreaSeries({ lineColor: css('--blue'), topColor: 'rgba(76,141,255,.28)', bottomColor: 'rgba(76,141,255,0)', lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }) };
    C.alt.s.setData(t === 'bars' ? B.map(b => ({ time: ts(b.t), open: b.o, high: b.h, low: b.l, close: b.c })) : B.map(b => ({ time: ts(b.t), value: b.c }))); }
  function ctMenu() { const dd = el('div', 'dd'), b = btn('', null, () => { p.hidden = !p.hidden; }, `Diagramtype: ${CT[T.ctype]}`); b.innerHTML = `<svg viewBox="0 0 20 20" width="18" height="18">${CTI[T.ctype]}</svg>`;
    const p = el('div', 'ddp ctp'); p.hidden = true; Object.entries(CT).forEach(([k, l]) => { const x = btn('', k === T.ctype, () => { T.ctype = k; save(); p.hidden = true; paint(); controls(); }, l); x.innerHTML = `<svg viewBox="0 0 20 20" width="18" height="18">${CTI[k]}</svg><span>${l}</span>`; p.append(x); });
    document.addEventListener('pointerdown', e => { if (!p.hidden && !dd.contains(e.target)) p.hidden = true; }); dd.append(b, p); return dd; }

  // ---------------------------------------------------------------- brukerindikatorer: overlegg i grafen og egne paneler under (synkronisert tid og krysshår)
  const FUT = 400; // tomme lys fram i tid: gir dato i krysshåret helt ut til høyre, og plass til Ichimoku-skyen
  function futTimes(B, n) { const out = [], L = B[B.length - 1].t; for (let k = 1; k <= n; k++) { let t; if (T.tf === '1M') { const d = new Date(L); t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1); } else t = L + k * MS[T.tf]; out.push(ts(t)); } return out; }
  const uid = () => Math.random().toString(36).slice(2, 8);
  function addInd(id) { const d = IND.byId[id]; if (!d) return; T.uind.push({ u: uid(), id, p: IND.defaults(d) }); save(); paint(); }
  function remInd(u) { T.uind = T.uind.filter(x => x.u !== u); save(); paint(); }
  function lineData(B, Ln, fut, map) { const n = B.length, sh = Ln.shift || 0, out = []; for (let i = 0; i < n; i++) { const j = i + sh, time = j < n ? ts(B[j].t) : fut[j - n]; if (time == null) continue; const v = Ln.v[i];
      if (v == null || !isFinite(v)) { out.push({ time }); continue; } map.set(time, v); const o = { time, value: v }; if (Ln.cols && Ln.cols[i]) o.color = Ln.cols[i]; out.push(o); } return out; }
  function mkSeries(chart, Ln, u, k, pane) { const c = (u.c && u.c[k]) || Ln.c, base = { priceLineVisible: false, lastValueVisible: !!pane, crosshairMarkerVisible: false };
    if (Ln.kind === 'hist') return chart.addHistogramSeries(Object.assign(base, { color: c }));
    if (Ln.kind === 'dots') return chart.addLineSeries(Object.assign(base, { color: c, lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.6 }));
    return chart.addLineSeries(Object.assign(base, { color: c, lineWidth: Ln.w || (pane ? 1.5 : 2), lineStyle: Ln.dash ? 2 : 0 })); }
  function mkPane() { const host = document.getElementById('tm-panes'), box = el('div', 'pane'), cv = el('div', 'pch'), leg = el('div', 'tvleg pleg'); box.append(cv, leg); host.append(box);
    const ch = LightweightCharts.createChart(cv, Object.assign(chartOpt(), { timeScale: { visible: false, rightOffset: 10 } })); ch.priceScale('right').applyOptions({ scaleMargins: { top: 0.1, bottom: 0.08 } }); const base = ch.addLineSeries({ visible: false, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    const P = { box, leg, ch, base }; ch.timeScale().subscribeVisibleLogicalRangeChange(r => syncRange(r, P)); ch.subscribeCrosshairMove(p => syncCross(p, P)); return P; }
  let lockR = false, lockX = false;
  function panes() { const C = T.chart; return C ? Object.values(C.U || {}).filter(U => U.pane).map(U => U.pane) : []; }
  function syncRange(r, from) { if (lockR || !r) return; lockR = true; const C = T.chart; try { for (const P of [{ ch: C.ch }, ...panes()]) if (P.ch !== (from ? from.ch : C.ch)) P.ch.timeScale().setVisibleLogicalRange(r); } catch (e) { /* ok */ } lockR = false; }
  function syncCross(p, from) { if (lockX) return; lockX = true; const C = T.chart; try { const tm = p && p.time != null ? p.time : null;
      for (const U of Object.values(C.U || {})) { const P = U.pane; if (!P || P === from) continue; if (tm == null) P.ch.clearCrosshairPosition(); else { const s0 = U.ser[0], v = U.maps[0].get(tm); P.ch.setCrosshairPosition(v != null ? v : NaN, tm, s0 || P.base); } }
      if (from) { if (tm == null) C.ch.clearCrosshairPosition(); else { const b = C.byT.get(tm); C.ch.setCrosshairPosition(b ? b.c : NaN, tm, C.S.candle); hover(b || C.B[C.B.length - 1], false, tm); } } } catch (e) { /* ok */ } lockX = false; }
  function userInd(B) { const C = T.chart; if (!C || !window.IND) return; const keep = new Set(T.uind.map(u => u.u)), fut = C.fut || [];
    for (const k of Object.keys(C.U)) if (!keep.has(k)) { const U = C.U[k]; if (U.pane) { U.pane.ch.remove(); U.pane.box.remove(); } else U.ser.forEach(s => C.ch.removeSeries(s)); delete C.U[k]; }
    for (const u of T.uind) { const d = IND.byId[u.id]; if (!d) continue; if (!u.p) u.p = IND.defaults(d); let out = null; try { out = d.calc(B, u.p, { perYear: 365 * 864e5 / MS[T.tf] }); } catch (e) { console.error(e); } if (!out) continue;
      const sig = JSON.stringify([u.p, u.c, out.lines.length]); let U = C.U[u.u]; const pane = d.t === 'pane';
      if (U && U.sig !== sig) { if (U.pane) { U.pane.ch.remove(); U.pane.box.remove(); } else U.ser.forEach(s => C.ch.removeSeries(s)); U = null; }
      if (!U) { const P = pane ? mkPane() : null, chart = P ? P.ch : C.ch; U = C.U[u.u] = { sig, pane: P, ser: out.lines.map((Ln, k) => mkSeries(chart, Ln, u, k, pane)), lv: [] };
        if (P) { (out.levels || []).forEach(v => U.ser[0] && U.lv.push(U.ser[0].createPriceLine({ price: v, color: css('--axis'), lineWidth: 1, lineStyle: 2, axisLabelVisible: false }))); if (out.range) U.ser[0].applyOptions({ autoscaleInfoProvider: () => ({ priceRange: { minValue: out.range[0], maxValue: out.range[1] } }) }); } }
      U.out = out; U.maps = out.lines.map(() => new Map()); out.lines.forEach((Ln, k) => U.ser[k].setData(lineData(B, Ln, fut, U.maps[k])));
      if (U.pane) U.pane.base.setData(B.map(b => ({ time: ts(b.t) })).concat(fut.map(time => ({ time }))));
      U.ser.forEach(s => s.applyOptions({ visible: !u.hid })); if (U.pane) U.pane.box.classList.toggle('dim', !!u.hid); }
    const r = C.ch.timeScale().getVisibleLogicalRange(); if (r) syncRange(r, null); }
  // én rad i forklaringen: navn (+ parametre), verdier i linjefargene, øye, innstillinger, fjern
  function legRow(u, U, tm) { const d = IND.byId[u.id], r = el('div', 'r ir'), nm = el('span', 'in', IND.label(d, u.p)); nm.style.color = (u.c && u.c[0]) || U.out.lines[0].c; r.append(nm);
    U.out.lines.forEach((Ln, k) => { const v = U.maps[k].get(tm); if (v == null) return; const b = el('b', null, fmtV(v)); b.style.color = (u.c && u.c[k]) || (Ln.cols ? Ln.cols[U.out.lines[k].v.length - 1] || Ln.c : Ln.c); r.append(b); });
    const ib = (ic, t, fn) => { const x = el('button', 'x'); x.type = 'button'; x.title = t; x.setAttribute('aria-label', t); x.innerHTML = ic; x.addEventListener('click', e => { e.stopPropagation(); fn(e); }); return x; };
    r.append(ib(u.hid ? '◌' : '◉', u.hid ? 'Vis' : 'Skjul', () => { u.hid = !u.hid; save(); paint(); }), ib('⚙', 'Innstillinger', e => indSettings(u, e.currentTarget)), ib('×', 'Fjern', () => remInd(u.u))); return r; }
  const fmtV = v => Math.abs(v) >= 1e9 ? nf(v / 1e9, { maximumFractionDigits: 2 }) + ' mrd' : Math.abs(v) >= 1e6 ? nf(v / 1e6, { maximumFractionDigits: 2 }) + ' M' : nf(v, { maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 10 ? 2 : 4 });
  function indSettings(u, anchor) { document.querySelectorAll('.ipop').forEach(x => x.remove()); const d = IND.byId[u.id], U = T.chart.U[u.u], pop = el('div', 'ipop'), r = anchor.getBoundingClientRect();
    pop.append(el('b', null, d.n)); d.p.forEach(([k, l]) => { const lb = el('label'), i = el('input'); i.type = 'number'; i.step = 'any'; i.value = u.p[k]; i.addEventListener('change', () => { const v = +i.value; if (isFinite(v) && v > 0) { u.p[k] = v; save(); paint(); } }); lb.append(el('span', null, l), i); pop.append(lb); });
    (U ? U.out.lines : []).forEach((Ln, k) => { const lb = el('label'), i = el('input'); i.type = 'color'; i.value = (u.c && u.c[k]) || (Ln.c.length === 7 ? Ln.c : '#2962ff'); i.addEventListener('input', () => { u.c = u.c || []; u.c[k] = i.value; save(); paint(); }); lb.append(el('span', null, Ln.n), i); pop.append(lb); });
    if (d.note) pop.append(el('p', 'muted small', d.note)); if (d.tf && T.tf !== d.tf) pop.append(el('p', 'warn small', 'Laget for dagsgrafen.'));
    const ok = btn('Lukk', null, () => pop.remove()); pop.append(ok); document.body.append(pop); pop.style.left = Math.min(window.innerWidth - 250, r.left) + 'px'; pop.style.top = (r.bottom + 6) + 'px';
    setTimeout(() => document.addEventListener('pointerdown', function f(e) { if (!pop.contains(e.target)) { pop.remove(); document.removeEventListener('pointerdown', f); } }), 0); }

  // ---------------------------------------------------------------- søkevindu (indikatorer og symboler), som i TradingView
  function dialog(o) { document.querySelectorAll('.idlg-bg').forEach(x => x.remove()); const bg = el('div', 'idlg-bg'), dl = el('div', 'idlg'); dl.setAttribute('role', 'dialog'); dl.setAttribute('aria-modal', 'true'); dl.setAttribute('aria-label', o.title);
    const hd = el('div', 'idh'); hd.append(el('b', null, o.title)); const x = btn('×', null, () => close(), 'Lukk'); hd.append(x);
    const q = el('input', 'idq'); q.type = 'search'; q.placeholder = 'Søk'; q.setAttribute('aria-label', 'Søk');
    const cats = el('nav', 'idc'), ls = el('div', 'idl'); ls.setAttribute('role', 'listbox'); let cat = o.cats ? o.cats[0] : null, sel = 0, rows = [];
    const body = el('div', 'idb' + (o.cats ? '' : ' nocat')); if (o.cats) body.append(cats); body.append(ls); dl.append(hd, q, body); bg.append(dl); document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', key, true); if (o.onClose) o.onClose(); };
    bg.addEventListener('pointerdown', e => { if (e.target === bg) close(); });
    function draw() { const s = q.value.trim().toLowerCase(), all = o.items(); if (o.cats) cats.replaceChildren(...o.cats.map(c => { const b = btn(c, c === cat && !s, () => { cat = c; q.value = ''; sel = 0; draw(); }); b.classList.add('idcb'); return b; }));
      const its = all.filter(it => s ? (it.name + ' ' + (it.keys || '')).toLowerCase().includes(s) : !o.cats || cat === o.cats[0] || it.cat === cat); sel = Math.min(sel, Math.max(0, its.length - 1));
      rows = its.map((it, i) => { const r = el('button', 'idr' + (i === sel ? ' on' : '')); r.type = 'button'; r.setAttribute('role', 'option'); const nm = el('span', 'nm', it.name); r.append(nm, el('span', 'muted small', it.sub || ''));
        if (it.on) r.append(el('span', 'idon', typeof it.on === 'number' ? `${it.on} i grafen` : '✓')); r.addEventListener('click', () => { o.pick(it, close); draw(); }); r.addEventListener('mousemove', () => { if (sel !== i) { sel = i; rows.forEach((x2, j) => x2.classList.toggle('on', j === sel)); } }); return r; });
      ls.replaceChildren(...(rows.length ? rows : [el('p', 'muted small', 'Ingen treff.')])); }
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, Math.min(rows.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))); rows.forEach((r, j) => r.classList.toggle('on', j === sel)); if (rows[sel]) rows[sel].scrollIntoView({ block: 'nearest' }); } else if (e.key === 'Enter' && rows[sel]) { e.preventDefault(); rows[sel].click(); } };
    document.addEventListener('keydown', key, true); q.addEventListener('input', () => { sel = 0; draw(); }); draw(); setTimeout(() => q.focus(), 0); }
  // innebygde linjer fra Market Scanner sortert inn i de vanlige kategoriene; varianter som finnes i biblioteket vises bare når de er på
  const BCAT = { e200: 'Trend', s300: 'Trend', e50: 'Trend', e20: 'Trend', w200: 'Trend', w50: 'Trend', tl: 'Trend', lv: 'Trend', mk: 'Trend', vol: 'Volum', vwap: 'Volum', bb: 'Volatilitet', w200z: 'Krypto', halv: 'Krypto', rp: 'Krypto' }, BDUP = { bb: 1, vwap: 1, e50: 1, e20: 1 };
  function openInd() { const cats = ['Alle', ...IND.CATS];
    dialog({ title: 'Indikatorer', cats, pick: it => { if (it.b) { T.ind[it.id] = !T.ind[it.id]; save(); paint(); rpanel(); } else addInd(it.id); },
      items: () => [...Object.entries(IND_BUILTIN()).filter(([k]) => !BDUP[k] || T.ind[k]).map(([k, l]) => ({ id: k, b: 1, name: l, sub: `${BCAT[k] || 'Trend'} · Market Scanner`, cat: BCAT[k] || 'Trend', keys: 'market scanner innebygd', on: !!T.ind[k] })),
        ...IND.DEFS.map(d => ({ id: d.id, name: d.n, sub: `${d.cat} · ${d.t === 'pane' ? 'eget panel' : 'i grafen'}`, cat: d.cat, keys: d.s, on: T.uind.filter(u => u.id === d.id).length || 0 }))] }); }
  function openSym() { dialog({ title: 'Symbolsøk', items: () => list().map(s2 => ({ id: s2, name: isMetal(s2) ? { GOLD: 'XAUUSD', SILVER: 'XAGUSD' }[s2] : `${s2}USDT`, sub: isMetal(s2) ? `${names()[s2]} · COMEX-futures via Yahoo · råvare` : `${names()[s2] || s2} · Binance · krypto`, keys: (names()[s2] || '') + (isMetal(s2) ? ' gold silver gull sølv metall råvare xau xag' : ''), on: s2 === T.sym })), pick: (it, close) => { close(); dash.setParams({ coin: it.id }); } }); }
  document.addEventListener('keydown', e => { const tg = e.target; if (document.getElementById('terminal').hidden || (tg && /INPUT|TEXTAREA|SELECT/.test(tg.tagName)) || document.querySelector('.idlg-bg')) return;
    if (e.key === '/' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); openInd(); } });

  // ---------------------------------------------------------------- høyre sidepanel med faner: Liste, Objekttre, Datavindu (som i TradingView)
  const RT = { list: ['Liste', '<path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.5"/>'], tree: ['Objekttre', '<path d="M10 2l8 4-8 4-8-4zM2 10l8 4 8-4M2 14l8 4 8-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'],
    data: ['Datavindu', '<rect x="3" y="3" width="14" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3 8h14M3 13h14M9 3v14" stroke="currentColor" stroke-width="1.2"/>'] };
  function rtabs() { const nav = document.getElementById('tm-rtabs'), side = document.getElementById('tm-rside'); if (!nav) return;
    nav.replaceChildren(...Object.entries(RT).map(([k, [l, ic]]) => { const b = el('button', 'tb ic'); b.type = 'button'; b.title = l; b.setAttribute('aria-label', l); b.setAttribute('aria-pressed', T.rtab === k ? 'true' : 'false'); b.innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20">${ic}</svg>`;
      b.addEventListener('click', () => { T.rtab = T.rtab === k ? null : k; save(); rtabs(); rpanel(); }); return b; }));
    side.classList.toggle('closed', !T.rtab); document.querySelectorAll('#tm-rpanel > [data-p]').forEach(x => { x.hidden = x.dataset.p !== T.rtab; }); }
  function rpanel() { if (T.rtab === 'tree') tree(); }
  function tree() { const box = document.getElementById('tm-tree'), C = T.chart; if (!box || !C) return; const D = C.D, its = D ? D.items() : [];
    const row = (ic, nm, sub, hid, on, fns) => { const r = el('div', 'trow' + (on ? ' on' : '') + (hid ? ' dim' : '')); const a = el('button', 'tn'); a.type = 'button'; a.innerHTML = ic; a.append(el('span', null, nm), el('small', 'muted', sub)); if (fns.sel) a.addEventListener('click', fns.sel); r.append(a);
      const b = (t, s2, f) => { const x = el('button', 'x', t); x.type = 'button'; x.title = s2; x.setAttribute('aria-label', s2); x.addEventListener('click', f); return x; }; r.append(b(hid ? '◌' : '◉', hid ? 'Vis' : 'Skjul', fns.eye), b('×', 'Fjern', fns.del)); return r; };
    const dIc = t => D ? D.icon(t) : ''; const sec = t => el('div', 'tsec', t), out = [sec(`Tegninger (${its.length})`)];
    if (!its.length) out.push(el('p', 'muted small', 'Ingen tegninger for ' + T.sym + '. Velg et verktøy til venstre.'));
    its.slice().reverse().forEach(d => out.push(row(dIc(d.type), d.text || d.name, d.p != null ? `${price(d.p)}${d.t ? ' · ' + fmtTime(ts(d.t)) : ''}` : '', d.hid, d.sel, { sel: () => D.select(d.id), eye: () => D.toggle(d.id), del: () => D.remove(d.id) })));
    const bi = Object.entries(IND_BUILTIN()).filter(([k]) => T.ind[k]); out.push(sec(`Indikatorer (${bi.length + T.uind.length})`));
    T.uind.forEach(u => { const d = IND.byId[u.id]; if (d) out.push(row('<svg viewBox="0 0 20 20" width="20" height="20"><text x="3" y="15" font-size="12" font-style="italic" fill="currentColor">ƒx</text></svg>', IND.label(d, u.p), d.t === 'pane' ? 'eget panel' : 'i grafen', u.hid, false, { eye: () => { u.hid = !u.hid; save(); paint(); }, del: () => remInd(u.u) })); });
    bi.forEach(([k, l]) => out.push(row('<svg viewBox="0 0 20 20" width="20" height="20"><path d="M3 14l4-5 3 3 7-8" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>', l, 'Market Scanner', false, false, { eye: () => { T.ind[k] = false; save(); paint(); rpanel(); }, del: () => { T.ind[k] = false; save(); paint(); rpanel(); } })));
    const add = btn('', null, openInd, 'Legg til indikator', 'tadd'); add.innerHTML = '<i class="fx">ƒx</i> Legg til indikator'; out.push(add); box.replaceChildren(...out); }
  function dataWin(b, fut, tm) { if (T.rtab !== 'data') return; const box = document.getElementById('tm-dwin'), C = T.chart; if (!box || !C) return; const rows = [], kv = (k, v, c) => { const r = el('div', 'dkv'); const vv = el('b', c || null, v); r.append(el('span', 'muted', k), vv); rows.push(r); };
    rows.push(el('div', 'tsec', `${isMetal(T.sym) ? { GOLD: "XAUUSD", SILVER: "XAGUSD" }[T.sym] : T.sym + "USDT"} · ${TFL[T.tf][0]}`)); kv('Dato', fmtTime(tm));
    if (!fut) { const i = C.B.indexOf(b), pv = i > 0 ? C.B[i - 1].c : null, c = b.c >= b.o ? 'up' : 'down'; kv('Åpning', price(b.o), c); kv('Høy', price(b.h), c); kv('Lav', price(b.l), c); kv('Lukk', price(b.c), c);
      if (pv) kv('Endring', `${pct(b.c / pv - 1)}`, cls(b.c - pv)); kv('Spenn (H–L)', pct(b.h / b.l - 1)); kv('Volum', b.qv ? usdK(b.qv) : nf(b.v)); }
    for (const u of T.uind) { const U = C.U[u.u], d = IND.byId[u.id]; if (!U || !d) continue; if (U.out.lines.length > 1) rows.push(el('div', 'tsec', IND.label(d, u.p))); U.out.lines.forEach((Ln, k) => { const v = U.maps[k].get(tm); kv(U.out.lines.length > 1 ? Ln.n : IND.label(d, u.p), v == null ? '–' : fmtV(v)); }); }
    for (const [k, nm] of LEG) { if (!T.ind[k] || k === 'bb') continue; const m = C.val && C.val[k], v = m && m.get(tm); if (v != null) { if (rows.length && !rows.some(r => r.textContent === 'Market Scanner')) rows.push(el('div', 'tsec', 'Market Scanner')); kv(nm, price(v)); } }
    box.replaceChildren(...rows); }
  const usdK = v => v >= 1e9 ? nf(v / 1e9, { maximumFractionDigits: 2 }) + ' mrd $' : v >= 1e6 ? nf(v / 1e6, { maximumFractionDigits: 1 }) + ' mill $' : nf(v, { maximumFractionDigits: 0 }) + ' $';
  const IND_BUILTIN = () => Object.fromEntries(Object.entries(IND_ALL).map(([k, v]) => [k, v[0]]));

  // ---------------------------------------------------------------- inngang
  function drawDetail(reload) {
    if (!T.built || !T.sym) return; const tf = T.tf, n = names()[T.sym] || T.sym;
    document.getElementById('tm-title').textContent = `${n} · ${TFL[tf][0]}`;
    const L = live(T.sym), ph = document.getElementById('tm-price');
    ph.replaceChildren(...(L && L.p ? [el('b', null, price(L.p) + ' '), el('span', cls(L.chg), pct(L.chg / 100) + ' siste døgn')] : [el('span', 'muted', 'Pris ikke tilgjengelig')]));
    if (reload) { if (T.chart) { T.chart.k = null; T.chart.ch.priceScale('right').applyOptions({ autoScale: true }); } status(); loadK(T.sym, tf, true).then(() => { if (tf === T.tf) { paint(true); status(); } }); if (tf !== '1d') loadK(T.sym, '1d').then(() => { paint(); drawExplain(); drawLevels(); }); if (tf !== '1w') loadK(T.sym, '1w').then(() => { paint(); drawLevels(); });
      if (T.chart && T.chart.D) T.chart.D.refresh(); }
    else { paint(); status(); }
    drawExplain(); drawLevels(); poll();
  }
  function poll() { clearTimeout(T.timer); const tf = T.tf; T.timer = setTimeout(() => {
    const vis = !document.getElementById('terminal').hidden; if (document.hidden || !vis) { poll(); return; }
    tickK(T.sym, tf).then(() => { if (tf === T.tf) { paint(); status(); } poll(); }); loadDays(); }, POLL[tf]); }
  function render() {
    if (typeof RG === 'undefined') return; const p = dash.params(), L = list();
    if (p.coin && L.includes(p.coin) && p.coin !== T.sym) { T.sym = p.coin; if (T.built) { controls(); drawDetail(true); } }
    if (!T.sym) T.sym = L[0];
    if (!T.built) { T.built = true; T.chart = makeChart(); rtabs(); if (!T.chart) document.getElementById('tm-status').textContent = 'Grafbiblioteket kunne ikke lastes.'; controls();
      loadGlobal(); setInterval(() => { if (!document.hidden) loadGlobal(); }, 5 * 6e4); loadDays(true); drawDetail(true); }
    drawBar(); drawCoins(); drawExplain(); drawLevels();
    if (T.ind.rp && T.sym === 'BTC') { const R = rpRows(), n = R ? R.length : 0; if (n !== T.rpN) { T.rpN = n; paint(); } }
    const L2 = live(T.sym), ph = document.getElementById('tm-price'); if (L2 && L2.p) ph.replaceChildren(el('b', null, price(L2.p) + ' '), el('span', cls(L2.chg), pct(L2.chg / 100) + ' siste døgn'));
  }
  window.TERM = { render, _T: T, trend };
})();
