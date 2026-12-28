// Writes one reading per minute to recorder/data. Usage: node recorder/record.mjs [--status]
//   minutes/YYYY-MM-DD.jsonl  live pool price per share, share rate, perp mark price and halts for our stocks
//   candles/SYMBOL.csv        1-minute perp closes; back-filled up to about 3 days after a gap
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { STOCKS } from '../core/stocks.js';
import { activeHalt, candleRows, halts, perps, pool, poolPrices, rates } from '../core/sources.js';
import { lastTime, newRows, summary } from './store.js';

const dir = fileURLToPath(new URL('./data/', import.meta.url));
for (const d of ['minutes', 'candles']) mkdirSync(dir + d, { recursive: true });
const statusFile = dir + 'status.json', poolFile = dir + 'pools.json';
const load = (f, empty) => { try { return JSON.parse(readFileSync(f)); } catch { return empty; } };
const readings = () => readdirSync(dir + 'minutes').filter((f) => f.endsWith('.jsonl')).sort().map((f) => readFileSync(`${dir}minutes/${f}`, 'utf8'));
const clock = () => new Date().toLocaleTimeString('en-GB');

if (process.argv.includes('--status')) {
  const s = summary(readings());
  if (!s.count) console.log('Nothing recorded yet.');
  else {
    console.log(`Minutes recorded  ${s.count}\nFirst             ${new Date(s.first).toLocaleString()}\nLast              ${new Date(s.last).toLocaleString()}\nCoverage          ${(s.coverage * 100).toFixed(1)}%\nLongest gap       ${s.longestGap} minutes`);
    for (const { symbol } of STOCKS) { const f = `${dir}candles/${symbol}.csv`; if (existsSync(f)) console.log(`  ${symbol.padEnd(6)}${readFileSync(f, 'utf8').trim().split('\n').length} perp candles`); }
  }
  process.exit();
}

// A held local port is the lock: it frees itself if the program dies.
// A second copy stands by and takes over, so there is never more than one writer.
const hold = () => new Promise((ok, no) => { const l = createServer(); l.once('error', no); l.listen(8096, '127.0.0.1', ok); });
for (let told = false; ;) {
  try { await hold(); break; } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    if (!told) { console.log('Another recorder is running. Standing by to take over if it stops.'); told = true; }
    await new Promise((r) => setTimeout(r, 5000));
  }
}

let pools = load(poolFile, {});
async function choosePools() {
  // Keep the same pool for the whole recording, so the series stays comparable.
  for (const s of STOCKS) if (!pools[s.symbol]) { try { const p = await pool(s.token); if (p) pools[s.symbol] = p.url.split('/').pop(); } catch { /* tried again next minute */ } }
  writeFileSync(poolFile, JSON.stringify(pools, null, 1));
}
async function backfill() {
  for (const { symbol } of STOCKS) {
    const f = `${dir}candles/${symbol}.csv`;
    try {
      const after = existsSync(f) ? lastTime(readFileSync(f, 'utf8')) : 0;
      const rows = newRows(await candleRows(symbol, '1m', Math.max(after, Date.now() - 83 * 36e5)), after, Date.now());
      if (rows.length) appendFileSync(f, rows.map((r) => r.join(',') + '\n').join(''));
    } catch (e) { console.log(`${clock()}  candles ${symbol}: ${e.message}`); }
  }
}
const old = summary(readings()); let first = old.first, count = old.count, busy = false;
async function minute() {
  if (busy) return; busy = true;
  try {
    if (Object.keys(pools).length < STOCKS.length) await choosePools();
    const t = Date.now(), [p, q, h, x] = await Promise.allSettled([perps(), poolPrices(Object.values(pools)), halts(), rates(STOCKS.map((s) => s.token))]);
    const row = { t, perp: {}, pool: {}, rate: {}, halt: null };
    for (const { symbol, token } of STOCKS) {
      const rate = x.status === 'fulfilled' && x.value[token.toLowerCase()]; if (rate) row.rate[symbol] = rate;
      if (p.status === 'fulfilled' && p.value[symbol]) row.perp[symbol] = p.value[symbol];
      const price = q.status === 'fulfilled' && q.value[pools[symbol]?.toLowerCase()]; if (price && rate) row.pool[symbol] = price / rate;
    }
    // null means the feed failed; {} means it answered and none of ours are halted.
    if (h.status === 'fulfilled') { row.halt = {}; for (const { symbol } of STOCKS) { const x = activeHalt(h.value, symbol, t); if (x) row.halt[symbol] = x.code; } }
    const failed = [['perp', p], ['pool', q], ['halt', h], ['rate', x]].filter(([, r]) => r.status === 'rejected').map(([k, r]) => `${k} (${r.reason.message})`);
    if (failed.length < 4) {
      appendFileSync(`${dir}minutes/${new Date(t).toISOString().slice(0, 10)}.jsonl`, JSON.stringify(row) + '\n');
      first ??= t; count++; writeFileSync(statusFile, JSON.stringify({ first, last: t, count }));
    }
    console.log(`${clock()}  ${Object.keys(row.perp).length} perps, ${Object.keys(row.pool).length} pools, ${count} minutes${failed.length ? `, failed: ${failed.join(', ')}` : ''}`);
  } catch (e) { console.log(`${clock()}  ${e.message}`); } finally { busy = false; }
}
console.log('Recording once a minute. Leave this window open. Ctrl+C to stop.');
const tick = () => { minute(); setTimeout(tick, 60e3 - (Date.now() % 60e3)); };
tick(); backfill(); setInterval(backfill, 6 * 36e5);
