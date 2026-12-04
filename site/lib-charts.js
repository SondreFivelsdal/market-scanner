// Grafbibliotek – definisjoner. Hver graf: id, kategori, tittel, kort beskrivelse, lengre beskrivelse/bruk, datakilde,
// innstillinger (ctl) og calc(D, p) → { kind, panes | heat | bars, head }. Bare ekte data som siden allerede henter:
// D.ev = data/events.json (daglige kurser), D.cy = data/cycle.json (ukesdata on-chain), D.fng = Fear & Greed (alternative.me).
(function (root) {
  'use strict';
  const DAY = 864e5, T0 = 86400;
  const nf = (v, d = 2) => v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('nb-NO', { maximumFractionDigits: d });
  const pct = (v, d = 0) => v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v * 100), d) + ' %';
  const usd = v => v == null || !isFinite(v) ? '–' : (v >= 1000 ? nf(v, 0) : v >= 1 ? nf(v, 2) : nf(v, 4)) + ' $';
  const PAL = ['#f7931a', '#4c8dff', '#26a69a', '#a78bfa', '#ef5350', '#e0a33a', '#00bcd4', '#e91e63', '#9ca3af', '#84cc16'];
  // blå (0) → grønn (0,5) → gul → rød (1), som RGB (grafbiblioteket leser ikke hsl)
  const riskCol = v => { const h = (240 - 240 * Math.max(0, Math.min(1, v))) / 360, s2 = 0.72, l = 0.55, q = l + s2 - l * s2, p = 2 * l - q, f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return '#' + [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); };
  const iso = d => new Date(d * DAY).toISOString().slice(0, 10), dOf = s => Math.floor(Date.parse(s + 'T00:00:00Z') / DAY);
  // ---------------------------------------------------------------- hjelpere
  function ser(D, k) { const A = D.ev && D.ev.assets[k]; if (!A) return null; if (A._t) return A._s; const t = []; let p = 0; for (const x of A.t) { p += x; t.push(p); } A._t = 1; return (A._s = { k, t, c: A.c, name: A.name, kind: A.kind, src: A.src }); }
  const at = (T, d) => { let lo = 0, hi = T.t.length - 1; if (!T.t.length || d < T.t[0]) return -1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (T.t[m] <= d) lo = m; else hi = m - 1; } return lo; };
  const sma = (a, n) => { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
  const pts = (t, v, col) => { const o = []; for (let i = 0; i < t.length; i++) if (v[i] != null && isFinite(v[i])) { const p = { time: t[i] * T0, value: v[i] }; if (col) p.color = col(v[i], i); o.push(p); } return o; };
  const L = (name, data, color, x) => Object.assign({ type: 'line', name, data, color }, x || {});
  const quant = (a, q) => { const s = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); if (!s.length) return null; const i = q * (s.length - 1), lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo); };
  const W = D => (D.cy && D.cy.w) || [];
  const wcol = (D, j) => { const w = W(D); return { t: w.map(r => r[0]), v: w.map(r => r[j]) }; };
  const priceW = D => { const w = W(D); return L('Bitcoin', pts(w.map(r => r[0]), w.map(r => r[1])), 'var(--fg)'); };
  const priceD = (T, name) => L(name || T.name, pts(T.t, T.c), 'var(--fg)');
  // overlay: dag 0 = startdato, verdier som multiplum av kursen den dagen
  function overlay(T, starts, days, labels) { return starts.map((d0, k) => { const i0 = at(T, d0 - 1) + 1; if (i0 < 0 || i0 >= T.t.length || T.t[i0] - d0 > 7) return null; const base = T.c[i0], data = [];
      for (let i = i0; i < T.t.length && T.t[i] - T.t[i0] <= days; i++) data.push({ time: (T.t[i] - T.t[i0] + 1) * T0, value: T.c[i] / base });
      return L(labels[k], data, PAL[k % PAL.length], { w: k === starts.length - 1 ? 3 : 2 }); }).filter(Boolean); }
  const lastPt = s => s && s.data.length ? s.data[s.data.length - 1].value : null;
  const ASSETS = ['BTC', 'ETH', 'XRP', 'SOL', 'ADA', 'SPX', 'NDX', 'OSEBX', 'GOLD', 'SILVER', 'OIL'];
  const actl = (def = 'BTC', list = ASSETS) => ({ k: 'a', lab: 'Marked', type: 'asset', def, list });
  const perYear = T => T.kind === 'krypto' ? 365 : 252;
  const src = { ev: 'Daglige sluttkurser: Bitstamp/Binance (krypto), Yahoo Finance (indekser, gull, sølv), FRED (olje)', cy: 'Coin Metrics Community (realisert verdi, MVRV) og Bitstamp/Binance (kurs) – ukesverdier', fng: 'alternative.me (Fear & Greed) og Bitstamp/Binance (kurs)' };

  const C = [
    // ================================================================ Risiko
    { id: 'risk_hist', cat: 'Risiko', t: 'Historisk syklusrisiko', d: 'Vårt risikomål 0–1 for Bitcoin, uke for uke, mot kursen.', need: ['cy'], src: src.cy,
      desc: 'Risikomålet er snittet av tre persentiler, regnet bare med data som var kjent den uka: kursen mot 200-ukerslinja, MVRV-Z og Mayer-multippelen. 0 betyr at alle tre er på sitt laveste historisk, 1 på sitt høyeste.',
      use: 'Lave verdier har historisk vært nær syklusbunner, høye nær topper. Det er en beskrivelse av hvor «strukket» markedet er, ikke et tidspunkt for kjøp eller salg.',
      calc: D => { const r = wcol(D, 6), s = L('Syklusrisiko', pts(r.t, r.v, v => riskCol(v)), '#e0a33a', { w: 2 }); return { panes: [{ h: 0.6, log: true, series: [priceW(D)] }, { h: 0.4, range: [0, 1], series: [s], levels: [0.2, 0.5, 0.8] }], head: `Siste risiko: ${nf(lastPt(s), 2)}` }; } },
    { id: 'risk_color', cat: 'Risiko', t: 'Kurs fargekodet etter risiko', d: 'Bitcoin-kursen farget fra blått (lav risiko) til rødt (høy).', need: ['cy'], src: src.cy,
      desc: 'Hver uke er farget etter syklusrisikoen den uka: blått nær 0, grønt rundt 0,5, gult og rødt mot 1.', use: 'Viser på ett blikk hvor i syklusen kursen har vært – topper har vært røde, bunner blå.',
      calc: D => { const w = W(D), s = L('Bitcoin', pts(w.map(r => r[0]), w.map(r => r[1]), (v, i) => w[i][6] == null ? '#888' : riskCol(w[i][6])), '#888', { w: 2.5 }); return { panes: [{ h: 1, log: true, series: [s] }], head: `Siste risiko: ${nf(w.length ? w[w.length - 1][6] : null, 2)}` }; } },
    { id: 'risk_bands', cat: 'Risiko', t: 'Tid i risikobånd', d: 'Andel av ukene Bitcoin har tilbrakt i hvert risikobånd.', need: ['cy'], src: src.cy,
      desc: 'Alle uker med risikoverdi, fordelt i ti bånd fra 0,0–0,1 til 0,9–1,0. Båndet kursen er i nå er uthevet.', use: 'Viser hvor uvanlig dagens nivå er. Er dagens bånd lite brukt, er markedet i en sjelden fase.',
      calc: D => { const v = W(D).map(r => r[6]).filter(x => x != null), n = new Array(10).fill(0); v.forEach(x => n[Math.min(9, Math.floor(x * 10))]++); const cur = v.length ? Math.min(9, Math.floor(v[v.length - 1] * 10)) : -1;
        return { kind: 'bars', bars: n.map((x, i) => ({ label: `${nf(i / 10, 1)}–${nf((i + 1) / 10, 1)}`, v: x / (v.length || 1), on: i === cur, col: riskCol((i + 0.5) / 10) })), fmt: x => pct(x), head: `Nå i båndet ${cur >= 0 ? nf(cur / 10, 1) + '–' + nf((cur + 1) / 10, 1) : '–'}` }; } },
    // ================================================================ Logaritmisk regresjon
    { id: 'logreg', cat: 'Logaritmisk regresjon', t: 'Logaritmisk regresjon med bånd', d: 'Bitcoin mot en logaritmisk trend, med bånd for vanlige avvik.', need: ['ev'], src: src.ev,
      desc: 'En rett linje gjennom log(kurs) mot log(dager siden første blokk, 3. jan. 2009), tilpasset med minste kvadraters metode på hele historikken. Båndene viser 2., 20., 50., 80. og 98. persentil av avvikene fra linja.',
      use: 'Viser om kursen er høyt eller lavt mot sin egen langsiktige trend. Merk: linja er tilpasset med hele historikken, også data man ikke hadde tidligere, og trenden kan endre seg.',
      calc: D => { const T = ser(D, 'BTC'); if (!T) return null; const g = 14247, X = T.t.map(d => Math.log10(d - g)), Y = T.c.map(c => Math.log10(c)), n = X.length; let sx = 0, sy = 0, sxy = 0, sxx = 0;
        for (let i = 0; i < n; i++) { sx += X[i]; sy += Y[i]; sxy += X[i] * Y[i]; sxx += X[i] * X[i]; } const b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = (sy - b * sx) / n, res = Y.map((y, i) => y - (a + b * X[i]));
        const qs = [0.02, 0.2, 0.5, 0.8, 0.98].map(q => quant(res, q)), tt = T.t.slice(); for (let d = T.t[n - 1] + 7; d <= T.t[n - 1] + 730; d += 7) tt.push(d);
        const cols = ['#26a69a', '#84cc16', '#9ca3af', '#e0a33a', '#ef5350'], bands = qs.map((q, k) => L(`${[2, 20, 50, 80, 98][k]}. persentil`, pts(tt, tt.map(d => Math.pow(10, a + b * Math.log10(d - g) + q))), cols[k], { w: k === 2 ? 2 : 1, dash: k !== 2 }));
        const cur = res[n - 1], rk = res.filter(r => r < cur).length / n; return { panes: [{ h: 1, log: true, series: [...bands, priceD(T, 'Bitcoin')] }], head: `Kurs ${usd(T.c[n - 1])} · trendlinje ${usd(Math.pow(10, a + b * X[n - 1] + qs[2]))} · avviket er høyere enn ${nf(rk * 100, 0)} % av dagene` }; } },
    // ================================================================ Avkastning
    { id: 'roi_run', cat: 'Avkastning (ROI)', t: 'Løpende avkastning', d: 'Gevinst eller tap hvis du hadde kjøpt for en valgt tid siden.', need: ['ev'], src: src.ev,
      ctl: [actl(), { k: 'w', lab: 'Periode', type: 'seg', def: 365, opts: [[30, '30 d'], [90, '90 d'], [180, '180 d'], [365, '1 år'], [730, '2 år'], [1460, '4 år']] }],
      desc: 'For hver dag: kursen delt på kursen for valgt antall kalenderdager siden. 1 betyr ingen endring, 2 en dobling, 0,5 en halvering.', use: 'Toppene i løpende avkastning har blitt lavere for hver syklus i Bitcoin – avtagende avkastning. Under 1 betyr at alle som kjøpte for så lenge siden, sitter med tap.',
      calc: (D, p) => { const T = ser(D, p.a); if (!T) return null; const v = T.t.map((d, i) => { const j = at(T, d - p.w); return j < 0 || T.t[0] > d - p.w ? null : T.c[i] / T.c[j]; }), s = L('Avkastning', pts(T.t, v), '#ef5350');
        return { panes: [{ h: 0.55, log: true, series: [priceD(T)] }, { h: 0.45, log: true, series: [s], levels: [1], fmt: 'x' }], head: `Siste: ${nf(lastPt(s), 2)}× (${pct(lastPt(s) - 1)})` }; } },
    { id: 'roi_month', cat: 'Avkastning (ROI)', t: 'Månedlig avkastning', d: 'Endring for hver måned, år for år.', need: ['ev'], src: src.ev, ctl: [actl()],
      desc: 'Endringen fra siste sluttkurs i forrige måned til siste sluttkurs i måneden. Nederst: snitt, median og hvor ofte måneden var positiv.', use: 'Brukes til å se sesongmønstre. Med få år er tilfeldigheter store – én sterk måned kan dra snittet mye.',
      calc: (D, p) => monthly(ser(D, p.a), 12) },
    { id: 'roi_quarter', cat: 'Avkastning (ROI)', t: 'Kvartalsvis avkastning', d: 'Endring for hvert kvartal, år for år.', need: ['ev'], src: src.ev, ctl: [actl()],
      desc: 'Endringen fra slutten av forrige kvartal til slutten av kvartalet.', use: 'Grovere enn månedsvisningen, og derfor mindre preget av enkeltmåneder.', calc: (D, p) => monthly(ser(D, p.a), 4) },
    { id: 'roi_ytd', cat: 'Avkastning (ROI)', t: 'Avkastning hittil i år', d: 'Hvert år som egen linje, fra 1. januar.', need: ['ev'], src: src.ev, ctl: [actl(), { k: 'n', lab: 'År', type: 'seg', def: 6, opts: [[4, '4'], [6, '6'], [10, '10']] }],
      desc: 'Hvert år starter på 0 % ved siste sluttkurs i desember året før. I år er den tykkeste linja.', use: 'Sammenlign hvordan året i år går mot tidligere år på samme tid.',
      calc: (D, p) => { const T = ser(D, p.a); if (!T) return null; const y1 = new Date(T.t[T.t.length - 1] * DAY).getUTCFullYear(), ys = []; for (let y = y1 - p.n + 1; y <= y1; y++) if (T.t[0] <= Date.UTC(y - 1, 11, 31) / DAY) ys.push(y);
        const s = overlay(T, ys.map(y => Date.UTC(y - 1, 11, 31) / DAY), 366, ys.map(String)); return { kind: 'overlay', panes: [{ h: 1, log: false, series: s, levels: [1], fmt: 'pctm' }], head: s.length ? `${ys[ys.length - 1]} hittil: ${pct(lastPt(s[s.length - 1]) - 1)}` : '' }; } },
    { id: 'roi_halving', cat: 'Avkastning (ROI)', t: 'Avkastning etter halvering', d: 'Bitcoin fra hver halvering, dag 0 = halveringen.', need: ['ev'], src: src.ev, link: { tab: 'hendelser', ev: 'halving', a: 'BTC', lab: 'Se også i Historikk' },
      desc: 'Bitcoin-kursen fra hver halvering (2012, 2016, 2020, 2024), satt til 1 på halveringsdagen. Halveringene halverer ny tilførsel av bitcoin ca. hvert fjerde år.', use: 'Viser hvordan syklusene etter hver halvering har utviklet seg. Få tilfeller – se det som historikk, ikke som regel.',
      calc: D => { const T = ser(D, 'BTC'), h = D.ev.events.find(e => e.id === 'halving'); if (!T || !h) return null; const s = overlay(T, h.dates.map(dOf), 1460, h.dates.map(x => x.slice(0, 4))); return { kind: 'overlay', panes: [{ h: 1, log: true, series: s, levels: [1], fmt: 'x' }], head: s.map(x => `${x.name}: ${nf(lastPt(x), 1)}×`).join(' · ') }; } },
    { id: 'roi_bottom', cat: 'Avkastning (ROI)', t: 'Avkastning etter syklusbunn', d: 'Bitcoin fra hver syklusbunn, dag 0 = bunnen.', need: ['ev', 'cy'], src: src.ev + '. Bunner: laveste ukelukk etter fall på over 50 % (data/cycle.json)',
      desc: 'Bunnene er laveste ukelukk etter hver topp som ble fulgt av et fall på mer enn 50 %. Bunnen er bare kjent i etterkant.', use: 'Viser hvor raskt kursen har hentet seg inn etter tidligere bunner.',
      calc: D => { const T = ser(D, 'BTC'), cs = (D.cy.cycles || []).filter(c => c.done); if (!T || !cs.length) return null; const s = overlay(T, cs.map(c => dOf(c.bot)), 1100, cs.map(c => c.bot.slice(0, 7))); return { kind: 'overlay', panes: [{ h: 1, log: true, series: s, levels: [1], fmt: 'x' }], head: s.map(x => `${x.name}: ${nf(lastPt(x), 1)}× etter ${nf(Math.round(x.data[x.data.length - 1].time / T0) - 1, 0)} d`).join(' · ') }; } },
    { id: 'roi_peak', cat: 'Avkastning (ROI)', t: 'Avkastning etter syklustopp', d: 'Bitcoin fra hver syklustopp, dag 0 = toppen.', need: ['ev', 'cy'], src: src.ev + '. Topper: høyeste ukelukk før fall på over 50 % (data/cycle.json)',
      desc: 'Hver linje starter på toppen før et fall på mer enn 50 %. Den siste er syklusen vi er i nå.', use: 'Sammenlign dagens fall fra toppen med tidligere bjørnemarkeder – dybde og varighet.',
      calc: D => { const T = ser(D, 'BTC'), cs = D.cy.cycles || []; if (!T || !cs.length) return null; const s = overlay(T, cs.map(c => dOf(c.top)), 1100, cs.map(c => c.top.slice(0, 7) + (c.done ? '' : ' (nå)'))); return { kind: 'overlay', panes: [{ h: 1, log: true, series: s, levels: [1], fmt: 'x' }], head: s.length ? `Nå: ${pct(lastPt(s[s.length - 1]) - 1)} fra toppen` : '' }; } },
    { id: 'roi_hike', cat: 'Avkastning (ROI)', t: 'Avkastning etter første renteheving', d: 'Valgt marked fra hver første renteheving fra Fed.', link: { tab: 'hendelser', ev: 'fed_first_hike', lab: 'Åpne i Historikk' } },
    // ================================================================ Glidende snitt
    { id: 'ma_200w', cat: 'Glidende snitt', t: 'Kurs, 200- og 50-ukerslinja', d: 'Bitcoin mot de to viktigste langsiktige snittene.', need: ['cy'], src: src.cy,
      desc: '200-ukerslinja er snittet av de siste 200 ukelukkene (ca. 4 år), 50-ukerslinja av de siste 50 (ca. 1 år).', use: '200-ukerslinja har vært et gulv i bjørnemarkeder; bunnene har ligget fra rett under til ca. 35 % under. 50-ukerslinja skiller ofte okse- fra bjørnemarked.',
      calc: D => { const w = W(D), t = w.map(r => r[0]), L2 = w[w.length - 1] || []; return { panes: [{ h: 1, log: true, series: [priceW(D), L('200-ukerslinja', pts(t, w.map(r => r[2])), '#d6336c', { w: 2 }), L('50-ukerslinja', pts(t, w.map(r => r[3])), '#4c8dff', { w: 1.5 })] }], head: `Mot 200W: ${pct(L2[2] ? L2[1] / L2[2] - 1 : null)} · mot 50W: ${pct(L2[3] ? L2[1] / L2[3] - 1 : null)}` }; } },
    { id: 'mayer', cat: 'Glidende snitt', t: 'Mayer-multippel', d: 'Kursen delt på 200-dagerssnittet.', need: ['ev'], src: src.ev, ctl: [actl('BTC', ['BTC', 'ETH', 'XRP', 'SOL', 'ADA'])],
      desc: 'Mayer-multippelen er kursen delt på det enkle snittet av de siste 200 dagslukkene.', use: 'Historisk har verdier over ca. 2,4 vært overopphetet for Bitcoin, og under 1 vært i nedtrend. Grensen 2,4 er en kjent tommelfingerregel, ikke en lov.',
      calc: (D, p) => { const T = ser(D, p.a); if (!T) return null; const m = sma(T.c, 200), s = L('Mayer', pts(T.t, T.c.map((c, i) => m[i] ? c / m[i] : null)), '#e0a33a'); return { panes: [{ h: 0.55, log: true, series: [priceD(T), L('200-dagerssnitt', pts(T.t, m), '#f0a04b', { w: 1 })] }, { h: 0.45, log: true, series: [s], levels: [1, 2.4] }], head: `Siste: ${nf(lastPt(s), 2)}` }; } },
    { id: 'pi_cycle', cat: 'Glidende snitt', t: 'Pi Cycle Top', d: '111-dagerssnittet mot 2 × 350-dagerssnittet.', need: ['ev'], src: src.ev,
      desc: 'Når 111-dagerssnittet krysser over det doble av 350-dagerssnittet, har det tidligere vært nær toppene i Bitcoin (2013, 2017, 2021). Kryssene er markert.', use: 'En klassisk indikator for overopphetning. Den har truffet bra historisk, men bygger på få tilfeller.',
      calc: D => { const T = ser(D, 'BTC'); if (!T) return null; const a = sma(T.c, 111), b = sma(T.c, 350).map(x => x == null ? null : 2 * x), mk = [];
        for (let i = 351; i < T.c.length; i++) if (a[i] != null && b[i] != null && a[i - 1] <= b[i - 1] && a[i] > b[i]) mk.push({ time: T.t[i] * T0, position: 'aboveBar', shape: 'arrowDown', color: '#ef5350', text: iso(T.t[i]).slice(0, 7) });
        const last = a.length - 1; return { panes: [{ h: 1, log: true, series: [Object.assign(priceD(T, 'Bitcoin'), { markers: mk }), L('111-dagers snitt', pts(T.t, a), '#e0a33a'), L('2 × 350-dagers snitt', pts(T.t, b), '#26a69a')] }], head: `111d er ${pct(a[last] / b[last] - 1)} fra 2 × 350d` }; } },
    // ================================================================ On-chain og verdsettelse
    { id: 'rp', cat: 'On-chain og verdsettelse', t: 'Kurs mot realisert pris', d: 'Bitcoin mot snittprisen alle bitcoins sist ble flyttet til.', need: ['cy'], src: src.cy,
      desc: 'Realisert pris er realisert markedsverdi delt på antall bitcoins – omtrent hva eierne i snitt har betalt. MVRV er kurs delt på realisert pris.', use: 'MVRV under 1 (grønt) har vært nær bunner i bjørnemarkeder; over ca. 3 har vært overopphetede faser.',
      calc: D => { const w = W(D), t = w.map(r => r[0]), m = L('MVRV', pts(t, w.map(r => r[7])), '#9ca3af', { type: 'baseline', base: 1 }); return { panes: [{ h: 0.62, log: true, series: [priceW(D), L('Realisert pris', pts(t, w.map(r => r[4])), '#d6336c', { w: 2, type: 'area' })] }, { h: 0.38, log: false, series: [m], levels: [1, 3] }], head: `MVRV ${nf(lastPt(m), 2)}` }; } },
    { id: 'bp', cat: 'On-chain og verdsettelse', t: 'Balanced Price', d: 'Bunnmodell: realisert pris minus «Transferred Price».', need: ['cy'], src: src.cy, avail: () => { const d = typeof dash !== 'undefined' && dash.data('cycle', { peek: true }); return !!(d && d.status === 'ok' && d.data.w && d.data.w.some(r => r[8])); },
      desc: 'Balanced Price (David Puell, 2019) = realisert pris − Transferred Price. Transferred Price er summen av alle «coin days destroyed» ganget med kursen den dagen, delt på antall bitcoins og dager siden 3. januar 2009. Modellen trekker fra det eldre mynter er brukt til, og ligger derfor under realisert pris.', use: 'Kursen har nådd eller kommet nær Balanced Price ved de store bjørnemarkedsbunnene (2015, 2018, 2022). Nedre panel: kurs delt på Balanced Price – nær 1 har vært bunnområdet. Ikke et kjøpssignal i seg selv.',
      calc: D => { const w = W(D).filter(r => r[8]); if (w.length < 20) return null; const t = w.map(r => r[0]), b = L('Balanced Price', pts(t, w.map(r => r[8])), '#22c55e', { w: 2 }), x = L('Kurs / Balanced Price', pts(t, w.map(r => r[1] / r[8])), '#9ca3af', { type: 'baseline', base: 1 });
        return { panes: [{ h: 0.66, log: true, series: [priceW(D), L('Realisert pris', pts(t, w.map(r => r[4])), '#d6336c', { w: 1.5 }), b] }, { h: 0.34, log: true, series: [x], levels: [1, 2] }], head: `Balanced Price ${usd(lastPt(b))} · kurs ${nf(lastPt(x), 2)}× over` }; } },
    { id: 'mvrvz', cat: 'On-chain og verdsettelse', t: 'MVRV-Z', d: 'Markedsverdi mot realisert verdi, i standardavvik.', need: ['cy'], src: src.cy,
      desc: 'MVRV-Z = (markedsverdi − realisert verdi) / standardavviket til markedsverdien over tid. Viser hvor langt markedsverdien er fra «kostprisen» målt i normale svingninger.', use: 'Høye verdier har vært nær toppene, verdier rundt og under 0 nær bunnene. Nivåene har blitt lavere for hver syklus.',
      calc: D => { const r = wcol(D, 5), s = L('MVRV-Z', pts(r.t, r.v), '#a78bfa', { type: 'baseline', base: 0 }); return { panes: [{ h: 0.55, log: true, series: [priceW(D)] }, { h: 0.45, log: false, series: [s], levels: [0] }], head: `Siste: ${nf(lastPt(s), 2)}` }; } },
    // ================================================================ Volatilitet og fall
    { id: 'vol', cat: 'Volatilitet og fall', t: 'Volatilitet', d: 'Hvor mye kursen svinger: 30, 60 og 180 dager.', need: ['ev'], src: src.ev, ctl: [actl()],
      desc: 'Standardavviket til de daglige logaritmiske endringene, omregnet til år (365 dager for krypto, 252 handelsdager for andre).', use: 'Lav volatilitet over tid kommer ofte før store bevegelser – i begge retninger.',
      calc: (D, p) => { const T = ser(D, p.a); if (!T) return null; const r = T.c.map((c, i) => i ? Math.log(c / T.c[i - 1]) : null), f = n => r.map((_, i) => { if (i < n) return null; let s = 0, q = 0; for (let j = i - n + 1; j <= i; j++) { s += r[j]; q += r[j] * r[j]; } const m = s / n; return Math.sqrt(Math.max(0, (q - n * m * m) / (n - 1)) * perYear(T)); });
        const s = [[30, '#ef5350'], [60, '#e0a33a'], [180, '#4c8dff']].map(([n, c]) => L(`${n} d`, pts(T.t, f(n)), c, { w: n === 30 ? 1.5 : 2 })); return { panes: [{ h: 0.5, log: true, series: [priceD(T)] }, { h: 0.5, log: false, series: s, fmt: 'pctu' }], head: `30 d: ${nf(lastPt(s[0]) * 100, 0)} % i året` }; } },
    { id: 'dd', cat: 'Volatilitet og fall', t: 'Fall fra rekord', d: 'Hvor langt under høyeste sluttkurs hittil.', need: ['ev'], src: src.ev, ctl: [actl()],
      desc: 'For hver dag: sluttkursen mot høyeste sluttkurs fram til den dagen.', use: 'Viser dybden og lengden på tidligere fall. Bitcoins bjørnemarkeder har bunnet på 75–85 % under toppen.',
      calc: (D, p) => { const T = ser(D, p.a); if (!T) return null; let mx = 0; const v = T.c.map(c => { mx = Math.max(mx, c); return c / mx - 1; }), s = L('Fall fra rekord', pts(T.t, v), '#ef5350', { type: 'area' }); return { panes: [{ h: 0.5, log: true, series: [priceD(T)] }, { h: 0.5, log: false, series: [s], fmt: 'pct0' }], head: `Nå: ${pct(lastPt(s))} fra rekorden` }; } },
    // ================================================================ Sentiment
    { id: 'fng_color', cat: 'Sentiment', t: 'Kurs fargekodet etter Fear & Greed', d: 'Bitcoin farget etter dagens stemning i markedet.', need: ['ev', 'fng'], src: src.fng,
      desc: 'Hver dag er farget etter Fear & Greed-indeksen: rødt = ekstrem frykt, grønt = grådighet. Indeksen finnes fra februar 2018.', use: 'Ekstrem frykt har ofte kommet nær lokale bunner og grådighet nær topper, men stemningen kan holde seg lenge.',
      calc: D => { const T = ser(D, 'BTC'), F = new Map(D.fng.map(x => [x.d, x.v])), col = v => v < 25 ? '#c2362c' : v < 47 ? '#e07b39' : v < 55 ? '#a8a29e' : v < 76 ? '#7cb342' : '#1a7f4b', i0 = at(T, D.fng[0].d - 1) + 1;
        const t = T.t.slice(i0), s = L('Bitcoin', pts(t, T.c.slice(i0), (v, i) => F.has(t[i]) ? col(F.get(t[i])) : '#666'), '#888', { w: 2.5 }); return { panes: [{ h: 1, log: true, series: [s] }], head: `Fear & Greed nå: ${D.fng[D.fng.length - 1].v}` }; } },
    // ================================================================ Makro og korrelasjon
    { id: 'corr', cat: 'Makro og korrelasjon', t: 'Korrelasjon over tid', d: 'Hvor tett Bitcoin har fulgt et annet marked.', need: ['ev'], src: src.ev,
      ctl: [{ k: 'b', lab: 'Mot', type: 'asset', def: 'NDX', list: ['NDX', 'SPX', 'OSEBX', 'GOLD', 'SILVER', 'OIL', 'ETH'] }, { k: 'w', lab: 'Vindu', type: 'seg', def: 90, opts: [[30, '30 d'], [90, '90 d'], [180, '180 d']] }],
      desc: 'Rullende korrelasjon mellom daglige logaritmiske endringer, bare på dager der begge markedene har kurs. 1 = beveger seg helt likt, 0 = ingen sammenheng, −1 = motsatt.', use: 'Når korrelasjonen er høy, betyr makro og aksjemarkedet mer for Bitcoin. Samvariasjon er ikke årsak.',
      calc: (D, p) => { const A = ser(D, 'BTC'), B = ser(D, p.b); if (!A || !B) return null; const mb = new Map(B.t.map((d, i) => [d, B.c[i]])), ra = [], rb = [], dd = []; let pa = null, pb = null;
        for (let i = 0; i < A.t.length; i++) { const cb = mb.get(A.t[i]); if (cb == null) continue; if (pa != null) { ra.push(Math.log(A.c[i] / pa)); rb.push(Math.log(cb / pb)); dd.push(A.t[i]); } pa = A.c[i]; pb = cb; }
        const v = dd.map((_, k) => { if (k < p.w) return null; let sa = 0, sb = 0; for (let j = k - p.w + 1; j <= k; j++) { sa += ra[j]; sb += rb[j]; } const ma = sa / p.w, mbb = sb / p.w; let c = 0, va = 0, vb = 0; for (let j = k - p.w + 1; j <= k; j++) { c += (ra[j] - ma) * (rb[j] - mbb); va += (ra[j] - ma) ** 2; vb += (rb[j] - mbb) ** 2; } return va && vb ? c / Math.sqrt(va * vb) : null; });
        const s = L(`Korrelasjon med ${B.name}`, pts(dd, v), '#4c8dff', { type: 'baseline', base: 0 }); return { panes: [{ h: 0.45, log: true, series: [priceD(A, 'Bitcoin'), L(B.name, pts(B.t, B.c), '#e0a33a', { w: 1, scale: 'left' })] }, { h: 0.55, range: [-1, 1], series: [s], levels: [0, 0.5, -0.5] }], head: `Siste: ${nf(lastPt(s), 2)}` }; } },
    { id: 'ratio', cat: 'Makro og korrelasjon', t: 'Altcoin mot Bitcoin', d: 'Blør den? Altcoinens kurs målt i bitcoin.', need: ['ev'], src: src.ev, ctl: [{ k: 'a', lab: 'Coin', type: 'asset', def: 'ETH', list: ['ETH', 'XRP', 'SOL', 'ADA'] }],
      desc: 'Altcoinens kurs delt på Bitcoins kurs samme dag, med 200-dagerssnittet av forholdet.', use: 'En fallende linje betyr at coinen taper verdi mot Bitcoin – du hadde hatt det bedre i BTC. Over 200-dagerssnittet slår den Bitcoin.',
      calc: (D, p) => { const A = ser(D, p.a), B = ser(D, 'BTC'); if (!A || !B) return null; const mb = new Map(B.t.map((d, i) => [d, B.c[i]])), t = [], v = []; A.t.forEach((d, i) => { const b = mb.get(d); if (b) { t.push(d); v.push(A.c[i] / b); } });
        const s = L(`${A.name}/BTC`, pts(t, v), '#4c8dff', { w: 2 }), y = v.length > 365 ? v[v.length - 1] / v[v.length - 366] - 1 : null; return { panes: [{ h: 1, log: true, series: [s, L('200-dagerssnitt', pts(t, sma(v, 200)), '#f0a04b', { w: 1 })], fmt: 'btc' }], head: `Siste år mot BTC: ${pct(y)}` }; } },
    { id: 'btc_in', cat: 'Makro og korrelasjon', t: 'Bitcoin målt i gull og aksjer', d: 'Hvor mange unser gull (eller S&P-poeng) én bitcoin koster.', need: ['ev'], src: src.ev, ctl: [{ k: 'b', lab: 'Målt i', type: 'asset', def: 'GOLD', list: ['GOLD', 'SILVER', 'SPX', 'NDX'] }],
      desc: 'Bitcoin-kursen delt på det andre markedets kurs samme dag.', use: 'Fjerner dollaren fra bildet: stiger linja, har Bitcoin slått gull eller aksjer i perioden.',
      calc: (D, p) => { const A = ser(D, 'BTC'), B = ser(D, p.b); if (!A || !B) return null; const mb = new Map(B.t.map((d, i) => [d, B.c[i]])), t = [], v = []; A.t.forEach((d, i) => { const b = mb.get(d); if (b) { t.push(d); v.push(A.c[i] / b); } });
        const s = L(`BTC i ${B.name}`, pts(t, v), '#f7931a', { w: 2 }); return { panes: [{ h: 1, log: true, series: [s, L('200-dagerssnitt', pts(t, sma(v, 200)), '#9ca3af', { w: 1 })] }], head: `Siste: ${nf(lastPt(s), 2)}` }; } }
  ];
  // måned- og kvartalstabell
  function monthly(T, per) { if (!T) return null; const end = new Map(); T.t.forEach((d, i) => { const x = new Date(d * DAY), k = x.getUTCFullYear() * 12 + Math.floor(x.getUTCMonth() / (12 / per)) * (12 / per); end.set(k, T.c[i]); });
    const ks = [...end.keys()].sort((a, b) => a - b), cell = {}; for (let i = 1; i < ks.length; i++) cell[ks[i]] = end.get(ks[i]) / end.get(ks[i - 1]) - 1;
    const y0 = Math.floor(ks[1] / 12), y1 = Math.floor(ks[ks.length - 1] / 12), step = 12 / per, rows = [], vals = [];
    for (let y = y1; y >= y0; y--) { rows.push(String(y)); const r = []; for (let q = 0; q < per; q++) { const v = cell[y * 12 + q * step]; r.push(v == null ? null : v); } const yv = end.get(y * 12 + 12 - step) != null && end.get((y - 1) * 12 + 12 - step) != null ? end.get(y * 12 + 12 - step) / end.get((y - 1) * 12 + 12 - step) - 1 : null; r.push(yv); vals.push(r); }
    const col = q => vals.map(r => r[q]).filter(v => v != null), agg = [['Snitt', a => a.reduce((x, y) => x + y, 0) / a.length], ['Median', a => quant(a, 0.5)], ['Opp-andel', a => a.filter(v => v > 0).length / a.length]];
    const foot = agg.map(([n, f]) => ({ n, v: Array.from({ length: per + 1 }, (_, q) => { const a = col(q); return a.length ? f(a) : null; }), share: n === 'Opp-andel' }));
    return { kind: 'heat', heat: { rows, cols: per === 12 ? ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des', 'År'] : ['K1', 'K2', 'K3', 'K4', 'År'], vals, foot }, head: `${T.name} · ${rows.length} år` }; }
  root.LIBC = { C, byId: Object.fromEntries(C.map(c => [c.id, c])), CATS: [...new Set(C.map(c => c.cat))], ASSETS, riskCol, nf, pct, usd, PAL };
})(window);
