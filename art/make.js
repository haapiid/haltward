// Draws every picture on the site. Run: node art/make.mjs
import * as T from './three.js';
const R = new T.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
R.setClearColor(0, 0); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.toneMapping = T.NoToneMapping;
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const cv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/* ---------- materials ---------- */
function stain(base, amount, streak) {
  const c = cv(512, 512), g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { const v = rnd() > .5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${amount * rnd()})`; const s = 2 + rnd() * 40; g.beginPath(); g.ellipse(rnd() * 512, rnd() * 512, s * (streak ? .15 : 1), s * (streak ? 2.4 : .8), 0, 0, 7); g.fill(); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = 1000; t.colorSpace = T.SRGBColorSpace; return t;
}
const M = (color, rough, metal, amt = .06, streak) => new T.MeshStandardMaterial({ map: stain(color, amt, streak), roughness: rough, metalness: metal, side: T.DoubleSide });
const black = M('#2b2b2b', .42, .35, .035), iron = M('#5a5a5a', .5, .55), steel = M('#b9b9b9', .3, .8), white = M('#efefef', .5, 0, .045, 1), pale = M('#cfcfcf', .55, .1, .06, 1), brass = M('#d8d8d8', .22, .85), dark = M('#111111', .7, .1), sand = M('#c9c9c9', 1, 0), wood = M('#6b6b6b', .85, 0, .12, 1);
const red = new T.MeshStandardMaterial({ color: '#e5331d', roughness: .45, side: T.DoubleSide });
const glass = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .06, metalness: .2, transparent: true, opacity: .17, side: T.DoubleSide, depthWrite: false });
const lens = (c, on) => new T.MeshStandardMaterial({ color: on ? c : '#333333', emissive: on ? c : '#000000', emissiveIntensity: on ? .75 : 0, roughness: .12, metalness: .1 });
const print = (w, h, f) => { const c = cv(w, h); f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return new T.MeshStandardMaterial({ map: t, roughness: .4 }); };

/* ---------- parts ---------- */
let G; const add = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = m !== glass; o.receiveShadow = true; G.add(o); return o; };
const box = (w, h, d, m, ...p) => add(new T.BoxGeometry(w, h, d), m, ...p);
const cyl = (r1, r2, h, m, ...p) => add(new T.CylinderGeometry(r1, r2, h, 72), m, ...p);
const lathe = (pts, m, ...p) => add(new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), 96), m, ...p);
const ring = (r, t, m, ...p) => add(new T.TorusGeometry(r, t, 20, 110), m, ...p);
const ball = (r, m, ...p) => add(new T.SphereGeometry(r, 32, 20), m, ...p);
const bar = (a, b, r, m) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), o = cyl(r, r, A.distanceTo(B), m); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); return o; };
const plate = (pts, d, m, ...p) => { const s = new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y))); return add(new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2 }), m, ...p); };
const rivets = (n, r, z, m, x = 0, y = 0, s = .035) => { for (let i = 0; i < n; i++) ball(s, m, x + Math.cos(i / n * 6.283) * r, y + Math.sin(i / n * 6.283) * r, z); };

const PI = Math.PI, TAU = 2 * PI, text = (w, h, W, H, bg, fg, str, font = '700 100px Georgia') => [new T.PlaneGeometry(w, h), print(W, H, (g) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(str, W / 2, H * .54, W * .9); })];
/* a paper strip that follows a curve and carries symbols */
const TAPE = print(2048, 64, (g, w, h) => { g.fillStyle = '#f6f4ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#161616'; g.font = '700 42px Consolas'; g.textBaseline = 'middle'; ['NVDA', 'TSLA', 'AAPL', 'GOOGL', 'AMZN', 'META', 'MSTR', 'COIN', 'AMD', 'GME'].forEach((s, i) => g.fillText(s, 20 + i * 204, h / 2 + 3)); }); TAPE.side = T.FrontSide; const PLAIN = new T.MeshStandardMaterial({ color: '#e4e1d8', roughness: .6, side: T.BackSide });
function ribbon(f, wide, n = 260) { const P = [], U = [], I = []; for (let i = 0; i <= n; i++) { const [x, y, z, wx = 0, wy = 1, wz = 0] = f(i / n); P.push(x - wx * wide / 2, y - wy * wide / 2, z - wz * wide / 2, x + wx * wide / 2, y + wy * wide / 2, z + wz * wide / 2); U.push(i / n, 0, i / n, 1); if (i < n) I.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); add(g, PLAIN); return add(g, TAPE); }
const things = {
  /* "Bull Head" by Tina, Poly Haven, CC0 */
  bull() {
    const g = new T.BufferGeometry(), at = (o, n, k) => new T.BufferAttribute(new Float32Array(BULL.bin, o, n * k), k); g.setAttribute('position', at(0, 9322, 3)); g.setAttribute('normal', at(111864, 9322, 3)); g.setAttribute('uv', at(223728, 9322, 2)); g.setIndex(new T.BufferAttribute(new Uint16Array(BULL.bin, 298304, 51444), 1));
    const c = cv(1024, 1024), x = c.getContext('2d'); x.filter = 'grayscale(1) brightness(1.9) contrast(1.1)'; x.drawImage(BULL.skin, 0, 0); const t = new T.CanvasTexture(c); t.flipY = false; t.colorSpace = T.SRGBColorSpace; const o = add(g, new T.MeshStandardMaterial({ map: t, roughness: .42, metalness: .45 })); o.scale.setScalar(16);
    return { cam: [-4.6, 4.4, 17], at: [0, 3.45, 0], fov: 25.5 };
  },
  bell(word = 'HALT') {
    box(6.2, .34, 2.5, black, 0, .17, 0); box(5.8, .2, 2.1, iron, 0, .44, 0);
    for (const s of [-1, 1]) { lathe([[.34, 0], [.34, .16], [.2, .3], [.16, .5], [.24, .62], [.15, .8], [.13, 4.9], [.22, 5.02], [.13, 5.2], [.15, 5.9], [.3, 6.0], [.3, 6.12], [.12, 6.22], [.24, 6.42], [.2, 6.62], [0, 6.74]], black, s * 2.6, .5, 0); bar([s * 2.6, 5.4, 0], [s * 1.75, 6.25, 0], .07, black); }
    box(5.4, .3, .42, black, 0, 6.3, 0); box(5.4, .06, .52, brass, 0, 6.48, 0); cyl(.12, .12, .5, brass, 0, 6.02, 0); ring(.2, .06, brass, 0, 5.78, 0);
    lathe([[0, 5.62], [.32, 5.6], [.62, 5.46], [.84, 5.2], [.95, 4.8], [1.02, 4.2], [1.12, 3.6], [1.3, 3.05], [1.62, 2.62], [1.8, 2.45], [1.84, 2.32], [1.74, 2.26], [1.6, 2.36], [1.2, 2.9], [1, 3.6], [.85, 4.9], [0, 5.4]], brass);
    for (const [r, y] of [[.97, 4.72], [1.0, 4.58], [1.36, 2.98], [1.44, 2.86]]) ring(r, .03, brass, 0, y, 0, PI / 2); bar([0, 4.8, 0], [.12, 2.4, .1], .05, iron); ball(.27, iron, .13, 2.12, .1);
    const hot = word === 'HALT'; box(3.5, 1.02, .12, hot ? red : dark, 0, 1.12, 1.12, -.12); add(...text(3.36, .88, 1340, 352, hot ? '#e5331d' : '#141414', '#f7f7f5', word, `800 ${hot ? 270 : 210}px Inter Tight, Arial`), 0, 1.12, 1.19, -.12); for (const x of [-1.62, 1.62]) ball(.05, steel, x, 1.5, 1.16);
    return { cam: [-5.2, 5, 17.5], at: [0, 3.55, 0], fov: 27 };
  },
  ticker() {
    lathe([[2.35, 0], [2.35, .22], [2.2, .34], [2.12, .7], [2.2, .8], [2.05, .95], [0, .95]], black); ring(2.36, .05, brass, 0, .12, 0, PI / 2); ring(2.1, .05, brass, 0, .92, 0, PI / 2);
    for (const x of [-.95, .95]) { box(.16, 2.5, .9, brass, x, 2.25, -.1); box(.4, .14, 1.2, brass, x, 1.04, -.1); } box(2.2, .16, .9, brass, 0, 3.5, -.1); lathe([[.3, 0], [.3, .1], [.1, .2], [.16, .4], [0, .55]], brass, 0, 3.58, -.1);
    for (const [x, s] of [[-.28, .74], [.28, .74]]) { cyl(s, s, .3, steel, x, 2.62, .1, 0, 0, PI / 2); for (let i = 0; i < 26; i++) box(.3, .06, .1, dark, x, 2.62 + Math.cos(i / 26 * TAU) * s, .1 + Math.sin(i / 26 * TAU) * s, i / 26 * TAU); } cyl(.07, .07, 2.6, steel, 0, 2.62, .1, 0, 0, PI / 2);
    for (const x of [-1.2, 1.2]) { cyl(.62, .62, .1, brass, x, 2.62, .1, 0, 0, PI / 2); for (let i = 0; i < 24; i++) box(.1, .09, .06, brass, x, 2.62 + Math.cos(i / 24 * TAU) * .65, .1 + Math.sin(i / 24 * TAU) * .65, i / 24 * TAU); cyl(.2, .2, .14, black, x, 2.62, .1, 0, 0, PI / 2); }
    for (const x of [-.42, .42]) { cyl(.3, .3, .9, black, x, 1.5, -.35); for (let i = 0; i < 9; i++) ring(.31, .035, brass, x, 1.12 + i * .095, -.35, PI / 2); cyl(.36, .36, .06, black, x, 1.98, -.35); } box(1.5, .1, .34, iron, 0, 1.75, .75); box(.5, .36, .2, black, 0, 1.5, .8);
    lathe([[2.0, .97], ...Array.from({ length: 25 }, (_, i) => [2 * Math.cos(i / 24 * PI / 2), 3.3 + 1.78 * Math.sin(i / 24 * PI / 2)])], glass); lathe([[.12, 0], [.24, .1], [.26, .26], [.14, .4], [0, .44]], glass, 0, 5.06, 0); ring(2.02, .05, brass, 0, 1.0, 0, PI / 2);
    ribbon((t) => { if (t < .32) { const u = t / .32; return [u * u * 1.1, 1.9 - .55 * u, .95 + u * 1.35, .1 * u, 1 - .1 * u, 0]; } const u = (t - .32) / .68, a = -.6 + u * TAU * 2.6, r = .62 + .42 * u; return [1.1 + .5 + (Math.sin(a) * r) - .15, 1.35 - 1.05 * Math.min(1, u * 1.5), 2.3 + .35 - Math.cos(a) * r, 0, 1, 0]; }, .42);
    ribbon((t) => { const a = t * TAU * 1.8 + 2, r = .5 + .55 * t; return [-1.7 + Math.cos(a) * r, .24 + .02 * Math.sin(a * 2), 2.7 + Math.sin(a) * r * .75, 0, 1, 0]; }, .42);
    return { cam: [-4.6, 5.2, 16], at: [.15, 2.2, .6], fov: 25.5 };
  },
  board(on = 0) {
    for (const x of [-1.75, 1.75]) { box(.24, 8.3, .3, black, x, 4.15, 0); box(.5, .2, 2, black, x, .1, 0); bar([x, 2, -.1], [x, .15, -.9], .07, iron); bar([x, 2, .1], [x, .15, .9], .07, iron); lathe([[.2, 0], [.2, .08], [.08, .16], [.17, .34], [0, .54]], brass, x, 8.3, 0); }
    box(4.5, 6.7, .5, black, 0, 4.9, .1); for (const [w, h, x, y] of [[4.5, .12, 0, 8.2], [4.5, .12, 0, 1.6], [.12, 6.7, -2.2, 4.9], [.12, 6.7, 2.2, 4.9]]) box(w, h, .16, brass, x, y, .4);
    add(...text(3.9, .72, 1560, 288, '#141414', '#f7f7f5', 'EXCHANGE', '600 210px Georgia'), 0, 7.62, .38); box(4, .04, .06, brass, 0, 7.14, .38);
    [['#19b36b', 'CLEAR'], ['#ffb01f', 'WATCH'], ['#ff3a22', 'HALT']].forEach(([c, word], i) => { const y = 6.15 - i * 1.78, o = i === on; box(4.02, 1.5, .08, iron, 0, y, .36); ring(.5, .08, brass, -1.36, y, .44); add(new T.SphereGeometry(.7, 48, 24, 0, TAU, 0, .76), lens(c, o), -1.36, y, -.06, PI / 2);
      [...word].forEach((q, k) => { const w = .5, x = -.52 + k * .56; box(w, .98, .1, dark, x, y, .44); add(...text(w - .03, .94, 260, 500, o ? '#f7f5ee' : '#1c1c1c', o ? '#141414' : '#8a8a8a', q, '800 330px Inter Tight, Arial Narrow, Arial'), x, y, .495); box(w, .022, .02, black, x, y, .5); }); });
    return { cam: [-5.4, 4.7, 17], at: [0, 4.4, 0], fov: 30.5 };
  },
  scale() {
    lathe([[2.1, 0], [2.1, .2], [1.9, .34], [1.7, .4], [1.5, .62], [.6, .8], [.36, 1.1], [.24, 1.5], [.36, 1.8], [.22, 2.1], [.17, 5.6], [.3, 5.8], [.3, 5.98], [.14, 6.1], [.14, 6.5], [.28, 6.66], [.26, 6.9], [.08, 7.05], [0, 7.4]], brass); ring(2.1, .06, black, 0, .1, 0, PI / 2);
    plate([[-3.9, -.05], [-2, .16], [-.4, .34], [.4, .34], [2, .16], [3.9, -.05], [3.9, .1], [2, .4], [.4, .62], [-.4, .62], [-2, .4], [-3.9, .1]], .16, brass, 0, 5.75, -.08); cyl(.3, .3, .3, black, 0, 6.2, .1, PI / 2); plate([[-.05, 0], [.05, 0], [0, -1.6]], .03, black, 0, 5.9, .3);
    for (const s of [-1, 1]) { const x = s * 3.85; ring(.13, .04, steel, x, 5.62, 0); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; bar([x, 5.5, 0], [x + Math.cos(a) * 1.5, 2.05, Math.sin(a) * 1.5], .025, steel); ball(.06, brass, x + Math.cos(a) * 1.5, 2.05, Math.sin(a) * 1.5); }
      lathe([[0, 1.62], [.7, 1.66], [1.3, 1.84], [1.58, 2.06], [1.6, 2.1], [1.52, 2.1], [1.2, 1.94], [0, 1.76]], brass, x, 0, 0); seed = 40 + s; for (const [cx, cz, n] of [[-.5, .3, 9], [.35, .5, 6], [.45, -.4, 11], [-.4, -.55, 13]]) for (let k = 0; k < n; k++) { const jx = (rnd() - .5) * .07, jz = (rnd() - .5) * .07, y = 1.92 + k * .125; cyl(.42, .42, .1, k % 2 ? steel : brass, x + cx + jx, y, cz + jz); ring(.4, .025, steel, x + cx + jx, y + .05, cz + jz, PI / 2); } }
    return { cam: [-4.4, 5, 18.5], at: [-.1, 3.65, 0], fov: 33.5 };
  },
  city(night) {
    const win = (nx, ny, base) => { const m = print(512, 1024, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const l = night && rnd() > .62; g.fillStyle = l ? '#ffd98a' : night ? '#10141f' : rnd() > .7 ? '#8c8c8c' : '#2c2c2c'; g.fillRect((i + .24) * w / nx, (j + .2) * h / ny, w / nx * .52, h / ny * .58); } }); if (night) { m.emissiveMap = m.map; m.emissive = new T.Color('#fff'); m.emissiveIntensity = .55; } return m; };
    const tone = night ? ['#4a5262', '#596274', '#3b4252'] : ['#dcdcdc', '#c4c4c4', '#a9a9a9'], tower = (x, z, w, h, kind, k) => { const m = win(Math.round(w * 5), Math.round(h * 3.2), tone[k % 3]), cap = night ? iron : pale; box(w, h, w * .9, m, x, h / 2, z);
      if (kind === 1) { box(w * .74, h * .24, w * .66, m, x, h * 1.12, z); box(w * .48, h * .16, w * .44, m, x, h * 1.32, z); cyl(.02, w * .16, h * .16, cap, x, h * 1.48, z); bar([x, h * 1.5, z], [x, h * 1.74, z], .025, iron); }
      if (kind === 2) { cyl(.01, w * .66, h * .24, cap, x, h * 1.12, z, 0, PI / 4).geometry = new T.CylinderGeometry(.01, w * .68, h * .24, 4); } if (kind === 3) { cyl(w * .1, w * .1, .5, iron, x - w * .2, h + .25, z); box(w * .4, .3, w * .4, cap, x + w * .15, h + .15, z); } box(w * 1.04, .07, w * .94, cap, x, h, z); };
    [[-9.4, -3, 2, 4.6, 3], [-7.2, -4, 1.8, 6.6, 1], [-5.1, -2.4, 1.9, 5, 2], [-3, -4.2, 1.9, 7.4, 3], [-1.1, -3, 1.7, 5.7, 1], [1, -4.4, 2, 7.8, 1], [3.1, -2.6, 1.9, 5.4, 3], [5.1, -4, 1.7, 7, 2], [7.1, -3, 2, 5.6, 1], [9.3, -3.6, 1.9, 6.4, 3], [-8.4, 0, 2.3, 2.7, 0], [-6, .2, 2, 3.4, 3], [-3.9, .1, 2, 2.5, 0], [-1.8, .3, 1.9, 3.5, 3], [.3, .1, 2.1, 2.7, 0], [2.4, .2, 1.8, 3.6, 2], [4.4, 0, 2, 2.6, 0], [6.4, .3, 1.9, 3.7, 3], [8.6, 0, 2.2, 2.8, 0]].forEach((q, i) => tower(...q, i));
    return { cam: [-3, 4.4, 30], at: [0, 5.7, 0], fov: 25 };
  },
};

/* ---------- photograph: many small lights averaged, so shadows are soft and corners go dark ---------- */
function shoot(name, w, h, arg, N = 72) {
  seed = 11; const s = new T.Scene(); G = new T.Group(); const v = things[name](arg); s.add(G);
  const cam = new T.PerspectiveCamera(v.fov, w / h, 1, 80); cam.position.set(...v.cam); cam.lookAt(...v.at);
  const env = new T.Scene(), panel = (c, x, y, z, q, k) => { const m = new T.Mesh(new T.PlaneGeometry(q, k), new T.MeshBasicMaterial({ color: new T.Color(c, c, c), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  env.add(new T.Mesh(new T.SphereGeometry(30, 32, 16), new T.MeshBasicMaterial({ color: new T.Color(.16, .16, .16), side: T.BackSide }))); panel(5, -9, 7, 5, 6, 10); panel(2.2, 10, 3, 4, 3, 14); panel(3, 0, 13, 0, 12, 5); panel(.02, 0, -9, 0, 30, 30);
  s.environment = new T.PMREMGenerator(R).fromScene(env, .02).texture; s.environmentIntensity = .5;
  const L = new T.DirectionalLight(0xffffff, 1); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); Object.assign(L.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 60 }); L.shadow.bias = -.0006; L.shadow.normalBias = .02; s.add(L, L.target);
  L.target.position.set(...v.at); R.setSize(w, h, false); const gl = R.getContext(), px = new Uint8Array(w * h * 4), sum = new Float32Array(w * h * 4);
  for (let i = 0; i < N; i++) {
    const key = i % 2 === 0, a = i * 2.39996, q = (i + .5) / N; let d;
    if (key) d = new T.Vector3(-.62 + Math.cos(a) * .1 * Math.sqrt(q), .72 + Math.sin(a) * .1 * Math.sqrt(q), .62); else { const y = .08 + .92 * q, r = Math.sqrt(1 - y * y); d = new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r * .8 + .25); }
    L.position.copy(d.normalize().multiplyScalar(26)).add(L.target.position); L.intensity = key ? 3.3 : 2; const j = (n, b) => { let f = 1, r = 0; while (n) { f /= b; r += f * (n % b); n = Math.floor(n / b); } return r - .5; }; cam.setViewOffset(w, h, j(i + 1, 2) * 1.2, j(i + 1, 3) * 1.2, w, h);
    R.render(s, cam); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let k = 0; k < px.length; k++) sum[k] += px[k];
  }
  const c = cv(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), o = im.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = ((h - 1 - y) * w + x) * 4, b = (y * w + x) * 4, A = sum[a + 3] / N; if (A < .5) continue; const f = 255 / A / N; for (let k = 0; k < 3; k++) o[b + k] = sum[a + k] * f; o[b + 3] = A; }
  // old print: grey except red paint and lit lamps, stronger contrast, grain
  for (let b = 0; b < o.length; b += 4) { if (!o[b + 3]) continue; const r = o[b], gr = o[b + 1], bl = o[b + 2], hi = Math.max(r, gr, bl), sat = hi ? (hi - Math.min(r, gr, bl)) / hi : 0, keep = Math.min(1, Math.max(0, (sat - .35) * 5)); let l = (.3 * r + .59 * gr + .11 * bl) / 255; l = Math.pow(l, .82); l = l + (l * l * (3 - 2 * l) - l) * .75; const n = (Math.random() + Math.random() - 1) * 26; for (let k = 0; k < 3; k++) o[b + k] = (l * 250 + 6) * (1 - keep) + [r, gr, bl][k] * 1.06 * keep + n * (.5 + .5 * (1 - Math.abs(l * 2 - 1))); }
  g.putImageData(im, 0, 0); return c;
}
// scissors: a thin uneven white margin
function cut(c, m = 5) { const o = cv(c.width, c.height), g = o.getContext('2d'); for (let i = 0; i < 40; i++) { const a = i / 40 * 2 * PI, r = m * (.75 + .4 * Math.sin(i * 2.3)); g.drawImage(c, Math.cos(a) * r, Math.sin(a) * r); } g.globalCompositeOperation = 'source-in'; g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, o.width, o.height); g.globalCompositeOperation = 'source-over'; g.drawImage(c, 0, 0); return o; }

/* ---------- sky: Poly Haven panorama (CC0) and NASA's moon map (public domain), seen through a lens ---------- */
const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; }), src = { sky: await load('src/sky.jpg'), moon: await load('src/moon.jpg') }; const BULL = { bin: await (await fetch('src/bull/bull.bin')).arrayBuffer(), skin: await load('src/bull/bull.jpg') };
const LENS = `precision highp float;uniform sampler2D t,m;uniform vec2 res;uniform vec4 v;uniform vec3 moon;uniform float night;
vec3 pan(sampler2D s,vec3 d){return texture2D(s,vec2(atan(d.x,-d.z)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5)).rgb;}
float r1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){vec2 uv=(gl_FragCoord.xy-.5*res)/res.y;vec3 d=normalize(vec3(uv*v.z,-1.));float c=cos(v.y),s=sin(v.y);d=vec3(d.x,d.y*c-d.z*s,d.y*s+d.z*c);c=cos(v.x);s=sin(v.x);d=vec3(d.x*c-d.z*s,d.y,d.x*s+d.z*c);
 vec3 k=pan(t,d);float w=min(k.r,k.g)/max(k.b,.01);float cl=smoothstep(.45,.92,w);
 if(night>.5){vec3 n=mix(vec3(.02,.04,.13),vec3(.09,.15,.36),1.-smoothstep(-.5,.5,uv.y));vec2 g=floor(gl_FragCoord.xy/5.);n+=step(.9968,r1(g))*smoothstep(.45,.05,length(fract(gl_FragCoord.xy/5.)-.5))*(.3+.7*r1(g+7.));k=mix(n,vec3(.17,.24,.46)*(.35+1.1*dot(k,vec3(.33))),cl*.8);}
 else{k=mix(k*vec3(.80,.97,1.13),k,cl);k=mix(k,k*k*(3.-2.*k),.45);}
 vec2 q=(uv-moon.xy)/max(moon.z,.0001);float r=length(q);if(moon.z>0.&&r<1.){vec3 N=vec3(q,sqrt(1.-r*r));float l=smoothstep(-.05,.8,dot(N,normalize(vec3(-.6,.3,.7))));vec3 z=pow(pan(m,vec3(N.x,N.y,-N.z)),vec3(.85))*1.25*l;float e=smoothstep(1.,1.-.006/moon.z,r);k=mix(k,night>.5?max(z,vec3(.03,.05,.12)):mix(k,vec3(1.),clamp(z.g,0.,1.)*.9),e*(1.-cl*(night>.5?.75:.95)));}
 gl_FragColor=vec4(k+(r1(gl_FragCoord.xy)-.5)*.014,1.);}`;
let S;
function sky(w, h, o) {
  if (!S) { const c = cv(8, 8), gl = c.getContext('webgl', { preserveDrawingBuffer: true }), p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, LENS]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.linkProgram(p); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const l = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1); [src.sky, src.moon].forEach((i, n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, i); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }); S = { c, gl, u: (n) => gl.getUniformLocation(p, n) }; }
  const { gl, c, u } = S; c.width = w; c.height = h; gl.viewport(0, 0, w, h); gl.uniform1i(u('m'), 1); gl.uniform2f(u('res'), w, h); gl.uniform4f(u('v'), o.yaw, o.pitch, o.zoom, 0); gl.uniform3f(u('moon'), ...(o.moon || [0, 0, 0])); gl.uniform1f(u('night'), o.night ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); const out = cv(w, h); out.getContext('2d').drawImage(c, 0, 0); return out;
}
window.sheet = () => { const o = cv(1600, 1600), g = o.getContext('2d'); g.font = '40px Arial'; for (let i = 0; i < 12; i++) { const x = i % 3 * 533, y = (i / 3 | 0) * 400; g.drawImage(sky(528, 264, { yaw: i * .5236, pitch: .42, zoom: 1 }), x, y); g.fillStyle = '#000'; g.fillText(i, x + 8, y + 310); } return o.toDataURL('image/webp', .9); };

/* ---------- collages ---------- */
function paper(w, h, color) { const c = cv(w, h), g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, w, h); const im = g.getImageData(0, 0, w, h), o = im.data; for (let i = 0; i < o.length; i += 4) { const n = (Math.random() + Math.random() - 1) * 13; o[i] += n; o[i + 1] += n; o[i + 2] += n; } g.putImageData(im, 0, 0); return c; }
function stick(g, c, x, y, h, rot = 0, flip) { const w = c.width * h / c.height; g.save(); g.translate(x, y); g.rotate(rot); if (flip) g.scale(-1, 1); g.shadowColor = 'rgba(20,5,0,.5)'; g.shadowBlur = h * .02; g.shadowOffsetX = h * .01; g.shadowOffsetY = h * .012; g.drawImage(c, -w / 2, -h / 2, w, h); g.restore(); }
const lay = (c) => { const o = cv(c.width, c.height), g = o.getContext('2d'); g.shadowColor = 'rgba(8,20,70,.45)'; g.shadowBlur = c.height * .016; g.shadowOffsetX = c.height * .013; g.shadowOffsetY = c.height * .015; g.drawImage(c, 0, 0); return o; };
const jobs = {
  'sky.webp': () => sky(2400, 1200, { yaw: 5.42, pitch: .5, zoom: .82 }),
  'art.webp': () => sky(1300, 1500, { yaw: 4.42, pitch: .5, zoom: .95, moon: [-.24, .33, .045] }),
  'dusk.webp': () => sky(2400, 1100, { yaw: 3.0, pitch: .62, zoom: .8 }),
  'clear.webp': () => lay(cut(shoot('board', 900, 1300, 0))), 'watch.webp': () => lay(cut(shoot('board', 900, 1300, 1))), 'halt.webp': () => lay(cut(shoot('board', 900, 1300, 2))),
  'scale.webp': () => lay(cut(shoot('scale', 1300, 1250))), 'ticker.webp': () => lay(cut(shoot('ticker', 1200, 1250))), 'bell.webp': () => lay(cut(shoot('bell', 1100, 1250))),
  'floor.webp': () => { const c = paper(2400, 1200, '#e8402a'), g = c.getContext('2d'); g.fillStyle = 'rgba(255,214,170,.16)'; g.beginPath(); g.arc(1200, 520, 520, 0, 7); g.fill(); stick(g, cut(shoot('city', 2400, 1100)), 1200, 690, 1300); stick(g, cut(shoot('bell', 1100, 1250, 'HALTWARD')), 660, 540, 800, -.02); stick(g, cut(shoot('ticker', 1200, 1250)), 1770, 560, 800, .02); stick(g, cut(shoot('bull', 1200, 1400)), 1200, 590, 1010); return c; },
  'night.webp': () => { const c = sky(2400, 1100, { yaw: 4.5, pitch: .45, zoom: .8, night: 1, moon: [.46, .2, .17] }), g = c.getContext('2d'); stick(g, cut(shoot('city', 2400, 1100, true)), 1560, 625, 1130); return c; },
};
window.names = Object.keys(jobs);
window.make = (n, q = .86) => jobs[n]().toDataURL('image/webp', q);
window.ready = true;
