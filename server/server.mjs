import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Monitor } from '../core/monitor.js';
import { studio } from './studio.mjs';

const root = new URL('../', import.meta.url);
const files = { '/': ['site/index.html', 'text/html'], '/logo.svg': ['site/logo.svg', 'image/svg+xml'], '/style.css': ['site/style.css', 'text/css'],
  '/studio': ['site/studio.html', 'text/html'], '/studio.css': ['site/studio.css', 'text/css'], '/studio.js': ['site/studio.js', 'text/javascript'],
  '/app.js': ['site/app.js', 'text/javascript'], '/tear.js': ['site/tear.js', 'text/javascript'],
  '/vendor/inter-tight.woff2': ['site/vendor/inter-tight.woff2', 'font/woff2'], '/vendor/newsreader.woff2': ['site/vendor/newsreader.woff2', 'font/woff2'],
  '/video/demo.mp4': ['site/video/demo.mp4', 'video/mp4'], '/video/demo.jpg': ['site/video/demo.jpg', 'image/jpeg'],
  '/recording.json': ['recorder/data/status.json', 'application/json'], '/results.json': ['backtest/results.json', 'application/json'], '/model.js': ['core/model.js', 'text/javascript'] };
for (const n of ['sky', 'floor', 'art', 'clear', 'watch', 'halt', 'scale', 'ticker', 'bell', 'dusk', 'night']) files[`/img/${n}.webp`] = [`site/img/${n}.webp`, 'image/webp'];
const monitor = new Monitor();
const every = (ms, fn) => { fn(); setInterval(fn, ms).unref(); };
every(10e3, () => monitor.perps());
every(30e3, () => monitor.pools());
monitor.pools().then(() => every(600e3, () => monitor.fees()));
every(60e3, () => monitor.halts());
every(60e3, () => monitor.rates());
every(60e3, () => monitor.exchange());
every(60e3, () => monitor.history());

const port = Number(process.env.PORT) || 8095;
createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  const head = { 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin', ...(path === '/studio' && { 'content-security-policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'", 'referrer-policy': 'no-referrer' }) };
  try { if (await studio(req, res, path)) return; } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(500, { ...head, 'content-type': 'application/json' }).end('{"error":"server"}'); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { ...head, allow: 'GET, HEAD' }).end(); return; }
  if (path === '/api/snapshot') {
    res.writeHead(200, { ...head, 'content-type': 'application/json' }).end(JSON.stringify(monitor.snapshot())); return;
  }
  const f = files[path];
  if (!f) { res.writeHead(404, { ...head, 'content-type': 'text/plain' }).end('Not found'); return; }
  try {
    // Browsers keep a copy and ask with its tag; an unchanged file costs a 304, not a download.
    const file = fileURLToPath(new URL(f[0], root)), s = await stat(file), tag = `W/"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`, h = { ...head, etag: tag, ...(/^font|^image\/webp|^image\/jpeg|^video/.test(f[1]) && { 'cache-control': 'public, max-age=86400' }) };
    if (req.headers['if-none-match']?.split(/,\s*/).includes(tag)) { res.writeHead(304, h).end(); return; }
    if (f[1] === 'video/mp4') { // Safari only plays a video that can be fetched in parts
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''), part = m && (m[1] || m[2]);
      const from = !part ? 0 : m[1] ? +m[1] : Math.max(0, s.size - m[2]), to = part && m[1] && m[2] ? Math.min(+m[2], s.size - 1) : s.size - 1;
      if (from > to) { res.writeHead(416, { ...head, 'content-range': `bytes */${s.size}` }).end(); return; }
      res.writeHead(part ? 206 : 200, { ...h, 'content-type': f[1], 'accept-ranges': 'bytes', 'content-length': to - from + 1, ...(part && { 'content-range': `bytes ${from}-${to}/${s.size}` }) });
      if (req.method === 'HEAD') { res.end(); return; }
      const stream = createReadStream(file, { start: from, end: to }); stream.on('error', () => res.destroy()); res.on('close', () => stream.destroy()); stream.pipe(res); return;
    }
    const body = await readFile(file); res.writeHead(200, { ...h, 'content-type': /^(font|image)/.test(f[1]) ? f[1] : `${f[1]}; charset=utf-8`, 'content-length': body.length }).end(body);
  }
  catch { res.writeHead(404, head).end(); }
}).listen(port, process.env.HOST || '127.0.0.1', () => console.log(`Haltward: http://localhost:${port}`));
