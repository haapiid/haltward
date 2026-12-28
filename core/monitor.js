import { STOCKS } from './stocks.js';
import { signal } from './model.js';
import * as src from './sources.js';

const MAX_AGE = { perps: 90e3, pool: 180e3, exchange: 600e3, halts: 300e3, rates: 900e3 };

/** Collects prices, remembers their age and never passes an old one off as live. */
export class Monitor {
  constructor(symbols) {
    this.stocks = symbols?.length ? STOCKS.filter((s) => symbols.includes(s.symbol)) : STOCKS;
    this.cache = new Map(); this.errors = new Map(); this.busy = new Map();
  }
  async load(key, fn) {
    if (this.busy.has(key)) return this.busy.get(key);
    const job = (async () => {
      try { this.cache.set(key, { value: await fn(), at: Date.now() }); this.errors.delete(key); }
      catch (e) { this.errors.set(key, e.message); }
      finally { this.busy.delete(key); }
    })();
    this.busy.set(key, job); return job;
  }
  async each(fn, width = 4) {
    const queue = [...this.stocks];
    await Promise.all(Array.from({ length: width }, async () => { while (queue.length) await fn(queue.shift()); }));
  }
  perps() { return this.load('perps', src.perps); }
  halts() { return this.load('halts', src.halts); }
  pools() { return this.each((s) => this.load(`pool:${s.symbol}`, () => src.pool(s.token))); }
  rates() { return this.load('rates', () => src.rates(this.stocks.map((s) => s.token))); }
  /** Needs pools first. Fee tiers do not change, so an old answer stays good. */
  fees() {
    const ids = this.stocks.map((s) => this.cache.get(`pool:${s.symbol}`)?.value?.url?.split('/').pop()).filter(Boolean);
    return ids.length ? this.load('fees', () => src.poolFees(ids)) : null;
  }
  exchange() { return this.each((s) => this.load(`exchange:${s.symbol}`, () => src.exchange(s.symbol))); }
  history() { return this.each((s) => Date.now() - (this.cache.get(`history:${s.symbol}`)?.at ?? 0) > 840e3 && this.load(`history:${s.symbol}`, () => src.candles(s.symbol)), 2); }
  /** One round of everything. The slow-moving sources are asked at most once a minute. */
  all() { const due = (key) => Date.now() - (this.cache.get(key)?.at ?? 0) >= 55e3; return Promise.all([this.perps(), due('halts') && this.halts(), due('rates') && this.rates(), this.pools().then(() => this.cache.has('fees') || this.fees()), this.each((s) => due(`exchange:${s.symbol}`) && this.load(`exchange:${s.symbol}`, () => src.exchange(s.symbol)))]); }

  fresh(key, kind, now) { const c = this.cache.get(key); return c && now - c.at <= MAX_AGE[kind] ? c.value : null; }

  snapshot(now = Date.now()) {
    const perps = this.fresh('perps', 'perps', now), list = this.fresh('halts', 'halts', now), rates = this.fresh('rates', 'rates', now);
    let session = null;
    const stocks = this.stocks.map((s) => {
      const pool = this.fresh(`pool:${s.symbol}`, 'pool', now), ex = this.fresh(`exchange:${s.symbol}`, 'exchange', now);
      if (ex && !session) session = { open: src.sessionOpen(ex, now), opens: ex.opens, closes: ex.closes };
      const halt = list ? src.activeHalt(list, s.symbol, now) : null;
      const rate = rates?.[s.token.toLowerCase()] ?? null; // without it the pool price cannot be read per share
      const prices = { pool: pool?.price && rate ? pool.price / rate : null, perp: perps?.[s.symbol] ?? null, exchange: ex?.price ?? null };
      const poolFee = this.cache.get('fees')?.value[pool?.url?.split('/').pop().toLowerCase()] ?? null;
      let sig = signal({ ...prices, halt, poolFee });
      if (!list && sig.state === 'clear') sig = { ...sig, state: 'unknown', fee: null, why: 'The halt feed is not answering, so this cannot be called clear.' };
      return { ...s, ...prices, ...sig, halt, poolFee, rate, tokenPrice: pool?.price ?? null, liquidity: pool?.liquidity ?? null, quote: pool?.quote ?? null,
        poolUrl: pool?.url ?? null, history: this.cache.get(`history:${s.symbol}`)?.value ?? [] };
    });
    return { now, session, stocks, halts: list, errors: Object.fromEntries(this.errors) };
  }
}
