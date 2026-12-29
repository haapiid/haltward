import test from 'node:test';
import assert from 'node:assert/strict';
import { signal, simulate, arbitrage, PARAMS } from '../core/model.js';
import { newYork, parseHalts, activeHalt, pickPool, sessionOpen } from '../core/sources.js';
import { Monitor } from '../core/monitor.js';
import * as src from '../core/sources.js';

test('signal states', () => {
  assert.equal(signal({ pool: 100, perp: 100.1, exchange: 100 }).state, 'clear');
  assert.equal(signal({ pool: 100, perp: 102, exchange: 102 }).state, 'watch');
  assert.equal(signal({ pool: 103, perp: 103, exchange: 100 }).state, 'watch');
  assert.equal(signal({ pool: null, perp: 100, exchange: 100 }).state, 'unknown');
  const h = signal({ pool: 100, perp: 110, exchange: 100, halt: { code: 'T1' } });
  assert.equal(h.state, 'halt'); assert.ok(Math.abs(h.fee - 0.0909) < 0.001);
  assert.equal(signal({ pool: 100, perp: 1, halt: { code: 'T1' } }).fee, PARAMS.maxFee);
});
test('a 1% pool gets a wider limit', () => {
  const x = { pool: 101, perp: 100, exchange: 100 };
  assert.equal(signal({ ...x, poolFee: 0.01 }).state, 'clear'); assert.equal(signal({ ...x, poolFee: 0.003 }).state, 'watch');
  assert.equal(signal({ ...x, pool: 101.5, poolFee: 0.01 }).state, 'watch');
});
test('arbitrage matches the invariant by hand', () => {
  const L = 5e5 / 10, a = arbitrage(L, 100, 121, 0);
  assert.ok(Math.abs(a.profit - (L * (1 / 10 - 1 / 11) * 121 - L)) < 1e-6);
  assert.equal(arbitrage(L, 100, 100.2, 0.003), null);
  assert.ok(arbitrage(L, 100, 81, 0.003).profit > 0);
});
test('chosen trade size is the most profitable one', () => {
  const L = 5e4, fee = 0.01;
  for (const target of [110, 90]) {
    const best = arbitrage(L, 100, target, fee).profit;
    const at = (n) => { const x = L * Math.abs(.1 - 1 / Math.sqrt(n)), y = L * Math.abs(Math.sqrt(n) - 10);
      return target > 100 ? x * target - y / (1 - fee) : y - x * target / (1 - fee); };
    for (let n = 91; n < 110; n += .1) if ((n > 100) === (target > 100)) assert.ok(at(n) <= best + 1e-6);
  }
});
test('guard cuts the bot take, and a blind reference removes the benefit', () => {
  for (const jump of [0.08, -0.08, 0.25, -0.25]) {
    const good = simulate({ jump }), bad = simulate({ jump, error: 0.5 }), blind = simulate({ jump, error: 1 });
    assert.ok(good.guard.bot < good.plain.bot * 0.2); assert.ok(bad.guard.bot > good.guard.bot);
    assert.ok(Math.abs(blind.guard.bot - blind.plain.bot) < 1);
  }
  assert.equal(simulate({ jump: 0.001 }).plain.bot, 0);
  assert.throws(() => simulate({ jump: NaN }));
});
test('New York time, winter and summer', () => {
  assert.equal(newYork('12/27/2026', '20:56:00.006'), Date.UTC(2026, 11, 28, 1, 56));
  assert.equal(newYork('07/01/2026', '09:30:00'), Date.UTC(2026, 6, 1, 13, 30));
  assert.equal(newYork('', ''), null);
});
test('halt feed', () => {
  const item = (s, r) => `<item><ndaq:HaltDate>12/28/2026</ndaq:HaltDate><ndaq:HaltTime>10:00:00</ndaq:HaltTime><ndaq:IssueSymbol>${s}</ndaq:IssueSymbol><ndaq:IssueName>A &amp; B</ndaq:IssueName><ndaq:ReasonCode>LUDP</ndaq:ReasonCode>${r}</item>`;
  const done = '<ndaq:ResumptionDate>12/28/2026</ndaq:ResumptionDate><ndaq:ResumptionTradeTime>10:05:00</ndaq:ResumptionTradeTime>';
  const list = parseHalts(`<rss>${item('GME', '<ndaq:ResumptionDate />')}${item('AMD', done)}</rss>`);
  const now = newYork('12/28/2026', '10:06:00');
  assert.equal(list[0].name, 'A & B'); assert.ok(activeHalt(list, 'GME', now)); assert.equal(activeHalt(list, 'AMD', now), null);
  assert.ok(activeHalt(list, 'AMD', now - 120e3)); assert.throws(() => parseHalts('<html>'));
});
test('pool choice ignores dead and foreign pools', () => {
  const p = (price, usd, n, a = '0xA') => ({ baseToken: { address: a }, quoteToken: { symbol: 'USDG' }, priceUsd: price, liquidity: { usd }, txns: { h24: { buys: n } } });
  assert.equal(pickPool([p('62', 9e6, 0), p('139', 1e6, 5), p('140', 2e6, 5, '0xB')], '0xa').price, 139);
  assert.equal(pickPool([], '0xa'), null);
});
test('session needs a print from today', () => {
  assert.equal(sessionOpen({ opens: 10, closes: 20, at: 12 }, 15), true);
  assert.equal(sessionOpen({ opens: 10, closes: 20, at: 5 }, 15), false);
});
test('old prices and a dead halt feed never read as clear', () => {
  const m = new Monitor(['NVDA']), now = 1e12, put = (k, value, at = now) => m.cache.set(k, { value, at });
  put('perps', { NVDA: 100 }); put('pool:NVDA', { price: 1000 }); put('halts', []);
  assert.equal(m.snapshot(now).stocks[0].state, 'unknown');
  put('exchange:NVDA', { price: 100, at: now, opens: now, closes: now });
  assert.equal(m.snapshot(now).stocks[0].state, 'unknown'); // no share rate yet
  put('rates', { [m.stocks[0].token.toLowerCase()]: 10 }); assert.equal(m.snapshot(now).stocks[0].pool, 100);
  assert.equal(m.snapshot(now).stocks[0].state, 'clear');
  assert.equal(m.snapshot(now + 100e3).stocks[0].state, 'unknown');
  m.cache.delete('halts'); assert.equal(m.snapshot(now).stocks[0].state, 'unknown');
});

test('halt feed: a refusal page is retried, then reported', async () => {
  const real = globalThis.fetch; let n = 0; const rss = '<rss><item><ndaq:IssueSymbol>ABC</ndaq:IssueSymbol></item></rss>';
  try {
    globalThis.fetch = async () => new Response(++n < 3 ? '<html></html>' : rss);
    assert.equal((await src.halts(1))[0].symbol, 'ABC'); assert.equal(n, 3);
    globalThis.fetch = async () => new Response('<html></html>'); await assert.rejects(src.halts(1), /did not send/);
  } finally { globalThis.fetch = real; }
});
test('watch asks slow sources at most once a minute', async () => {
  const real = globalThis.fetch, seen = {};
  try {
    globalThis.fetch = async (u) => { const h = new URL(u).host; seen[h] = (seen[h] || 0) + 1; return new Response(h.includes('nasdaq') ? '<rss></rss>' : h.includes('yahoo') ? '{"chart":{"result":[{"meta":{"regularMarketPrice":1,"regularMarketTime":1,"currentTradingPeriod":{"regular":{"start":1,"end":2}}}}]}}' : h.includes('hyperliquid') ? '[{"universe":[]},[]]' : '[]'); };
    const m = new Monitor(['NVDA']); await m.all(); await m.all(); await m.all();
    assert.equal(seen['www.nasdaqtrader.com'], 1); assert.equal(seen['query1.finance.yahoo.com'], 1); assert.equal(seen['api.hyperliquid.xyz'], 3);
  } finally { globalThis.fetch = real; }
});

test('share rates: split token, second RPC, no answer', async () => {
  const real = globalThis.fetch, hex = (n) => '0x' + BigInt(n * 1e18).toString(16).padStart(64, '0'); let n = 0;
  try {
    globalThis.fetch = async () => (++n === 1 ? new Response('busy', { status: 503 }) : new Response(JSON.stringify([{ id: 1, result: hex(1) }, { id: 0, result: hex(10) }])));
    assert.deepEqual(await src.rates(['0xAa', '0xBb']), { '0xaa': 10, '0xbb': 1 }); assert.equal(n, 2);
    globalThis.fetch = async () => new Response('[{"id":0,"error":{}}]'); await assert.rejects(src.rates(['0xAa']), /No share rates/);
  } finally { globalThis.fetch = real; }
});
