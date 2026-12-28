import { PARAMS, arbitrage } from '../core/model.js';

/**
 * Walk a pool through a price series ([time, price] closes).
 * rule 'flat' charges p.baseFee always. rule 'guard' opens a falling fee when the
 * gap it sees reaches p.watchGap. `lag` is how many candles late its price is.
 */
export function replay(rows, { rule = 'guard', lag = 0, tvl = 1e6, p = PARAMS } = {}) {
  const r = { bot: 0, fees: 0, trades: 0, auctions: 0, raisedSeconds: 0, seconds: 0 };
  let at = rows[0][1], auction = null;
  const hit = (target, fee) => {
    const t = arbitrage(tvl / 2 / Math.sqrt(at), at, target, fee);
    if (t && t.profit >= p.minProfit) { at = t.next; r.bot += t.profit; r.fees += t.feePaid; r.trades++; }
  };
  const feeAt = (a) => p.baseFee + (a.start - p.baseFee) * (1 - a.t / p.decaySeconds);
  for (let i = 1; i < rows.length; i++) {
    const span = Math.min(3600, (rows[i][0] - rows[i - 1][0]) / 1000), target = rows[i][1];
    r.seconds += span;
    if (rule === 'guard') {
      const gap = Math.abs(at / rows[Math.max(0, i - lag)][1] - 1);
      if (gap >= p.watchGap && (!auction || gap >= feeAt(auction) + p.watchGap)) { auction = { start: Math.min(p.maxFee, gap), t: 0 }; r.auctions++; }
    }
    let left = span;
    while (auction && left > 0) {
      hit(target, feeAt(auction));
      auction.t += p.stepSeconds; left -= p.stepSeconds; r.raisedSeconds += p.stepSeconds;
      if (auction.t >= p.decaySeconds) auction = null;
    }
    if (left > 0) hit(target, p.baseFee);
  }
  return r;
}

/** Real pool price against the perp, hour by hour. A pool keeps its price until someone trades. */
export function gaps(poolRows, perpRows) {
  const out = []; let j = 0, last = null;
  for (const [t, perp] of perpRows) {
    while (j < poolRows.length && poolRows[j][0] <= t) last = poolRows[j++][1];
    if (last !== null) out.push({ t, gap: last / perp - 1 });
  }
  return out;
}
/** Keep the last price of every `minutes` block. */
export function resample(rows, minutes) {
  const last = new Map(), ms = minutes * 6e4;
  for (const [t, p] of rows) last.set(Math.floor(t / ms) * ms, p);
  return [...last];
}
export const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };
