// Pure rules. Used unchanged by the CLI, the server and the browser simulator.
export const PARAMS = {
  baseFee: 0.003,      // plain fee when the signal is clear
  maxFee: 0.5,         // hard cap
  watchGap: 0.0075,    // pool vs perp distance that raises Watch in a 0.30% pool
  watchMove: 0.02,     // perp vs last exchange price that raises Watch
  decaySeconds: 600,   // how long the fee takes to fall back to base
  stepSeconds: 5,
  minProfit: 1,        // USD a bot needs before it bothers to trade
};

export const REASONS = {
  T1: 'News pending', T2: 'News released', T3: 'Resumption times set', T5: 'Single-stock pause',
  T6: 'Extraordinary market activity', T8: 'ETF halt', T12: 'Exchange asked for information',
  H4: 'Listing non-compliance', H9: 'Filings not current', H10: 'SEC trading suspension',
  H11: 'Regulatory concern', O1: 'Operational halt', M1: 'Corporate action',
  M2: 'Quotation not available', M: 'Volatility pause', LUDP: 'Volatility pause',
  LUDS: 'Volatility pause (straddle)', MWC1: 'Market-wide breaker, level 1',
  MWC2: 'Market-wide breaker, level 2', MWC3: 'Market-wide breaker, level 3', IPO1: 'IPO not yet trading',
};

const pct = (x) => (x * 100).toFixed(2) + '%';
const clampFee = (f, p) => Math.min(p.maxFee, Math.max(p.baseFee, f));

/** Decide the signal. Missing prices never read as "clear". */
export function signal({ pool, perp, exchange, halt, poolFee }, p = PARAMS) {
  // A pool may sit up to its own fee away from the market without being wrong.
  const limit = p.watchGap + Math.max(0, (poolFee ?? p.baseFee) - p.baseFee);
  const gap = pool > 0 && perp > 0 ? pool / perp - 1 : null;
  const move = exchange > 0 && perp > 0 ? perp / exchange - 1 : null;
  const size = gap === null ? 0 : Math.abs(gap);
  if (halt) {
    return { state: 'halt', gap, move, fee: gap === null ? null : clampFee(size, p),
      why: `The exchange has halted this stock (${halt.code}: ${REASONS[halt.code] || 'see Nasdaq code list'}). The token can still trade.` };
  }
  if (gap === null) return { state: 'unknown', gap, move, fee: null, why: 'The pool price, its share rate or the perp price is missing or too old, so no signal is given.' };
  if (size >= limit) {
    return { state: 'watch', gap, move, fee: clampFee(size, p), why: `The pool is ${pct(size)} ${gap > 0 ? 'above' : 'below'} the perp. The limit for this pool is ${pct(limit)}.` };
  }
  if (move !== null && Math.abs(move) >= p.watchMove) {
    return { state: 'watch', gap, move, fee: clampFee(size, p), why: `The perp has moved ${pct(Math.abs(move))} from the last exchange price. The limit is ${pct(p.watchMove)}.` };
  }
  if (move === null) return { state: 'unknown', gap, move, fee: null, why: 'The exchange price is missing or too old, so this cannot be called clear.' };
  return { state: 'clear', gap, move, fee: p.baseFee, why: `The pool is ${pct(size)} from the perp, inside this pool’s ${pct(limit)} limit.` };
}

/** Best single arbitrage against a full-range x*y=k pool. Returns null if none pays. */
export function arbitrage(L, price, target, fee) {
  const up = target > price;
  const next = up ? target * (1 - fee) : target / (1 - fee);
  if (up ? next <= price : next >= price) return null;
  const a = Math.sqrt(price), b = Math.sqrt(next);
  const dStock = L * Math.abs(1 / a - 1 / b), dCash = L * Math.abs(b - a);
  const feePaid = (up ? dCash : dStock * target) * fee / (1 - fee);
  const profit = (up ? dStock * target - dCash : dCash - dStock * target) - feePaid;
  return { next, feePaid, profit };
}

/**
 * One sudden jump in the true price. `error` is how much of the jump the
 * reference price misses: 0.2 means it only sees 80% of it.
 */
export function simulate({ price = 100, jump, tvl = 1e6, error = 0 }, p = PARAMS) {
  if (!(price > 0) || !(tvl > 0) || !(jump > -1) || !(error >= 0 && error <= 1)) throw new RangeError('Invalid simulation input');
  const target = price * (1 + jump);
  const L = tvl / 2 / Math.sqrt(price);
  const plainTrade = arbitrage(L, price, target, p.baseFee);
  const plain = plainTrade && plainTrade.profit >= p.minProfit
    ? { bot: plainTrade.profit, fees: plainTrade.feePaid } : { bot: 0, fees: 0 };

  const start = clampFee(Math.abs(jump) * (1 - error), p);
  const guard = { bot: 0, fees: 0, trades: 0 };
  const path = [];
  let at = price;
  for (let t = 0; t <= p.decaySeconds; t += p.stepSeconds) {
    const fee = p.baseFee + (start - p.baseFee) * (1 - t / p.decaySeconds);
    const trade = arbitrage(L, at, target, fee);
    if (trade && trade.profit >= p.minProfit) {
      at = trade.next; guard.bot += trade.profit; guard.fees += trade.feePaid; guard.trades++;
    }
    path.push({ t, fee, pool: at });
  }
  return { target, startFee: start, plain, guard, path, saved: plain.bot - guard.bot };
}
