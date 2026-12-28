import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'haltward-')); process.env.STUDIO_DATA = dir;
const { studio, setPassword } = await import('../server/studio.mjs');
const real = globalThis.fetch, CA = '0x' + 'ab'.repeat(20); let code = '0x6001';
const word = (s) => '0x' + '20'.padStart(64, '0') + s.length.toString(16).padStart(64, '0') + Buffer.from(s).toString('hex').padEnd(64, '0');
globalThis.fetch = (u, o) => (String(u).startsWith('http://127.0.0.1') ? real(u, o) : code === null ? Promise.reject(new Error('down'))
  : Promise.resolve(new Response(JSON.stringify([{ id: 0, result: code }, { id: 1, result: word('HALT') }, { id: 2, result: word('Halt<b>') }]))));
await setPassword('a-long-test-password');
const server = createServer(async (q, r) => { if (!await studio(q, r, q.url)) r.writeHead(404).end(); }); await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;
const post = (path, body, h = {}) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: base, ...h }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const get = async () => (await fetch(`${base}/api/contract`)).json();
test.after(() => { server.close(); server.closeAllConnections(); rmSync(dir, { recursive: true }); globalThis.fetch = real; });

test('studio: only the owner can change the address', async () => {
  assert.equal(readFileSync(join(dir, 'password.json'), 'utf8').includes('a-long'), false);
  assert.equal((await post('/api/studio/contract', { address: CA })).status, 401);
  assert.equal((await post('/api/studio/contract', { address: CA }, { cookie: `haltward_studio=${'0'.repeat(64)}` })).status, 401);
  assert.equal((await post('/api/studio/login', { password: { length: 1 } })).status, 401);
  const r = await post('/api/studio/login', { password: 'a-long-test-password' }); assert.equal(r.status, 200);
  const set = r.headers.get('set-cookie'); assert.match(set, /HttpOnly; SameSite=Strict/); const cookie = set.split(';')[0], own = (b, h) => post('/api/studio/contract', b, { cookie, ...h });
  assert.equal((await own({ address: CA }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await own({ address: CA }, { 'content-type': 'text/plain' })).status, 403);
  assert.equal((await own('{')).status, 400); assert.equal((await own('null')).status, 400);
  assert.equal((await own({ address: '<script>' })).status, 400); assert.equal((await own({ address: CA + '0' })).status, 400);
  assert.equal((await get()).address, null);
  code = '0x'; assert.equal((await own({ address: CA })).status, 409); code = null; assert.equal((await (await own({ address: CA })).json()).error, 'unchecked');
  code = '0x6001'; assert.equal((await own({ address: ` ${CA} ` })).status, 200); const c = await get(); assert.equal(c.address, CA); assert.equal(c.symbol, 'HALT'); assert.equal(c.checked, true);
  assert.equal((await own({ address: '' })).status, 200); assert.equal((await get()).address, null);
  assert.equal((await post('/api/studio/logout', {}, { cookie })).status, 200); assert.equal((await own({ address: CA })).status, 401);
});
test('studio: guessing is stopped, also in parallel', async () => {
  const codes = await Promise.all(Array.from({ length: 14 }, () => post('/api/studio/login', { password: 'wrong' }).then((r) => r.status)));
  assert.equal(codes.filter((x) => x === 401).length, 8); assert.equal(codes.filter((x) => x === 429).length, 6);
  assert.equal((await post('/api/studio/login', { password: 'a-long-test-password' })).status, 429);
});
test('studio: behind a proxy one visitor cannot lock out another', async () => {
  process.env.TRUST_PROXY = '1'; const ip = (x) => ({ 'x-forwarded-for': x });
  for (let i = 0; i < 9; i++) await post('/api/studio/login', { password: 'wrong' }, ip(`10.0.0.${i}, 203.0.113.5`));
  assert.equal((await post('/api/studio/login', { password: 'a-long-test-password' }, ip('203.0.113.5'))).status, 429);
  const r = await post('/api/studio/login', { password: 'a-long-test-password' }, { ...ip('203.0.113.9'), 'x-forwarded-proto': 'https' });
  delete process.env.TRUST_PROXY; assert.equal(r.status, 200); assert.match(r.headers.get('set-cookie'), /; Secure/);
});
