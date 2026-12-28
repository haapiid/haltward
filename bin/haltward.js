#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { Monitor } from '../core/monitor.js';
import { STOCKS } from '../core/stocks.js';
import { simulate, REASONS } from '../core/model.js';

const HELP = `haltward - signal board for tokenized-stock pools

  haltward status [SYMBOL...]     one reading
  haltward watch  [SYMBOL...]     refresh every 15 seconds, Ctrl+C to stop
  haltward halts                  current Nasdaq halt list
  haltward sim --jump 8           LP loss for one 8% jump (use --jump=-8 for a fall)
       [--tvl 1000000] [--error 0]   error: % of the jump the reference misses

  --json      raw output (status, halts, sim)
  --version   version number
Symbols: ${STOCKS.map((s) => s.symbol).join(' ')}`;

const fail = (m) => { console.error(m); process.exit(1); };
// "haltward status | head" closes the pipe early. That is not an error.
process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); throw e; });
let args;
try {
  args = parseArgs({ allowPositionals: true, options: { json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    jump: { type: 'string' }, tvl: { type: 'string', default: '1000000' }, error: { type: 'string', default: '0' } } });
} catch (e) { fail(e.message); }
const { values: o, positionals: [command, ...rest] } = args;
const color = (n, s) => (process.stdout.isTTY && !process.env.NO_COLOR ? `\x1b[${n}m${s}\x1b[0m` : s);
const usd = (x) => (x == null ? '-' : x.toFixed(2)), pc = (x) => (x == null ? '-' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(2)}%`);
const TONE = { clear: 32, watch: 33, halt: 31, unknown: 90 };

function board(s) {
  const row = (c) => c.map((x, i) => (i < 2 ? x.padEnd(9) : x.padStart(10))).join('');
  const lines = [`New York session: ${s.session ? (s.session.open ? 'open' : 'closed') : 'unknown'}   ${new Date(s.now).toLocaleTimeString()}`, '',
    row(['SIGNAL', 'STOCK', 'POOL', 'PERP', 'EXCHANGE', 'GAP', 'FEE'])];
  for (const x of s.stocks) {
    const line = row([x.state.toUpperCase(), x.symbol, usd(x.pool), usd(x.perp), usd(x.exchange), pc(x.gap), x.fee == null ? '-' : `${(x.fee * 100).toFixed(2)}%`]);
    lines.push(color(TONE[x.state], line.slice(0, 9)) + line.slice(9));
  }
  for (const x of s.stocks.filter((v) => v.state !== 'clear')) lines.push('', `${x.symbol}: ${x.why}`);
  const e = Object.entries(s.errors); if (e.length) lines.push('', `Not answering: ${e.map(([k, v]) => `${k} (${v})`).join(', ')}`);
  return lines.join('\n');
}
const none = () => { if (rest.length) fail(`${command} takes no extra words: ${rest.join(' ')}`); };
function number(name, low, high, from = 'above') {
  const x = o[name].trim() === '' ? NaN : Number(o[name]);
  if (!((from === 'from' ? x >= low : x > low) && x <= high)) fail(`--${name} must be a number ${from} ${low}${high < Infinity ? ` to ${high}` : ''}. Got: ${o[name] || '(empty)'}`);
  return x;
}
function symbols() {
  const list = rest.map((x) => x.toUpperCase()), bad = list.filter((x) => !STOCKS.some((s) => s.symbol === x));
  if (bad.length) fail(`Not covered: ${bad.join(', ')}\nCovered: ${STOCKS.map((s) => s.symbol).join(' ')}`);
  return list;
}

if (o.version) console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
else if (o.help || !command) console.log(HELP);
else if (command === 'status') {
  const m = new Monitor(symbols()); await m.all(); const s = m.snapshot();
  console.log(o.json ? JSON.stringify(s, null, 2) : board(s));
  if (s.stocks.every((x) => x.state === 'unknown')) process.exitCode = 1;
} else if (command === 'watch') {
  const m = new Monitor(symbols());
  for (;;) { await m.all(); if (process.stdout.isTTY) console.clear(); console.log(board(m.snapshot())); await new Promise((r) => setTimeout(r, 15000)); }
} else if (command === 'halts') {
  none(); const m = new Monitor(); await m.halts(); const { halts, errors } = m.snapshot();
  if (!halts) { console.error(`Halt feed is not answering: ${errors.halts}`); process.exitCode = 1; }
  else console.log(o.json ? JSON.stringify(halts, null, 2) : halts.map((h) => `${h.symbol.padEnd(8)}${h.code.padEnd(6)}${(REASONS[h.code] || '').padEnd(34)}${h.name}`).join('\n') || 'No halts listed.');
} else if (command === 'sim') {
  none(); if (o.jump === undefined) fail('Give a jump, for example: haltward sim --jump 8');
  const jump = number('jump', -100, 1000), tvl = number('tvl', 0, Infinity), error = number('error', 0, 100, 'from');
  const r = simulate({ jump: jump / 100, tvl, error: error / 100 });
  if (o.json) console.log(JSON.stringify(r, null, 2));
  else console.log(`Jump ${jump}% on a $${tvl.toLocaleString('en-US')} pool\n\nBots take from LPs\n  plain 0.30% pool   $${r.plain.bot.toFixed(0)}\n  with Haltward      $${r.guard.bot.toFixed(0)}\n\nModel: one jump, competing bots, full-range pool. Not a forecast.`);
} else fail(`Unknown command: ${command}\n\n${HELP}`);
