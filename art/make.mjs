// node art/make.mjs [name …]   Draws the pictures in Edge and saves them to site/img.
import { spawn } from 'node:child_process'; import { createServer } from 'node:http'; import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url)), only = process.argv.slice(2), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = { '/art/make.html': 'text/html', '/art/make.js': 'text/javascript', '/art/three.js': 'text/javascript', '/art/src/sky.jpg': 'image/jpeg', '/art/src/moon.jpg': 'image/jpeg', '/art/src/bull/bull.jpg': 'image/jpeg', '/art/src/bull/bull.bin': 'application/octet-stream' };
const web = createServer((q, r) => (ok[q.url] ? r.writeHead(200, { 'content-type': ok[q.url] }).end(readFileSync(join(root, q.url))) : r.writeHead(404).end())).listen(0, '127.0.0.1'); await wait(100);
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--no-first-run', '--remote-debugging-port=9461', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'hw-art-'))}`, `http://127.0.0.1:${web.address().port}/art/make.html`], { stdio: 'ignore' });
let t; for (let i = 0; i < 40 && !t; i++) { await wait(300); try { t = (await (await fetch('http://127.0.0.1:9461/json')).json()).find((x) => x.type === 'page'); } catch { /* starting */ } }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r)); let id = 0; const p = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); p.get(d.id)?.(d.result); };
const ev = (expression) => new Promise((r) => { p.set(++id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true } })); });
for (let i = 0; i < 100 && !(await ev('window.ready')).result.value; i++) await wait(250);
mkdirSync(join(root, 'site/img'), { recursive: true });
if (only[0] === 'sheet') { writeFileSync(only[1], Buffer.from((await ev('sheet()')).result.value.split(',')[1], 'base64')); only[0] = '-'; }
for (const n of (await ev('window.names')).result.value) { if (only.length && !only.includes(n)) continue; const s = Date.now(), r = await ev(`make('${n}')`), v = r.result.value; if (!v) { console.log(n, 'failed', r.exceptionDetails?.exception?.description); continue; } const b = Buffer.from(v.split(',')[1], 'base64'); writeFileSync(join(root, 'site/img', n), b); console.log(n, Math.round(b.length / 1024) + ' KB', ((Date.now() - s) / 1000).toFixed(1) + ' s'); }
ws.send(JSON.stringify({ id: ++id, method: 'Browser.close' })); web.close(); setTimeout(() => process.exit(), 500);
