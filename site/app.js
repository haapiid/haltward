import { PARAMS, REASONS, simulate } from '/model.js';
import { tear } from '/tear.js';
const $ = (id) => document.getElementById(id), $$ = (q) => [...document.querySelectorAll(q)];
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const usd = (x) => (x == null ? '—' : x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const pc = (x, sign) => (x == null ? '—' : `${sign && x > 0 ? '+' : ''}${(x * 100).toFixed(2)}%`);
const money = (x) => '$' + Math.round(x).toLocaleString('en-US'), p0 = (x) => `${+(x * 100).toFixed(2)}%`;
const NAME = { clear: 'Clear', watch: 'Watch', halt: 'Halt', unknown: 'No signal' };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let data = null, chosen = null, rule = 'clear', cmd = 'status', room = 'rules', results = null, sim = { plain: 0, guard: 0 };
const stock = () => data?.stocks.find((s) => s.symbol === chosen);
const text = (id, t) => { const n = $(id); if (n.textContent !== t) n.textContent = t; };

/* Board */
function pick(symbol) { chosen = symbol; board(); chart(); if (!busy) run(false); term(); }
const local = (t) => new Date(t).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const tape = [0, 1, 2].map(() => $('tape').appendChild(el('div')));
function set(node, t) { if (node.textContent === t) return; const had = node.textContent; node.textContent = t; if (had && had !== '—') { node.classList.remove('flash'); void node.offsetWidth; node.classList.add('flash'); } }
function board() {
  if (!data) return; const x = data.session, s = stock();
  const hours = !x ? 'Exchange hours are unknown right now' : x.open ? `New York is open until ${local(x.closes)}, your time` : x.opens > data.now ? `New York opens ${local(x.opens)}, your time` : 'New York is closed'; text('now', hours); $('now-dot').classList.toggle('open', !!x?.open);
  const n = (k) => data.stocks.filter((q) => q.state === k).length, off = n('watch') + n('halt'); text('board-text', `${n('clear')} of ${data.stocks.length} stocks are clear${n('watch') ? `, ${n('watch')} on watch` : ''}${n('halt') ? `, ${n('halt')} halted` : ''}${n('unknown') ? `, ${n('unknown')} without a signal` : ''}. Prices refresh every five seconds.`);
  data.stocks.forEach((q, i) => {
    let r = $('rows').children[i]; if (!r) { r = el('tr'); const b = el('button'); b.type = 'button'; b.append(el('b'), el('span', 'nm')); const c0 = el('td'); c0.append(b); r.append(c0); for (const c of ['', '', 'wide', '', 'wide', '']) r.append(el('td', c)); const g = el('span', 'sg'); g.append(el('i', 'dot'), el('span')); r.lastChild.append(g); r.onclick = () => pick(data.stocks[i].symbol); $('rows').append(r); for (const t of tape) { const k = el('button'); k.type = 'button'; k.tabIndex = -1; k.append(el('i', 'dot'), el('b'), el('span')); k.onclick = () => { pick(data.stocks[i].symbol); glide(top($('board'))); }; t.append(k); } }
    r.dataset.signal = q.state; r.setAttribute('aria-current', String(q.symbol === chosen)); const c = r.children, b = c[0].firstChild; b.children[0].textContent = q.symbol; b.children[1].textContent = q.name; set(c[1], usd(q.pool)); set(c[2], usd(q.perp)); set(c[3], usd(q.exchange)); set(c[4], pc(q.gap, true)); set(c[5], pc(q.fee)); c[6].firstChild.lastChild.textContent = NAME[q.state];
    for (const t of tape) { const k = t.children[i]; k.dataset.signal = q.state; k.children[1].textContent = q.symbol; k.children[2].textContent = usd(q.pool); }
  });
  if (!s) return; for (const id of ['chosen', 'hero-tag']) $(id).dataset.signal = s.state; $('hero-tag').lastElementChild.textContent = `${s.name}: ${NAME[s.state].toLowerCase()}`;
  text('pick-state', NAME[s.state]); text('pick-name', s.name); text('why', s.why); const a = $('pool-link'); a.hidden = !s.poolUrl?.startsWith('https://dexscreener.com/'); if (!a.hidden) { a.href = s.poolUrl; a.textContent = `Open the ${s.symbol}/${s.quote} pool`; }
  const h = (s.history || []).filter(Number.isFinite), lo = Math.min(...h), hi = Math.max(...h), d = h.map((v, i) => `${(i / (h.length - 1) * 300).toFixed(1)} ${(84 - (v - lo) / (hi - lo || 1) * 78).toFixed(1)}`).join('L'); $('spark').style.visibility = h.length > 1 ? '' : 'hidden'; if (h.length > 1) { $('spark').children[1].setAttribute('d', 'M' + d); $('spark').children[0].setAttribute('d', `M${d}L300 90L0 90Z`); }
}

/* The small chart follows the room */
function chart() {
  const box = $('bars'); let title = '', list = [], line = null;
  if (room === 'rules' && data) { title = `Gap between pool and perp. Watch starts at ${p0(PARAMS.watchGap)}.`; list = data.stocks.map((s) => ({ n: s.symbol, v: Math.abs(s.gap ?? 0), on: s.symbol === chosen, t: pc(s.gap) })); line = PARAMS.watchGap; }
  if (room === 'simulator') { title = 'What the bots take'; list = [{ n: 'Flat 0.30%', v: sim.plain, t: money(sim.plain), on: true, c: 'var(--halt)' }, { n: 'Haltward', v: sim.guard, t: money(sim.guard), on: true }]; }
  if (room === 'replay' && results) { title = 'Share of the bots’ take that Haltward cuts, by price step'; list = results.map((r, i) => ({ n: r.name, v: r.cut, t: `${Math.round(r.cut * 100)}%`, on: !i })); }
  if (room === 'halts' && data?.halts) { const by = {}; for (const h of live()) by[h.code] = (by[h.code] || 0) + 1; title = 'Active halts by Nasdaq code'; list = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, v], i) => ({ n, v, t: v, on: !i, c: 'var(--halt)', h: REASONS[n] })); }
  text('chart-title', title); const many = list.length > 6, room4 = box.clientHeight - (many ? 48 : 40) - 4, max = Math.max(room === 'replay' ? 1 : room === 'simulator' ? sim.max || 1 : 0, line ? line * 1.25 : 0, ...list.map((r) => r.v)) || 1; box.classList.toggle('many', many);
  if (box.dataset.k !== room + list.length) { box.dataset.k = room + list.length; box.replaceChildren(...list.map(() => { const d = el('div'); d.append(el('em'), el('i'), el('span')); return d; })); if (line) box.append(el('hr')); }
  list.forEach((r, i) => { const d = box.children[i]; d.classList.toggle('on', !!r.on); d.style.setProperty('--c', r.c || 'var(--blue)'); d.children[1].style.setProperty('--h', r.v / max * room4); d.children[0].textContent = r.t; d.children[2].textContent = r.n; d.title = `${r.h || r.n}: ${r.t}`; }); if (line) box.style.setProperty('--y', line / max * room4 + 3);
}
function enter(r) { if (r === room && $('tabs').style.length) return; room = r; $('art').dataset.room = r; [...$('tabs').children].forEach((a, i) => { const on = a.hash === '#' + r; a.setAttribute('aria-current', String(on)); if (on) $('tabs').style.setProperty('--i', i); }); chart(); }
const spy = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) enter(e.target.id); }, { rootMargin: matchMedia('(max-width:820px)').matches ? '-60% 0px -39% 0px' : '-50% 0px -49% 0px' }); for (const p of $$('.panel')) spy.observe(p);

/* Rules */
const RULES = {
  clear: ['Pool and market agree.', `The pool is within ${p0(PARAMS.watchGap)} of the perp, or a little more if the pool charges over ${p0(PARAMS.baseFee)}. The perp is within ${p0(PARAMS.watchMove)} of the last exchange price.`, `Stays at ${p0(PARAMS.baseFee)}.`],
  watch: ['Prices are pulling apart.', `The pool is too far from the perp, or the perp has moved ${p0(PARAMS.watchMove)} since the last exchange price.`, `Opens at the gap between pool and perp, then falls to ${p0(PARAMS.baseFee)} over ${PARAMS.decaySeconds / 60} minutes so the price can catch up.`],
  halt: ['The exchange stopped the stock.', 'The symbol is on Nasdaq’s halt feed and its resumption time has not passed.', `Opens at the full gap, then falls to ${p0(PARAMS.baseFee)} over ${PARAMS.decaySeconds / 60} minutes. If a price or the halt feed goes quiet, no signal is shown.`],
};
function setRule(k) { rule = k; const [lead, when, fee] = RULES[k]; text('rule-lead', lead); $('rule-text').replaceChildren(...[['When', when], ['Fee', fee]].map(([a, b]) => { const d = el('div'); d.append(el('dt', '', a), el('dd', '', b)); return d; })); for (const b of $('rule-tabs').children) b.setAttribute('aria-pressed', String(b.dataset.rule === k)); $('lamp').src = `/img/${k}.webp`; }
for (const b of $('rule-tabs').children) b.onclick = () => setRule(b.dataset.rule); for (const k of ['watch', 'halt']) new Image().src = `/img/${k}.webp`;

/* Simulator */
let raf = 0, busy = false;
function finish(r) {
  sim = { plain: r.plain.bot, guard: r.guard.bot, max: Math.max(r.plain.bot, r.guard.bot, 1) }; busy = false; if (room === 'simulator') chart(); $('run').disabled = false; $('run').textContent = 'Send the jump';
  text('verdict', r.plain.bot === 0 ? 'Too small a move for bots to bother with.' : r.saved < r.plain.bot * .05 ? 'No real help. The reference price missed the jump, so the fee never rose.' : `The pool keeps ${money(r.saved)} more with Haltward.`);
}
function run(animate = true) {
  cancelAnimationFrame(raf); const i = { jump: +$('jump').value / 100, tvl: Math.round(10 ** +$('tvl').value / 1000) * 1000, error: +$('error').value / 100, price: stock()?.perp || 100 }, r = simulate(i);
  text('jump-out', `${i.jump > 0 ? '+' : ''}${Math.round(i.jump * 100)}%`); text('tvl-out', money(i.tvl)); text('error-out', i.error ? `${Math.round(i.error * 100)}% of it` : 'nothing');
  if (!animate || calm) return finish(r); busy = true; $('run').disabled = true; const max = Math.max(r.plain.bot, r.guard.bot, 1), t0 = performance.now(); sim = { plain: 0, guard: 0, max }; chart();
  (function step(t) { const k = Math.min(1, Math.max(0, (t - t0 - 500) / 2800)); if (k >= 1) return finish(r); const q = r.path[Math.round(k * (r.path.length - 1))]; sim = { plain: k > 0 ? r.plain.bot : 0, guard: r.guard.bot * k, max }; if (room === 'simulator') chart(); $('run').textContent = `Haltward fee ${pc(q.fee)}`; $('verdict').textContent = `${Math.floor(q.t / 60)}:${String(q.t % 60).padStart(2, '0')} after the jump`; raf = requestAnimationFrame(step); })(t0);
}
for (const id of ['jump', 'tvl', 'error']) $(id).addEventListener('input', () => run(false)); $('run').onclick = () => run();

/* Replay */
async function replay() { try { const r = await (await fetch('/results.json')).json(); results = r.resolution.steps.map((s) => ({ name: s.minutes === 60 ? 'Hourly' : `${s.minutes} min`, cut: Math.max(0, 1 - s.guard / s.flat) })); text('found', `Prices from ${r.resolution.from} to ${r.resolution.to}, a short holiday week.`); chart(); } catch { text('found', 'Results are not available. Run node backtest/run.mjs.'); } }
async function recording() { try { const r = await fetch('/recording.json'); if (!r.ok) return; const s = await r.json(); $('rec-row').hidden = false; text('recording', `${Date.now() - s.last < 18e4 ? 'Recording now' : 'Recording is paused'}: ${s.count.toLocaleString('en-US')} minutes saved since ${new Date(s.first).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.`); } catch { /* optional line */ } }

/* Demo video: loads only when asked for, stops when it leaves the screen */
const video = $('video');
$('play').onclick = () => { $('play').hidden = true; video.controls = true; video.removeAttribute('tabindex'); video.play().catch(() => {}); video.focus({ preventScroll: true }); };
video.onended = () => { video.controls = false; $('play').hidden = false; };
new IntersectionObserver(([e]) => { if (!e.isIntersecting && !document.fullscreenElement) video.pause(); }, { threshold: .2 }).observe(video);

/* Halts */
const ny = (t) => (t ? new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '—');
const live = () => data.halts.filter((h) => !h.resumes || h.resumes > data.now); let haltKey = '';
function halts() {
  if (!data) return; if (!data.halts) { text('halt-text', 'The Nasdaq halt feed is not answering. Trying again.'); return; }
  const n = live().length, ours = data.stocks.filter((s) => s.halt).map((s) => s.symbol); text('halt-title', `${n} symbol${n === 1 ? ' is' : 's are'} halted right now`); text('halt-text', ours.length ? `On this board: ${ours.join(', ')}.` : 'None of them are on this board.');
  const q = $('find').value.trim().toUpperCase(), list = data.halts.filter((h) => h.symbol.includes(q)), key = q + JSON.stringify(list.map((h) => [h.symbol, h.at, h.resumes])); if (key === haltKey) return; haltKey = key;
  $('halt-rows').replaceChildren(...list.map((h) => { const li = el('li'); li.title = h.name; li.append(el('b', '', h.symbol), el('span', '', `${REASONS[h.code] || 'Reason'} (${h.code})`), el('small', '', `${ny(h.at)} NY`)); return li; })); if (!list.length) $('halt-rows').append(el('li', 'none', q ? `${q} is not on the halt list.` : 'No halts listed.'));
}
$('find').oninput = halts;

/* Terminal */
const CMD = { status: () => 'npx haltward status', watch: () => `npx haltward watch ${chosen || 'NVDA'}`, sim: () => 'npx haltward sim --jump 8' };
function term() {
  for (const b of $('cmds').children) b.setAttribute('aria-pressed', String(b.dataset.cmd === cmd)); text('cmd', CMD[cmd]()); if (!data) return;
  const line = (c) => c.map((x, i) => (i < 2 ? String(x).padEnd(8 - i * 2) : String(x).padStart(9))).join(''), row = (s) => line([s.state.toUpperCase(), s.symbol, usd(s.pool), usd(s.perp), pc(s.gap, true)]), head = line(['SIGNAL', 'STOCK', 'POOL', 'PERP', 'GAP']), s = stock(); let out;
  if (cmd === 'status') out = [head, ...data.stocks.map(row)]; else if (cmd === 'watch') out = [head, row(s), '', ...s.why.split('. ').map((q, i, a) => (i < a.length - 1 ? q + '.' : q))];
  else { const r = simulate({ price: s.perp || 100, jump: .08, tvl: 1e6 }); out = ['An 8% jump in a $1,000,000 pool', '', `Bots take, flat 0.30%   ${money(r.plain.bot).padStart(9)}`, `Bots take, Haltward     ${money(r.guard.bot).padStart(9)}`, `The pool keeps          ${money(r.saved).padStart(9)} more`]; }
  text('screen', out.join('\n'));
}
for (const b of $('cmds').children) b.onclick = () => { cmd = b.dataset.cmd; term(); $('screen').scrollTop = 0; };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('cmd').textContent); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Select it'; } setTimeout(() => { $('copy').textContent = 'Copy'; }, 1600); };

/* Menu, reveals, pointer */
const menu = (o) => { $('links').hidden = !o; $('menu').setAttribute('aria-expanded', String(o)); }; $('menu').onclick = () => menu($('links').hidden); addEventListener('keydown', (e) => { if (e.key === 'Escape') menu(false); }); addEventListener('click', (e) => { if (!e.target.closest('.menu') || e.target.closest('.links')) menu(false); });
const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }, { threshold: .12 }); for (const s of $$('.reveal')) io.observe(s);
const lean = (n, x, y) => { n.style.setProperty('--mx', x.toFixed(3)); n.style.setProperty('--my', y.toFixed(3)); };
$('art').addEventListener('pointermove', (e) => { const b = $('art').getBoundingClientRect(); lean($('art'), ((e.clientX - b.left) / b.width - .5) * 2, ((e.clientY - b.top) / b.height - .5) * 2); }); $('art').addEventListener('pointerleave', () => lean($('art'), 0, 0));
tear($('tear1'), { front: '/img/sky.webp', back: '/img/floor.webp', self: (ar) => [(Math.random() - .5) * ar * .85, (Math.random() - .5) * .5], shape: (ar) => (ar > 1.2 ? { hole: [0, -.03], wide: .43, flat: Math.min(.8, 1.32 / ar), at: [.5, ar > 2.3 ? .8 : .5] } : { hole: [0, -.05], wide: .26, at: [.5, .5], fit: [1.2, .17] }) });
tear($('tear2'), { front: '/img/dusk.webp', back: '/img/night.webp', shape: (ar) => (ar > 1.05 ? { side: .46, at: [.86, .5] } : { hole: [.02, ar > .5 ? .13 : .15], wide: ar > .5 ? .115 : .14, at: [ar < .6 ? .75 : .8, .5] }) });

/* One wheel turn, touchpad flick or key press moves one full page */
const pages = $$('.full, .panel'), top = (n) => Math.round(n.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(n).scrollMarginTop) || 0)), snaps = () => getComputedStyle(document.documentElement).scrollSnapType !== 'none';
let goal = null, turned = 0;
addEventListener('scrollend', () => { goal = null; }); for (const k of ['pointerdown', 'touchstart']) addEventListener(k, () => { goal = null; }, { passive: true });
function turn(dir) {
  const now = performance.now(), y = goal != null && now - turned < 900 ? goal : scrollY, end = document.documentElement.scrollHeight - innerHeight, stops = [...new Set([...pages.map((n) => Math.min(top(n), end)), end])].sort((a, b) => a - b), to = dir > 0 ? stops.find((s) => s > y + 4) : stops.findLast((s) => s < y - 4);
  if (to != null) glide(to);
}
function glide(to) { goal = to; turned = performance.now(); scrollTo({ top: to, behavior: calm ? 'instant' : 'smooth' }); }
// Browsers ignore a jump link while the page is still moving, so links glide too.
addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#"]'), to = a && $(a.hash.slice(1)); if (!to || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault(); history.replaceState(null, '', a.hash); glide(Math.min(top(to.closest('.board, .panel') || to.closest('.full') || to), document.documentElement.scrollHeight - innerHeight));
});
const inner = (n, dir) => { for (; n && n !== document.body; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY) && (dir > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0)) return true; return false; };
// A flick keeps sending events while it fades. They all belong to one gesture until there is a pause, a new push or a change of direction.
const g = { at: 0, dir: 0, mode: '', soft: 0, low: 0 };
addEventListener('wheel', (e) => {
  if (e.ctrlKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !snaps()) return;
  const now = performance.now(), size = Math.abs(e.deltaY), dir = Math.sign(e.deltaY), notch = Math.abs(e.wheelDeltaY) >= 120 && e.wheelDeltaY % 120 === 0, fresh = e.timeStamp - g.at > 150 || dir !== g.dir; g.at = e.timeStamp; g.dir = dir;
  if (fresh) { g.mode = inner(e.target, dir) ? 'inner' : notch ? 'mouse' : 'pad'; g.soft = g.low = size; } else { if (g.mode === 'mouse' && !notch) g.mode = 'pad'; g.soft += (size - g.soft) * .25; g.low = now - turned < 450 ? g.soft : Math.min(g.low, g.soft); }
  if (g.mode === 'inner') return; e.preventDefault(); const since = now - turned, push = g.mode === 'pad' && since > 450 && g.soft > 14 && g.soft > g.low * 2.2;
  if (g.mode === 'mouse' ? since > 260 : fresh || push) { g.low = g.soft; turn(dir); }
}, { passive: false });
addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || !snaps()) return; const dir = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, ' ': e.shiftKey ? -1 : 1 }[e.key]; if (!dir || e.target.closest?.('input, video') || (e.key === ' ' && e.target.closest?.('button, a')) || inner(e.target, dir)) return; e.preventDefault(); if (performance.now() - turned > (e.repeat ? 500 : 150)) turn(dir);
});
for (const im of $$('.cut')) im.decode?.().catch(() => {});

/* Contract address, set by the owner in /studio */
let ca = null;
async function contract() {
  try { const r = await fetch('/api/contract'); if (!r.ok) return; const c = await r.json(); if (c.address === ca) return; ca = c.address; const a = $('ca-short');
    a.textContent = ca ? `${ca.slice(0, 6)}…${ca.slice(-4)}` : 'not published yet'; $('ca-copy').hidden = !ca;
    if (ca) { a.href = `https://robinhoodchain.blockscout.com/address/${ca}`; a.title = ca; a.setAttribute('aria-label', `Contract ${ca} on the Robinhood Chain explorer`); } else for (const k of ['href', 'title', 'aria-label']) a.removeAttribute(k);
    text('ca-foot', ca ? `Haltward contract on Robinhood Chain: ${ca}. Any other address is not ours.` : 'Haltward has no token yet, so any token using this name is not ours.');
  } catch { /* asked again in a minute */ }
}
$('ca-copy').onclick = async () => { const b = $('ca-copy'); try { await navigator.clipboard.writeText(ca); b.textContent = 'Copied'; } catch { b.textContent = 'Failed'; } setTimeout(() => { b.textContent = 'Copy'; }, 1600); };
contract(); setInterval(contract, 60e3);

async function poll() {
  try { const r = await fetch('/api/snapshot', { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(r.status); data = await r.json(); const first = !chosen; chosen ||= (['halt', 'watch', 'clear'].map((k) => data.stocks.find((s) => s.state === k)).find(Boolean) || data.stocks[0]).symbol; board(); halts(); term(); if (first) run(false); if (!busy) chart(); }
  catch (e) { console.warn(e); text('board-text', 'Connection lost. These prices may be old.'); $('hero-tag').dataset.signal = 'unknown'; $('hero-tag').lastElementChild.textContent = 'Connection lost'; }
  setTimeout(poll, 5000);
}
setRule('clear'); run(false); term(); enter('rules'); addEventListener('resize', () => chart()); replay(); recording(); setInterval(recording, 60e3); poll();
