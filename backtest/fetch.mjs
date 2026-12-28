// Downloads raw history into backtest/data and resumes where it stopped.
// Usage: node backtest/fetch.mjs [perps] [pools] [halts]   Delete backtest/data to start over.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { NETWORK, STOCKS } from '../core/stocks.js';
import { parseHalts, pool, rates } from '../core/sources.js';
const file = (n) => new URL(`./data/${n}.json`, import.meta.url);
mkdirSync(new URL('./data/', import.meta.url), { recursive: true });
const have = (n) => { try { return JSON.parse(readFileSync(file(n))); } catch { return {}; } };
const out = (n, v) => writeFileSync(file(n), JSON.stringify(v));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, o = {}, tries = 4) {
  for (let i = 1; ; i++) {
    try { const r = await fetch(url, { ...o, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; }
    catch (e) { if (i >= tries) throw e; await sleep(2000 * i); }
  }
}
const now = Date.now(), failed = [];
async function perps() {
  const all = have('perps');
  for (const s of STOCKS) for (const [iv, days] of [['1h', 209], ['5m', 18], ['1m', 4]]) {
    if (all[s.symbol]?.[iv]?.length) continue;
    try {
      const req = { coin: `xyz:${s.symbol}`, interval: iv, startTime: now - days * 864e5, endTime: now };
      const rows = await (await get('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req }) })).json();
      (all[s.symbol] ??= {})[iv] = rows.slice(0, -1).map((c) => [c.t, +c.c]); // last candle is still open
      out('perps', all);
    } catch (e) { failed.push(`perps ${s.symbol} ${iv}: ${e.message}`); }
    await sleep(300);
  }
}
async function pools() {
  const all = have('pools'), rate = await rates(STOCKS.map((s) => s.token)); // today's rate; dividends inside the window shift old prices a little
  for (const s of STOCKS) {
    if (all[s.symbol]?.rows.length) continue;
    try {
      const p = await pool(s.token), id = p.url.split('/').pop();
      const d = await (await get(`https://api.geckoterminal.com/api/v2/networks/${NETWORK.id}/pools/${id}/ohlcv/hour?aggregate=1&limit=1000&currency=usd&token=${s.token}`)).json();
      all[s.symbol] = { id, quote: p.quote, liquidity: p.liquidity, rows: d.data.attributes.ohlcv_list.map((c) => [c[0] * 1000, c[4] / rate[s.token.toLowerCase()]]).reverse() };
      out('pools', all);
    } catch (e) { failed.push(`pool ${s.symbol}: ${e.message}`); }
    await sleep(2500);
  }
}
async function halts() {
  const all = have('halts'), days = [], names = new Set(STOCKS.map((s) => s.symbol));
  for (let i = 1; i <= 208; i++) { const d = new Date(now - i * 864e5), k = d.toISOString().slice(0, 10); if (d.getUTCDay() % 6 && !all[k]) days.push(k); }
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (days.length) {
      const k = days.shift(), [y, m, d] = k.split('-');
      try {
        const list = parseHalts(await (await get(`https://www.nasdaqtrader.com/rss.aspx?feed=tradehalts&haltdate=${m}${d}${y}`, { headers: { 'user-agent': 'Mozilla/5.0' } })).text());
        all[k] = { total: list.length, ours: list.filter((h) => names.has(h.symbol)) }; out('halts', all);
      } catch (e) { failed.push(`halts ${k}: ${e.message}`); }
    }
  }));
}
const pick = process.argv.slice(2);
await Promise.all(Object.entries({ perps, pools, halts }).filter(([k]) => !pick.length || pick.includes(k)).map(([, f]) => f()));
console.log(failed.length ? `Failed, run again to retry:\n${failed.join('\n')}` : 'All read.');
