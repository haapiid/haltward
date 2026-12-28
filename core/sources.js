import { NETWORK } from './stocks.js';

const PERP = 'https://api.hyperliquid.xyz/info';
const json = { 'content-type': 'application/json' };

async function get(url, options = {}, tries = 2) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { ...options, signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`);
      return r;
    } catch (e) { if (i >= tries) throw e; await new Promise((s) => setTimeout(s, 400)); }
  }
}
const num = (x) => { const n = Number(x); return Number.isFinite(n) && n > 0 ? n : null; };

/** Mark prices of every stock perp in Hyperliquid's xyz market. */
export async function perps() {
  const [meta, ctx] = await (await get(PERP, { method: 'POST', headers: json, body: '{"type":"metaAndAssetCtxs","dex":"xyz"}' })).json();
  return Object.fromEntries(meta.universe.map((u, i) => [u.name.replace(/^xyz:/, ''), num(ctx[i]?.markPx)]));
}

/** [time, close] rows. The newest one may still be open. */
export async function candleRows(symbol, interval, startTime, endTime = Date.now()) {
  const req = { coin: `xyz:${symbol}`, interval, startTime, endTime };
  const rows = await (await get(PERP, { method: 'POST', headers: json, body: JSON.stringify({ type: 'candleSnapshot', req }) })).json();
  return rows.map((c) => [c.t, Number(c.c)]).filter((r) => Number.isFinite(r[1]));
}
export const candles = async (symbol, hours = 48, now = Date.now()) => (await candleRows(symbol, '1h', now - hours * 36e5, now)).map((r) => r[1]);

/** Deepest pool that traded today, whatever it is quoted in. Its price is in dollars per token, not per share. */
export function pickPool(pairs, token) {
  const live = pairs.filter((x) => x.baseToken?.address?.toLowerCase() === token.toLowerCase()
    && num(x.priceUsd) && (x.txns?.h24?.buys || 0) + (x.txns?.h24?.sells || 0) > 0);
  const best = live.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
  return best ? { price: num(best.priceUsd), liquidity: best.liquidity?.usd || 0, quote: best.quoteToken.symbol, url: best.url } : null;
}
export async function pool(token) {
  return pickPool(await (await get(`https://api.dexscreener.com/token-pairs/v1/${NETWORK.id}/${token}`)).json(), token);
}

/** Current price of up to 30 known pools in one call, by lower-case address. */
export async function poolPrices(ids) {
  const d = await (await get(`https://api.dexscreener.com/latest/dex/pairs/${NETWORK.id}/${ids.join(',')}`)).json();
  return Object.fromEntries((d.pairs || []).map((x) => [x.pairAddress.toLowerCase(), num(x.priceUsd)]));
}

/**
 * Shares behind one wrapped token, by lower-case address. Dividends and splits move it: after a 10-for-1
 * split one token stands for 10 shares. A pool price means nothing until it is divided by this.
 */
export async function rates(tokens) {
  const one = (10n ** 18n).toString(16).padStart(64, '0'); // convertToAssets(1e18)
  const body = JSON.stringify(tokens.map((to, id) => ({ jsonrpc: '2.0', id, method: 'eth_call', params: [{ to, data: `0x07a2d13a${one}` }, 'latest'] })));
  for (const [i, url] of NETWORK.rpc.entries()) {
    try {
      const rows = await (await get(url, { method: 'POST', headers: json, body }, 1)).json();
      const out = Object.fromEntries(rows.filter((r) => /^0x[0-9a-f]{64}$/i.test(r.result)).map((r) => [tokens[r.id].toLowerCase(), num(Number(BigInt(r.result)) / 1e18)]));
      if (!Object.keys(out).length) throw new Error(`No share rates from ${new URL(url).host}`);
      return out;
    } catch (e) { if (i === NETWORK.rpc.length - 1) throw e; }
  }
}

/** Fee tier of each pool, by lower-case address. */
export async function poolFees(ids) {
  const d = await (await get(`https://api.geckoterminal.com/api/v2/networks/${NETWORK.id}/pools/multi/${ids.join(',')}`)).json();
  return Object.fromEntries(d.data.map((x) => [x.attributes.address.toLowerCase(), num(x.attributes.pool_fee_percentage) / 100 || null]));
}

export async function exchange(symbol) {
  const d = await (await get(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1d`, { headers: { 'user-agent': 'Mozilla/5.0' } })).json();
  const m = d.chart?.result?.[0]?.meta;
  if (!m) throw new Error(`No exchange price for ${symbol}`);
  return { price: num(m.regularMarketPrice), at: m.regularMarketTime * 1000,
    opens: m.currentTradingPeriod.regular.start * 1000, closes: m.currentTradingPeriod.regular.end * 1000 };
}
/** Needs a print from today's session, so holidays do not read as open. */
export const sessionOpen = (q, now = Date.now()) => now >= q.opens && now < q.closes && q.at >= q.opens;

/** "12/27/2026" + "20:56:00" in New York time -> epoch ms. */
export function newYork(date, time) {
  const d = /^(\d+)\/(\d+)\/(\d{4})$/.exec(date || ''), t = /^(\d+):(\d+):(\d+)/.exec(time || '');
  if (!d || !t) return null;
  const utc = Date.UTC(+d[3], d[1] - 1, +d[2], +t[1], +t[2], +t[3]);
  const offset = (ms) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(ms).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms;
  };
  return utc - offset(utc - offset(utc));
}

const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
export function parseHalts(xml) {
  if (!/<rss[\s>]/.test(xml)) throw new Error('Nasdaq did not send the halt list, try again in a minute');
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => {
    const f = (n) => unescape((new RegExp(`<ndaq:${n}>([\\s\\S]*?)</ndaq:${n}>`).exec(item)?.[1] || '').trim());
    return { symbol: f('IssueSymbol'), name: f('IssueName'), market: f('Market'), code: f('ReasonCode'),
      at: newYork(f('HaltDate'), f('HaltTime')), resumes: newYork(f('ResumptionDate'), f('ResumptionTradeTime')) };
  }).filter((h) => h.symbol);
}
/** Nasdaq sometimes answers with a short refusal page instead of the feed. Waiting a moment is enough. */
export async function halts(pause = 2000, tries = 4) {
  for (let i = 1; ; i++) {
    const text = await (await get('https://www.nasdaqtrader.com/rss.aspx?feed=tradehalts', { headers: { 'user-agent': 'Mozilla/5.0' } })).text();
    try { return parseHalts(text); } catch (e) { if (i >= tries) throw e; await new Promise((s) => setTimeout(s, pause)); }
  }
}
export const activeHalt = (list, symbol, now = Date.now()) =>
  list.find((h) => h.symbol === symbol && (h.at === null || h.at <= now) && (h.resumes === null || h.resumes > now)) || null;
