// Indikatorbibliotek for grafen (søkbart, som i TradingView). Hver indikator: id, navn, kategori, søkeord, type ('ov' = i grafen,
// 'pane' = eget panel under), parametre og calc(B, p, h) → { lines: [{ n, v[], c, kind?, w?, dash? }], levels?, range? }.
// B = lys { t, o, h, l, c, v }, v[] har én verdi per lys (null = ingen). h.fwd(n) gir tider fram i tid (for Ichimoku). Alt er kausalt.
(function (root) {
  'use strict';
  const RG = root.RG;
  const sma = (a, n) => RG.sma(a, n), ema = (a, n) => RG.ema(a, n);
  function wma(a, n) { const o = new Array(a.length).fill(null), d = n * (n + 1) / 2; for (let i = n - 1; i < a.length; i++) { let s = 0, ok = true; for (let j = 0; j < n; j++) { const x = a[i - j]; if (x == null) { ok = false; break; } s += x * (n - j); } if (ok) o[i] = s / d; } return o; }
  const sub = (a, b) => a.map((x, i) => x == null || b[i] == null ? null : x - b[i]);
  const hh = (B, n, f = 'h') => B.map((_, i) => { if (i < n - 1) return null; let m = -Infinity; for (let j = i - n + 1; j <= i; j++) m = Math.max(m, B[j][f]); return m; });
  const ll = (B, n, f = 'l') => B.map((_, i) => { if (i < n - 1) return null; let m = Infinity; for (let j = i - n + 1; j <= i; j++) m = Math.min(m, B[j][f]); return m; });
  const sdev = (a, n) => a.map((_, i) => { if (i < n - 1) return null; let s = 0, q = 0; for (let j = i - n + 1; j <= i; j++) { s += a[j]; q += a[j] * a[j]; } const m = s / n; return Math.sqrt(Math.max(0, q / n - m * m)); });
  const C = B => B.map(b => b.c), HL2 = B => B.map(b => (b.h + b.l) / 2), TP = B => B.map(b => (b.h + b.l + b.c) / 3);
  const smaN = (a, n) => { const o = new Array(a.length).fill(null); let s = 0, k = 0; for (let i = 0; i < a.length; i++) { if (a[i] == null) { s = 0; k = 0; continue; } s += a[i]; k++; if (k > n) s -= a[i - n]; if (k >= n) o[i] = s / n; } return o; }; // tåler null-start
  const COL = { blue: '#2962ff', orange: '#ff9800', purple: '#9c27b0', red: '#f23645', green: '#089981', teal: '#00bcd4', pink: '#e91e63', grey: '#787b86', yellow: '#fdd835' };
  const L = (n, v, c, x) => Object.assign({ n, v, c }, x || {});

  const DEFS = [
    // ---------------------------------------------------------------- trend (i grafen)
    { id: 'sma', n: 'Glidende snitt (SMA)', s: 'sma simple moving average ma glidende gjennomsnitt snitt', cat: 'Trend', t: 'ov', p: [['n', 'Lengde', 50]], calc: (B, p) => ({ lines: [L(`SMA ${p.n}`, sma(C(B), p.n), COL.blue)] }) },
    { id: 'ema', n: 'Eksponentielt glidende snitt (EMA)', s: 'ema exponential moving average glidende', cat: 'Trend', t: 'ov', p: [['n', 'Lengde', 21]], calc: (B, p) => ({ lines: [L(`EMA ${p.n}`, ema(C(B), p.n), COL.orange)] }) },
    { id: 'wma', n: 'Vektet glidende snitt (WMA)', s: 'wma weighted moving average', cat: 'Trend', t: 'ov', p: [['n', 'Lengde', 20]], calc: (B, p) => ({ lines: [L(`WMA ${p.n}`, wma(C(B), p.n), COL.teal)] }) },
    { id: 'hma', n: 'Hull-snitt (HMA)', s: 'hma hull moving average', cat: 'Trend', t: 'ov', p: [['n', 'Lengde', 55]], calc: (B, p) => { const c = C(B), a = wma(c, Math.max(1, Math.round(p.n / 2))), b = wma(c, p.n), d = a.map((x, i) => x == null || b[i] == null ? null : 2 * x - b[i]); return { lines: [L(`HMA ${p.n}`, wmaN(d, Math.max(1, Math.round(Math.sqrt(p.n)))), COL.pink)] }; } },
    { id: 'emax', n: 'EMA-kryss (9/21)', s: 'ema cross crossover kryss golden death', cat: 'Trend', t: 'ov', p: [['a', 'Rask', 9], ['b', 'Treg', 21]], calc: (B, p) => ({ lines: [L(`EMA ${p.a}`, ema(C(B), p.a), COL.green), L(`EMA ${p.b}`, ema(C(B), p.b), COL.red)] }) },
    { id: 'ichi', n: 'Ichimoku-sky', s: 'ichimoku cloud kumo tenkan kijun senkou', cat: 'Trend', t: 'ov', p: [['a', 'Tenkan', 9], ['b', 'Kijun', 26], ['c', 'Senkou B', 52]],
      calc: (B, p, h) => { const mid = n => { const H2 = hh(B, n), L2 = ll(B, n); return H2.map((x, i) => x == null ? null : (x + L2[i]) / 2); }, tk = mid(p.a), kj = mid(p.b), sb = mid(p.c), sa = tk.map((x, i) => x == null || kj[i] == null ? null : (x + kj[i]) / 2);
        return { lines: [L('Tenkan', tk, COL.blue, { w: 1 }), L('Kijun', kj, COL.red, { w: 1 }), L('Senkou A', sa, COL.green, { w: 1, shift: p.b }), L('Senkou B', sb, COL.red, { w: 1, shift: p.b, dash: 1 })] }; } },
    { id: 'st', n: 'Supertrend', s: 'supertrend atr trend stop', cat: 'Trend', t: 'ov', p: [['n', 'ATR-lengde', 10], ['m', 'Faktor', 3]],
      calc: (B, p) => { const A = RG.atr(B, p.n), out = new Array(B.length).fill(null), col = []; let up = null, dn = null, dir = 1;
        for (let i = 0; i < B.length; i++) { if (A[i] == null) { col.push(null); continue; } const m = (B[i].h + B[i].l) / 2, u = m + p.m * A[i], l = m - p.m * A[i];
          dn = dn == null || l > dn || B[i - 1].c < dn ? l : dn; up = up == null || u < up || B[i - 1].c > up ? u : up;
          if (dir === 1 && B[i].c < dn) dir = -1; else if (dir === -1 && B[i].c > up) dir = 1; out[i] = dir === 1 ? dn : up; col.push(dir === 1 ? COL.green : COL.red); }
        return { lines: [L('Supertrend', out, COL.green, { cols: col })] }; } },
    { id: 'psar', n: 'Parabolsk SAR', s: 'psar parabolic sar stop and reverse', cat: 'Trend', t: 'ov', p: [['a', 'Start', 0.02], ['m', 'Maks', 0.2]],
      calc: (B, p) => { const o = new Array(B.length).fill(null); if (B.length < 3) return { lines: [] }; let up = B[1].c >= B[0].c, sar = up ? B[0].l : B[0].h, ep = up ? B[0].h : B[0].l, af = p.a;
        for (let i = 1; i < B.length; i++) { sar = sar + af * (ep - sar); if (up) { sar = Math.min(sar, B[i - 1].l, i > 1 ? B[i - 2].l : B[i - 1].l); if (B[i].l < sar) { up = false; sar = ep; ep = B[i].l; af = p.a; } else if (B[i].h > ep) { ep = B[i].h; af = Math.min(p.m, af + p.a); } }
          else { sar = Math.max(sar, B[i - 1].h, i > 1 ? B[i - 2].h : B[i - 1].h); if (B[i].h > sar) { up = true; sar = ep; ep = B[i].h; af = p.a; } else if (B[i].l < ep) { ep = B[i].l; af = Math.min(p.m, af + p.a); } } o[i] = sar; }
        return { lines: [L('SAR', o, COL.blue, { kind: 'dots' })] }; } },
    { id: 'lr', n: 'Lineær regresjonskanal', s: 'linear regression channel regresjon', cat: 'Trend', t: 'ov', p: [['n', 'Lengde', 100], ['k', 'Std.avvik', 2]],
      calc: (B, p) => { const n = Math.min(p.n, B.length), c = C(B), s = B.length - n, mid = new Array(B.length).fill(null); let sx = 0, sy = 0, sxy = 0, sxx = 0;
        for (let i = 0; i < n; i++) { sx += i; sy += c[s + i]; sxy += i * c[s + i]; sxx += i * i; } const b = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), a = (sy - b * sx) / n; let e = 0;
        for (let i = 0; i < n; i++) { mid[s + i] = a + b * i; e += (c[s + i] - mid[s + i]) ** 2; } const d = Math.sqrt(e / n) * p.k;
        return { lines: [L('Midt', mid, COL.blue, { w: 1 }), L('Øvre', mid.map(x => x == null ? null : x + d), COL.red, { w: 1 }), L('Nedre', mid.map(x => x == null ? null : x - d), COL.green, { w: 1 })] }; } },
    // ---------------------------------------------------------------- volatilitet (i grafen)
    { id: 'bb', n: 'Bollinger-bånd', s: 'bollinger bands bb volatilitet bånd', cat: 'Volatilitet', t: 'ov', p: [['n', 'Lengde', 20], ['k', 'Std.avvik', 2]],
      calc: (B, p) => { const c = C(B), m = sma(c, p.n), d = sdev(c, p.n); return { lines: [L('Midt', m, COL.orange, { w: 1 }), L('Øvre', m.map((x, i) => x == null ? null : x + p.k * d[i]), COL.blue, { w: 1 }), L('Nedre', m.map((x, i) => x == null ? null : x - p.k * d[i]), COL.blue, { w: 1 })] }; } },
    { id: 'kc', n: 'Keltner-kanaler', s: 'keltner channels kc atr', cat: 'Volatilitet', t: 'ov', p: [['n', 'Lengde', 20], ['m', 'ATR-faktor', 2]],
      calc: (B, p) => { const m = ema(C(B), p.n), A = RG.atr(B, p.n); return { lines: [L('Midt', m, COL.blue, { w: 1 }), L('Øvre', m.map((x, i) => x == null || A[i] == null ? null : x + p.m * A[i]), COL.teal, { w: 1 }), L('Nedre', m.map((x, i) => x == null || A[i] == null ? null : x - p.m * A[i]), COL.teal, { w: 1 })] }; } },
    { id: 'dc', n: 'Donchian-kanaler', s: 'donchian channels breakout turtle', cat: 'Volatilitet', t: 'ov', p: [['n', 'Lengde', 20]],
      calc: (B, p) => { const H2 = hh(B, p.n), L2 = ll(B, p.n); return { lines: [L('Øvre', H2, COL.blue, { w: 1 }), L('Midt', H2.map((x, i) => x == null ? null : (x + L2[i]) / 2), COL.orange, { w: 1, dash: 1 }), L('Nedre', L2, COL.blue, { w: 1 })] }; } },
    { id: 'vwap', n: 'VWAP (per dag)', s: 'vwap volume weighted average price', cat: 'Volum', t: 'ov', p: [], calc: B => ({ lines: [L('VWAP', RG.vwap(B), COL.purple)] }) },
    // ---------------------------------------------------------------- krypto (i grafen)
    { id: 'bmsb', n: 'Bull Market Support Band', s: 'bull market support band bmsb 20w sma 21w ema krypto', cat: 'Krypto', t: 'ov', p: [], tf: '1d',
      calc: B => ({ lines: [L('20W SMA', sma(C(B), 140), COL.red), L('21W EMA', ema(C(B), 147), COL.green)] }), note: 'Dagsgraf: 140 og 147 dager ≈ 20 og 21 uker' },
    { id: 'pic', n: 'Pi Cycle Top', s: 'pi cycle top 111 350 krypto syklustopp', cat: 'Krypto', t: 'ov', p: [], tf: '1d', calc: B => { const c = C(B); return { lines: [L('111d SMA', sma(c, 111), COL.orange), L('2 × 350d SMA', sma(c, 350).map(x => x == null ? null : 2 * x), COL.green)] }; } },
    { id: 'mayer', n: 'Mayer Multiple', s: 'mayer multiple 200 dma krypto', cat: 'Krypto', t: 'pane', p: [], tf: '1d', calc: B => { const c = C(B), m = sma(c, 200); return { lines: [L('Mayer', c.map((x, i) => m[i] ? x / m[i] : null), COL.orange)], levels: [1, 2.4] }; } },
    // ---------------------------------------------------------------- momentum (panel)
    { id: 'rsi', n: 'Relativ styrke-indeks (RSI)', s: 'rsi relative strength index momentum overkjøpt oversolgt', cat: 'Momentum', t: 'pane', p: [['n', 'Lengde', 14]], calc: (B, p) => ({ lines: [L(`RSI ${p.n}`, RG.rsi(C(B), p.n), COL.purple)], levels: [70, 50, 30], range: [0, 100] }) },
    { id: 'macd', n: 'MACD', s: 'macd moving average convergence divergence momentum', cat: 'Momentum', t: 'pane', p: [['a', 'Rask', 12], ['b', 'Treg', 26], ['c', 'Signal', 9]],
      calc: (B, p) => { const M = RG.macd(C(B), p.a, p.b, p.c); return { lines: [L('Histogram', M.hist, COL.teal, { kind: 'hist', cols: M.hist.map((x, i) => x == null ? null : x >= 0 ? (M.hist[i - 1] != null && x < M.hist[i - 1] ? '#26a69a88' : '#26a69a') : (M.hist[i - 1] != null && x > M.hist[i - 1] ? '#ef535088' : '#ef5350')) }), L('MACD', M.macd, COL.blue), L('Signal', M.signal, COL.orange)], levels: [0] }; } },
    { id: 'stoch', n: 'Stokastisk oscillator', s: 'stochastic stoch oscillator %k %d', cat: 'Momentum', t: 'pane', p: [['n', '%K', 14], ['k', 'Glatting %K', 3], ['d', '%D', 3]],
      calc: (B, p) => { const H2 = hh(B, p.n), L2 = ll(B, p.n), raw = B.map((b, i) => H2[i] == null || H2[i] === L2[i] ? null : 100 * (b.c - L2[i]) / (H2[i] - L2[i])), k = smaN(raw, p.k); return { lines: [L('%K', k, COL.blue), L('%D', smaN(k, p.d), COL.orange)], levels: [80, 20], range: [0, 100] }; } },
    { id: 'srsi', n: 'Stokastisk RSI', s: 'stochastic rsi stoch rsi', cat: 'Momentum', t: 'pane', p: [['n', 'RSI', 14], ['s', 'Stoch', 14], ['k', '%K', 3], ['d', '%D', 3]],
      calc: (B, p) => { const r = RG.rsi(C(B), p.n), raw = r.map((x, i) => { if (x == null || i < p.s - 1) return null; let lo = Infinity, hi = -Infinity; for (let j = i - p.s + 1; j <= i; j++) { if (r[j] == null) return null; lo = Math.min(lo, r[j]); hi = Math.max(hi, r[j]); } return hi === lo ? 0 : 100 * (x - lo) / (hi - lo); }), k = smaN(raw, p.k);
        return { lines: [L('%K', k, COL.blue), L('%D', smaN(k, p.d), COL.orange)], levels: [80, 20], range: [0, 100] }; } },
    { id: 'cci', n: 'Commodity Channel Index (CCI)', s: 'cci commodity channel index', cat: 'Momentum', t: 'pane', p: [['n', 'Lengde', 20]],
      calc: (B, p) => { const tp = TP(B), m = sma(tp, p.n), o = tp.map((x, i) => { if (m[i] == null) return null; let md = 0; for (let j = i - p.n + 1; j <= i; j++) md += Math.abs(tp[j] - m[i]); md /= p.n; return md ? (x - m[i]) / (0.015 * md) : 0; }); return { lines: [L(`CCI ${p.n}`, o, COL.teal)], levels: [100, 0, -100] }; } },
    { id: 'wr', n: 'Williams %R', s: 'williams %r percent range', cat: 'Momentum', t: 'pane', p: [['n', 'Lengde', 14]], calc: (B, p) => { const H2 = hh(B, p.n), L2 = ll(B, p.n); return { lines: [L('%R', B.map((b, i) => H2[i] == null || H2[i] === L2[i] ? null : -100 * (H2[i] - b.c) / (H2[i] - L2[i])), COL.purple)], levels: [-20, -80], range: [-100, 0] }; } },
    { id: 'roc', n: 'Endringstakt (ROC)', s: 'roc rate of change momentum endring', cat: 'Momentum', t: 'pane', p: [['n', 'Lengde', 12]], calc: (B, p) => ({ lines: [L(`ROC ${p.n}`, B.map((b, i) => i >= p.n ? 100 * (b.c / B[i - p.n].c - 1) : null), COL.blue)], levels: [0] }) },
    { id: 'mom', n: 'Momentum', s: 'momentum mom', cat: 'Momentum', t: 'pane', p: [['n', 'Lengde', 10]], calc: (B, p) => ({ lines: [L(`Mom ${p.n}`, B.map((b, i) => i >= p.n ? b.c - B[i - p.n].c : null), COL.blue)], levels: [0] }) },
    { id: 'ao', n: 'Awesome Oscillator', s: 'ao awesome oscillator bill williams', cat: 'Momentum', t: 'pane', p: [], calc: B => { const m = HL2(B), a = sub(sma(m, 5), sma(m, 34)); return { lines: [L('AO', a, COL.green, { kind: 'hist', cols: a.map((x, i) => x == null ? null : i && a[i - 1] != null && x < a[i - 1] ? '#ef5350' : '#26a69a') })], levels: [0] }; } },
    { id: 'trix', n: 'TRIX', s: 'trix triple exponential', cat: 'Momentum', t: 'pane', p: [['n', 'Lengde', 18]], calc: (B, p) => { const e3 = emaN(emaN(ema(C(B), p.n), p.n), p.n); return { lines: [L(`TRIX ${p.n}`, e3.map((x, i) => x == null || e3[i - 1] == null ? null : 1e4 * (x / e3[i - 1] - 1)), COL.pink)], levels: [0] }; } },
    // ---------------------------------------------------------------- trendstyrke og volatilitet (panel)
    { id: 'adx', n: 'ADX / DMI', s: 'adx dmi directional movement trendstyrke +di -di', cat: 'Trend', t: 'pane', p: [['n', 'Lengde', 14]], calc: (B, p) => { const A = RG.adx(B, p.n); return { lines: [L('ADX', A.adx, COL.red), L('+DI', A.pdi, COL.green, { w: 1 }), L('−DI', A.mdi, COL.orange, { w: 1 })], levels: [25, 20] }; } },
    { id: 'atr', n: 'Gjennomsnittlig sann rekkevidde (ATR)', s: 'atr average true range volatilitet', cat: 'Volatilitet', t: 'pane', p: [['n', 'Lengde', 14]], calc: (B, p) => ({ lines: [L(`ATR ${p.n}`, RG.atr(B, p.n), COL.red)] }) },
    { id: 'atrp', n: 'ATR i prosent av kurs', s: 'atr % percent prosent volatilitet', cat: 'Volatilitet', t: 'pane', p: [['n', 'Lengde', 14]], calc: (B, p) => { const A = RG.atr(B, p.n); return { lines: [L('ATR %', A.map((v, i) => v == null ? null : 100 * v / B[i].c), COL.red)] }; } },
    { id: 'bbp', n: 'Bollinger %B', s: 'bollinger %b percent b', cat: 'Volatilitet', t: 'pane', p: [['n', 'Lengde', 20], ['k', 'Std.avvik', 2]], calc: (B, p) => { const c = C(B), m = sma(c, p.n), d = sdev(c, p.n); return { lines: [L('%B', c.map((x, i) => m[i] == null || !d[i] ? null : (x - (m[i] - p.k * d[i])) / (2 * p.k * d[i])), COL.teal)], levels: [1, 0.5, 0] }; } },
    { id: 'bbw', n: 'Bollinger-båndbredde', s: 'bollinger bandwidth bbw squeeze klem', cat: 'Volatilitet', t: 'pane', p: [['n', 'Lengde', 20], ['k', 'Std.avvik', 2]], calc: (B, p) => { const c = C(B), m = sma(c, p.n), d = sdev(c, p.n); return { lines: [L('BBW', m.map((x, i) => x == null ? null : 100 * 2 * p.k * d[i] / x), COL.blue)] }; } },
    { id: 'hv', n: 'Historisk volatilitet', s: 'historical volatility hv realisert volatilitet', cat: 'Volatilitet', t: 'pane', p: [['n', 'Lengde', 30]],
      calc: (B, p, h) => { const r = B.map((b, i) => i ? Math.log(b.c / B[i - 1].c) : null), ann = Math.sqrt(h.perYear), o = r.map((_, i) => { if (i < p.n) return null; let s = 0, q = 0; for (let j = i - p.n + 1; j <= i; j++) { s += r[j]; q += r[j] * r[j]; } const m = s / p.n; return 100 * Math.sqrt(Math.max(0, (q - p.n * m * m) / (p.n - 1))) * ann; }); return { lines: [L(`HV ${p.n}`, o, COL.orange)] }; } },
    // ---------------------------------------------------------------- volum (panel)
    { id: 'volp', n: 'Volum (eget panel)', s: 'volume volum vol', cat: 'Volum', t: 'pane', p: [['n', 'Snitt', 20]], calc: (B, p) => { const v = B.map(b => b.qv || b.v || 0); return { lines: [L('Volum', v, COL.blue, { kind: 'hist', cols: B.map(b => b.c >= b.o ? '#26a69a88' : '#ef535088') }), L(`Snitt ${p.n}`, sma(v, p.n), COL.orange, { w: 1 })] }; } },
    { id: 'obv', n: 'On-Balance Volume (OBV)', s: 'obv on balance volume', cat: 'Volum', t: 'pane', p: [], calc: B => { let s = 0; return { lines: [L('OBV', B.map((b, i) => { if (i) s += b.c > B[i - 1].c ? (b.v || 0) : b.c < B[i - 1].c ? -(b.v || 0) : 0; return s; }), COL.blue)] }; } },
    { id: 'mfi', n: 'Money Flow Index (MFI)', s: 'mfi money flow index', cat: 'Volum', t: 'pane', p: [['n', 'Lengde', 14]],
      calc: (B, p) => { const tp = TP(B), o = tp.map((_, i) => { if (i < p.n) return null; let pos = 0, neg = 0; for (let j = i - p.n + 1; j <= i; j++) { const f = tp[j] * (B[j].v || 0); if (tp[j] > tp[j - 1]) pos += f; else if (tp[j] < tp[j - 1]) neg += f; } return neg ? 100 - 100 / (1 + pos / neg) : 100; }); return { lines: [L(`MFI ${p.n}`, o, COL.purple)], levels: [80, 20], range: [0, 100] }; } },
    { id: 'cmf', n: 'Chaikin Money Flow (CMF)', s: 'cmf chaikin money flow', cat: 'Volum', t: 'pane', p: [['n', 'Lengde', 20]],
      calc: (B, p) => { const mf = B.map(b => b.h === b.l ? 0 : ((b.c - b.l) - (b.h - b.c)) / (b.h - b.l) * (b.v || 0)), o = B.map((_, i) => { if (i < p.n - 1) return null; let a = 0, v = 0; for (let j = i - p.n + 1; j <= i; j++) { a += mf[j]; v += B[j].v || 0; } return v ? a / v : 0; }); return { lines: [L(`CMF ${p.n}`, o, COL.green, { kind: 'hist', cols: o.map(x => x == null ? null : x >= 0 ? '#26a69a' : '#ef5350') })], levels: [0] }; } }
  ];
  function wmaN(a, n) { const o = new Array(a.length).fill(null), d = n * (n + 1) / 2; for (let i = 0; i < a.length; i++) { if (i < n - 1) continue; let s = 0, ok = true; for (let j = 0; j < n; j++) { if (a[i - j] == null) { ok = false; break; } s += a[i - j] * (n - j); } if (ok) o[i] = s / d; } return o; }
  function emaN(a, n) { const o = new Array(a.length).fill(null), k = 2 / (n + 1); let e = null; for (let i = 0; i < a.length; i++) { if (a[i] == null) continue; e = e == null ? a[i] : a[i] * k + e * (1 - k); o[i] = e; } return o; }
  const byId = Object.fromEntries(DEFS.map(d => [d.id, d]));
  const label = (d, p) => { const v = d.p.map(x => p[x[0]]); return d.id === 'sma' || d.id === 'ema' || d.id === 'wma' || d.id === 'hma' ? `${d.id.toUpperCase()} ${v[0]}` : `${d.n.replace(/ \(.*\)$/, '').replace(/^.*\((\w+)\)$/, '$1')}${v.length ? ' ' + v.join(' ') : ''}`; };
  const short = d => (d.n.match(/\(([^)]+)\)$/) || [])[1] || d.n;
  const IND = { DEFS, byId, label: (d, p) => `${short(d)}${d.p.length ? ' ' + d.p.map(x => p[x[0]]).join(' ') : ''}`, defaults: d => Object.fromEntries(d.p.map(x => [x[0], x[2]])), CATS: ['Trend', 'Momentum', 'Volatilitet', 'Volum', 'Krypto'] };
  void label;
  root.IND = IND;
})(window);
