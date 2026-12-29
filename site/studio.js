const $ = (id) => document.getElementById(id);
const say = (id, text = '', kind = '') => { $(id).textContent = text; $(id).dataset.kind = kind; };
async function call(path, body) {
  try { const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}); return { code: r.status, ...(await r.json()) }; }
  catch { return { code: 0, error: 'offline' }; }
}
const WORDS = {
  password: 'Kata sandi salah.', locked: 'Terlalu banyak percobaan. Coba lagi 5 menit lagi.', offline: 'Server tidak menjawab. Pastikan Haltward sedang berjalan.',
  address: 'Itu bukan alamat kontrak. Alamat diawali 0x dan panjangnya 42 karakter.', nocode: 'Tidak ada kontrak di alamat ini di Robinhood Chain. Cek lagi: mungkin salah salin, alamat dompet, atau kontrak di jaringan lain.',
  unchecked: 'Robinhood Chain tidak menjawab, jadi alamat ini belum bisa dicek.', signin: 'Sesi habis. Masuk lagi.',
};
const words = (r) => WORDS[r.error] || 'Gagal. Coba lagi.';
let shown = null;
function show(c) {
  shown = c.address; const name = [c.name, c.symbol && `(${c.symbol})`].filter(Boolean).join(' ');
  $('state').textContent = c.address ? `Tampil di website sekarang: ${name ? `${name}, ` : ''}${c.address}${c.checked ? '' : '. Belum terbukti ada di Robinhood Chain.'}` : 'Belum ada CA. Website menulis “not published yet”.';
  $('remove').hidden = !c.address; $('address').value = c.address || '';
}
async function open(signedIn) {
  $('login').hidden = signedIn; $('edit').hidden = !signedIn;
  if (signedIn) { const c = await call('/api/contract'); if (c.error) say('msg', words(c), 'bad'); else show(c); $('address').focus(); } else $('password').focus();
}
$('show').onclick = () => { const on = $('password').type === 'password'; $('password').type = on ? 'text' : 'password'; $('show').textContent = on ? 'Tutup' : 'Lihat'; $('show').setAttribute('aria-pressed', on); };
$('login').onsubmit = async (e) => {
  e.preventDefault(); $('enter').disabled = true; say('login-msg', 'Memeriksa…'); const r = await call('/api/studio/login', { password: $('password').value }); $('enter').disabled = false;
  if (r.code !== 200) { say('login-msg', words(r), 'bad'); $('password').select(); return; } $('password').value = ''; say('login-msg'); say('msg'); open(true);
};
async function save(address, anyway = false) {
  for (const b of ['save', 'anyway', 'remove']) $(b).disabled = true; say('msg', address ? 'Mengecek di Robinhood Chain…' : 'Menghapus…');
  const r = await call('/api/studio/contract', { address, anyway }); for (const b of ['save', 'anyway', 'remove']) $(b).disabled = false;
  $('anyway').hidden = r.code !== 409;
  if (r.code === 200) { show(r); say('msg', address ? 'Tersimpan. CA sudah tampil di halaman depan.' : 'CA sudah dihapus dari halaman depan.', 'good'); } else if (r.code === 401) { await open(false); say('login-msg', words(r), 'bad'); } else say('msg', words(r), 'bad');
}
$('edit').onsubmit = (e) => { e.preventDefault(); const a = $('address').value.trim(); if (a) save(a); else say('msg', 'Tempel CA dulu.', 'bad'); };
$('anyway').onclick = () => save($('address').value.trim(), true);
$('address').oninput = () => { $('anyway').hidden = true; say('msg'); };
$('remove').onclick = () => { if (confirm(`Hapus CA ini dari website?\n${shown}`)) save(''); };
$('leave').onclick = async () => { const r = await call('/api/studio/logout', {}); if (r.code === 200 || r.code === 401) open(false); else say('msg', words(r), 'bad'); };
const r = await call('/api/studio'); await open(Boolean(r.signedIn)); if (r.error) say('login-msg', words(r), 'bad');
