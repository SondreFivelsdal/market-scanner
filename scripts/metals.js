// Gull og sølv til Graf-siden: ekte OHLC-lys fra Yahoo Finance (COMEX-futures GC=F og SI=F, USD per unse).
// Binance spot har ikke metaller, så disse hentes her i byggesteget og skrives til site/data/metals.json.
// Tidsrammer: 1d fra 2000, 1h de siste 730 dagene og 15m de siste 60 dagene (det Yahoo tilbyr). 4t, uke og måned settes sammen i nettleseren.
// Kjøres i GitHub Actions hvert kvarter. Mangler en tidsramme, beholdes forrige fil for den.
'use strict';
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'site', 'data', 'metals.json');
const UA = { 'user-agent': 'Mozilla/5.0 (market-scanner; +https://github.com/SondreFivelsdal/market-scanner)', accept: 'application/json' };
const SYM = { GOLD: 'GC=F', SILVER: 'SI=F' };
const TF = { '1d': 'period1=946684800&period2=' + Math.floor(Date.now() / 1000), '1h': 'range=730d', '15m': 'range=60d' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url) {
  let e; for (let i = 0; i < 3; i++) { const c = new AbortController(), to = setTimeout(() => c.abort(), 30000);
    try { const r = await fetch(url, { headers: UA, signal: c.signal }); if (r.ok) return r.json(); e = new Error('HTTP ' + r.status); } catch (x) { e = x; } finally { clearTimeout(to); } await sleep(2000 * (i + 1)); }
  throw e;
}
const dp = { GOLD: 2, SILVER: 3 };
async function series(k, tf) {
  const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(SYM[k])}?${TF[tf]}&interval=${tf}`);
  const r = j.chart && j.chart.result && j.chart.result[0]; if (!r || !r.timestamp) throw new Error('tomt svar');
  const q = r.indicators.quote[0], f = 10 ** dp[k], R = v => Math.round(v * f) / f, out = [];
  for (let i = 0; i < r.timestamp.length; i++) { const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i]; if ([o, h, l, c].some(v => v == null || !isFinite(v) || v <= 0)) continue;
    let t = r.timestamp[i] * 1000; if (tf === '1d') t = Math.floor(t / 864e5) * 864e5; // daglys: midnatt UTC, som Binance
    if (out.length && out[out.length - 1][0] >= t) continue; out.push([t, R(o), R(Math.max(h, o, c)), R(Math.min(l, o, c)), R(c), Math.round(q.volume[i] || 0)]); }
  return { B: out, cur: r.meta && r.meta.regularMarketPrice, time: r.meta && r.meta.regularMarketTime };
}
(async () => {
  let prev = {}; try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch (e) { /* første gang */ }
  const out = { built: new Date().toISOString(), src: 'Yahoo Finance (COMEX-futures GC=F og SI=F, USD per unse)', names: { GOLD: 'Gull', SILVER: 'Sølv' } };
  for (const k of Object.keys(SYM)) { out[k] = {};
    for (const tf of Object.keys(TF)) { try { const s = await series(k, tf); out[k][tf] = s.B; if (tf === '15m') out[k].at = s.time ? s.time * 1000 : null; console.log(k, tf, s.B.length, 'lys'); }
      catch (e) { console.log(k, tf, 'mangler:', e.message); if (prev[k] && prev[k][tf]) out[k][tf] = prev[k][tf]; } await sleep(800); } }
  if (!Object.keys(SYM).some(k => out[k]['1d'] && out[k]['1d'].length)) { console.log('Ingen metalldata – beholder forrige fil'); return; }
  fs.writeFileSync(OUT, JSON.stringify(out)); console.log('metals.json', Math.round(fs.statSync(OUT).size / 1024), 'kB');
})().catch(e => { console.error(e); process.exitCode = 0; });
