// The private /studio page: one password, one contract address shown on the front page.
// Files live in studio-data/ (never in the npm package): password.json holds a scrypt hash, contract.json the address.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { NETWORK } from '../core/stocks.js';

const dir = process.env.STUDIO_DATA ? pathToFileURL(process.env.STUDIO_DATA.replace(/[\\/]*$/, '/')) : new URL('../studio-data/', import.meta.url);
const read = (n) => { try { return JSON.parse(readFileSync(new URL(n, dir), 'utf8')); } catch { return null; } };
function write(n, v) { mkdirSync(dir, { recursive: true }); writeFileSync(new URL(`${n}.new`, dir), JSON.stringify(v, null, 1)); renameSync(new URL(`${n}.new`, dir), new URL(n, dir)); }
const derive = promisify(scrypt), hash = (password, salt) => derive(password, Buffer.from(salt, 'hex'), 32);
export async function setPassword(password) {
  const salt = randomBytes(16).toString('hex'); write('password.json', { salt, hash: (await hash(password, salt)).toString('hex') });
}
async function passwordOk(password) {
  const p = read('password.json'); if (!p || typeof password !== 'string' || password.length > 200) return false;
  return timingSafeEqual(await hash(password, p.salt), Buffer.from(p.hash, 'hex'));
}

const HOURS = 8 * 36e5, LOCK = 5 * 6e4, TRIES = 8, sessions = new Map(), attempts = new Map();
const token = (req) => /(?:^|;\s*)haltward_studio=([0-9a-f]{64})/.exec(req.headers.cookie || '')?.[1];
const signedIn = (req) => (sessions.get(token(req)) ?? 0) > Date.now();
/** Counts the try before the slow check, so parallel guesses cannot slip through. */
function mayTry(who, now = Date.now()) {
  for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
  const a = attempts.get(who) ?? { count: 0, until: 0 }; if (a.count >= TRIES) return false;
  attempts.set(who, { count: a.count + 1, until: now + LOCK }); return true;
}

export const contract = () => read('contract.json') ?? { address: null };
const text = (hex) => { // ABI string, or the bytes32 some old tokens use
  try { const b = Buffer.from(hex.slice(2), 'hex'); const s = b.length >= 64 ? b.subarray(64, 64 + Number(BigInt(`0x${b.subarray(32, 64).toString('hex')}`))) : b; return s.toString('utf8').replace(/[^\x20-\x7e]/g, '').trim().slice(0, 40) || null; } catch { return null; }
};
/** Is there a contract at this address on Robinhood Chain? Throws when no RPC answers. */
async function lookUp(to) {
  const body = JSON.stringify([['eth_getCode', [to, 'latest']], ['eth_call', [{ to, data: '0x95d89b41' }, 'latest']], ['eth_call', [{ to, data: '0x06fdde03' }, 'latest']]].map(([method, params], id) => ({ jsonrpc: '2.0', id, method, params })));
  for (const url of NETWORK.rpc) {
    try {
      const r = await (await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(6000) })).json(), at = (id) => r.find((x) => x.id === id)?.result;
      if (typeof at(0) === 'string') return { found: at(0).length > 2, symbol: at(1) ? text(at(1)) : null, name: at(2) ? text(at(2)) : null };
    } catch { /* next RPC */ }
  }
  throw new Error('no RPC');
}

async function json(req) {
  let s = ''; for await (const c of req) { s += c; if (s.length > 2000) throw new Error('too long'); }
  const v = JSON.parse(s); if (!v || typeof v !== 'object') throw new Error('not an object'); return v;
}
/** Handles /api/contract and /api/studio*. Returns false for any other path. */
export async function studio(req, res, path) {
  if (path !== '/api/contract' && !path.startsWith('/api/studio')) return false;
  const send = (code, body, extra = {}) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra }).end(JSON.stringify(body)); return true; };
  if (path === '/api/contract' && req.method === 'GET') return send(200, contract());
  if (path === '/api/studio' && req.method === 'GET') return send(200, { signedIn: signedIn(req) });
  if (req.method !== 'POST') return send(405, { error: 'method' });
  // Another website must not be able to post here with the owner's cookie.
  let from; try { from = req.headers.origin && new URL(req.headers.origin).host; } catch { from = 'bad'; }
  if (from !== req.headers.host || !/^application\/json/.test(req.headers['content-type'] || '')) return send(403, { error: 'origin' });
  let body; try { body = await json(req); } catch { return send(400, { error: 'body' }, { connection: 'close' }); }
  const cookie = (v, age) => ({ 'set-cookie': `haltward_studio=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });

  if (path === '/api/studio/login') {
    // With TRUST_PROXY=1 the last X-Forwarded-For entry is the visitor, as written by our own web server.
    // Without this every visitor would share one counter and a stranger could lock the owner out.
    const who = (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;
    if (!mayTry(who)) return send(429, { error: 'locked' });
    if (!await passwordOk(body.password)) return send(401, { error: 'password' });
    attempts.delete(who); for (const [k, v] of sessions) if (v < Date.now()) sessions.delete(k);
    const t = randomBytes(32).toString('hex'); sessions.set(t, Date.now() + HOURS); return send(200, { signedIn: true }, cookie(t, HOURS / 1000));
  }
  if (!signedIn(req)) return send(401, { error: 'signin' });
  if (path === '/api/studio/logout') { sessions.delete(token(req)); return send(200, { signedIn: false }, cookie('', 0)); }
  if (path === '/api/studio/contract') {
    const address = String(body.address ?? '').trim();
    if (!address) { write('contract.json', { address: null }); return send(200, contract()); }
    if (!/^0x[0-9a-fA-F]{40}$/.test(address) || /^0x0{40}$/.test(address)) return send(400, { error: 'address' });
    let info = null; try { info = await lookUp(address); } catch { /* reported below */ }
    if (!info?.found && body.anyway !== true) return send(409, { error: info ? 'nocode' : 'unchecked' });
    write('contract.json', { address, symbol: info?.symbol ?? null, name: info?.name ?? null, checked: Boolean(info?.found), updated: Date.now() }); return send(200, contract());
  }
  return send(404, { error: 'path' });
}
