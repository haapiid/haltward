// Replays the downloaded history and writes backtest/results.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { PARAMS } from '../core/model.js';
import { parseCandles } from '../recorder/store.js';
import { replay, gaps, quantile, resample } from './replay.js';
const read = (n) => JSON.parse(readFileSync(new URL(`./data/${n}.json`, import.meta.url)));
const perps = read('perps'), pools = read('pools'), days = Object.values(read('halts'));
const halts = { daysRead: days.length, total: days.reduce((a, d) => a + d.total, 0), ours: days.flatMap((d) => d.ours) };
const YEAR = 365 * 86400, iso = (t) => new Date(t).toISOString().slice(0, 10);

const CASES = {
  'Flat 0.30%': { rule: 'flat' },
  'Flat 1.00%': { rule: 'flat', p: { ...PARAMS, baseFee: 0.01 } },
  'Haltward': {},
  'Haltward, price one candle late': { lag: 1 },
};
function group(iv, cases) {
  const rowsOf = Object.entries(perps).filter(([, v]) => v[iv]?.length > 100);
  const res = Object.entries(cases).map(([name, o]) => {
    const per = rowsOf.map(([symbol, v]) => ({ symbol, ...replay(v[iv], o) }));
    const sum = (k) => per.reduce((a, x) => a + x[k], 0);
    return { name, botPerYear: sum('bot') / sum('seconds') * YEAR, auctions: sum('auctions'), raised: sum('raisedSeconds') / sum('seconds'),
      bySymbol: Object.fromEntries(per.map((x) => [x.symbol, Math.round(x.bot / x.seconds * YEAR)])) };
  });
  const t = rowsOf.flatMap(([, v]) => [v[iv][0][0], v[iv].at(-1)[0]]);
  return { from: iso(Math.min(...t)), to: iso(Math.max(...t)), stocks: rowsOf.length, cases: res };
}
const sweep = Object.fromEntries([0.004, 0.005, 0.0075, 0.01, 0.02].map((g) => [`Trigger ${(g * 100).toFixed(2)}%`, { p: { ...PARAMS, watchGap: g } }]));
const real = Object.entries(pools).filter(([, p]) => p.rows.length).map(([symbol, p]) => {
  const g = gaps(p.rows, perps[symbol]['1h']), a = g.map((x) => Math.abs(x.gap));
  const top = g.reduce((m, x) => (Math.abs(x.gap) > Math.abs(m.gap) ? x : m), g[0]);
  return { symbol, hours: a.length, from: iso(g[0].t), median: quantile(a, .5), p95: quantile(a, .95), max: top.gap, maxAt: new Date(top.t).toISOString(), watchShare: a.filter((x) => x >= PARAMS.watchGap).length / a.length };
});
// Same days, same prices, coarser and coarser: does the answer survive?
// Uses the recorder's candles once they reach further back than the download.
const saved = (s) => { try { return parseCandles(readFileSync(new URL(`../recorder/data/candles/${s}.csv`, import.meta.url), 'utf8')); } catch { return []; } };
const fineRows = Object.entries(perps).map(([s, v]) => { const r = saved(s); return r.length > v['1m'].length ? r : v['1m']; });
const steps = [1, 5, 15, 60].map((minutes) => {
  const take = (o) => fineRows.reduce((a, r) => a + replay(resample(r, minutes), o).bot, 0) / fineRows.length;
  return { minutes, flat: take({ rule: 'flat' }), guard: take({}) };
});
const times = fineRows.flatMap((r) => [r[0][0], r.at(-1)[0]]);
const results = { made: new Date().toISOString(), tvl: 1e6, params: PARAMS,
  fine: group('5m', CASES), long: group('1h', CASES), sweep: group('5m', sweep), real,
  resolution: { from: iso(Math.min(...times)), to: iso(Math.max(...times)), steps },
  halts: { daysRead: halts.daysRead, total: halts.total, ours: halts.ours } };
writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify(results, null, 1));

const usd = (x) => '$' + Math.round(x).toLocaleString('en-US'), pc = (x) => (x * 100).toFixed(2) + '%';
for (const [t, g] of [['5-minute prices', results.fine], ['Hourly prices', results.long], ['Trigger sweep, 5-minute', results.sweep]]) {
  console.log(`\n${t}, ${g.from} to ${g.to}, ${g.stocks} stocks. Bots take per $1M pool per year:`);
  for (const c of g.cases) console.log(`  ${c.name.padEnd(34)}${usd(c.botPerYear).padStart(9)}   auctions ${String(c.auctions).padStart(5)}   fee raised ${pc(c.raised)}`);
}
console.log('\nReal pools against the perp (hourly):');
for (const r of real) console.log(`  ${r.symbol.padEnd(6)} from ${r.from} ${String(r.hours).padStart(5)}h  median ${pc(r.median)}  p95 ${pc(r.p95)}  max ${pc(r.max)} at ${r.maxAt.slice(0, 16)}  over 0.75% ${pc(r.watchShare)}`);
console.log(`\nSame window ${results.resolution.from} to ${results.resolution.to}, average per $1M pool:`);
for (const s of steps) console.log(`  ${String(s.minutes).padStart(2)}-minute prices   flat ${usd(s.flat)}   Haltward ${usd(s.guard)}   cut ${pc(1 - s.guard / s.flat)}`);
console.log(`\nHalts: ${halts.total} over ${halts.daysRead} weekdays; on our board ${halts.ours.length}`);
for (const h of halts.ours) console.log(`  ${h.symbol} ${h.code} ${new Date(h.at).toISOString()} -> ${h.resumes ? new Date(h.resumes).toISOString() : '-'}`);
