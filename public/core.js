// Kerangka SPA: API, navigasi state, komponen bersama.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VERSI = '1.2';
const state = { user: null, kop: {}, view: 'dashboard', params: {}, dirty: false };
const Views = {};

const ICON = {
  dashboard: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', pendaftaran: 'M15 12a4 4 0 100-8 4 4 0 000 8zm0 2c-3 0-8 1.5-8 4v2h16v-2c0-2.500-5-4-8-4zM5 10V7H3v3H0v2h3v3h2v-3h3v-2z',
  antrean: 'M4 5h2v2H4zm4 0h12v2H8zM4 11h2v2H4zm4 0h12v2H8zM4 17h2v2H4zm4 0h12v2H8z', periksa: 'M6 3v7a5 5 0 0010 0V3h-3v2h1v5a3 3 0 01-6 0V5h1V3zm5 13a6 6 0 0011 1 3 3 0 10-2 0 4 4 0 01-7-1z',
  riwayat: 'M13 3a9 9 0 00-9 9H1l4 4 4-4H6a7 7 0 117 7 7 7 0 01-5-2l-1.400 1.400A9 9 0 1013 3zm-1 5v5l4 2.500 1-1.500-3.500-2V8z', farmasi: 'M6 3h12v3H6zM5 8h14v13H5zm6 3v3H8v2h3v3h2v-3h3v-2h-3v-3z',
  master: 'M12 2C7 2 4 3.500 4 5v14c0 1.500 3 3 8 3s8-1.500 8-3V5c0-1.500-3-3-8-3zm0 2c4 0 6 1 6 1s-2 1-6 1-6-1-6-1 2-1 6-1z', pengguna: 'M9 11a4 4 0 100-8 4 4 0 000 8zm8 0a3 3 0 100-6 3 3 0 000 6zM9 13c-3 0-8 1.500-8 4.500V20h16v-2.500C17 14.500 12 13 9 13zm9 0c3 .5 5 2 5 4.500V20h-4v-3c0-1.500-.5-3-1-4z',
  audit: 'M6 2h9l5 5v15H4V2zm8 2v4h4zM7 12h10v2H7zm0 4h10v2H7z'
};
const MENU = {
  ADMIN: ['dashboard', 'master', 'pengguna', 'audit'], PENDAFTARAN: ['dashboard', 'pendaftaran', 'antrean'],
  DOKTER: ['dashboard', 'antrean', 'periksa', 'riwayat'], FARMASI: ['dashboard', 'farmasi']
};
const LABEL = { dashboard: 'Dashboard', pendaftaran: 'Pendaftaran', antrean: 'Antrean', periksa: 'Periksa', riwayat: 'Riwayat', farmasi: 'Farmasi', master: 'Master Data', pengguna: 'Pengguna', audit: 'Audit Log' };
const svg = (n) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${ICON[n] || ''}"/></svg>`;

const BACA = ['me', 'getKatalog', 'getDashboard', 'listAntrean', 'searchPasien', 'getKunjungan', 'getRiwayat', 'getPrintData', 'listResep', 'listMaster', 'listUsers', 'listAudit', 'suggestObat', 'startPeriksa'];
const memo = new Map();   // tampilan terakhir, hanya di memori tab ini
let katalog = null;
function lupakan() { memo.clear(); }
function getKatalog() {
  if (!katalog || Date.now() - katalog.at > 5 * 60000) {
    const p = api('getKatalog');
    katalog = { p, at: Date.now() };
    p.catch(() => { katalog = null; });
  }
  return katalog.p;
}

async function api(action, payload = {}) {
  if (!BACA.includes(action) || action === 'startPeriksa') lupakan();
  if (['saveDiagnosa', 'saveObat', 'saveMapping', 'importCsv', 'verifyMaster', 'saveUser', 'login', 'logout'].includes(action)) katalog = null;
  let r;
  try {
    const res = await fetch('/api/rpc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, payload }) });
    r = await res.json();
  } catch (e) { r = { ok: false, code: 'JARINGAN', message: 'Tidak dapat terhubung. Periksa koneksi internet.' }; }
  if (r.ok) {
    if (['saveDiagnosa', 'saveObat', 'saveMapping', 'importCsv', 'verifyMaster', 'saveUser'].includes(action)) katalog = null;
    return r.data;
  }
  if (r.code === 'AUTH-EXPIRED' && state.user) { state.user = null; state.dirty = false; lupakan(); katalog = null; $('#modal').innerHTML = ''; showLogin(r.message); }
  const err = new Error(r.message);
  err.code = r.code;
  throw err;
}

function toast(msg, bad) {
  $('#toast').innerHTML = `<div class="${bad ? 'bad' : ''}">${esc(msg)}</div>`;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { $('#toast').innerHTML = ''; }, bad ? 6000 : 3000);
}

/** Jalankan aksi tombol: cegah klik ganda, tampilkan hasil. */
async function run(btn, fn, okMsg) {
  if (btn) btn.disabled = true;
  try { const r = await fn(); if (okMsg) toast(okMsg); return r === undefined ? true : r; }
  catch (e) { toast(`${e.code}: ${e.message}`, true); return false; }
  finally { if (btn) btn.disabled = false; }
}

/** Loading, Error, Empty, Success. Dengan `key`, data terakhir tampil dulu lalu diperbarui di belakang. */
async function load(el, fetcher, render, empty, key) {
  const ticket = (el.ticket = (el.ticket || 0) + 1);
  const show = (data) => {
    if (empty && (!data || (Array.isArray(data) && !data.length))) el.innerHTML = `<div class="card state">${esc(empty)}</div>`;
    else render(data, el);
  };
  const old = key && memo.get(key);
  if (old) show(JSON.parse(old));
  else el.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
  try {
    const data = await fetcher();
    if (ticket !== el.ticket || !el.isConnected) return;
    const json = JSON.stringify(data);
    if (key) memo.set(key, json);
    if (json !== old) show(data);
  } catch (e) {
    if (ticket !== el.ticket || !el.isConnected) return;
    if (old) { toast(`${e.code}: data belum diperbarui`, true); return; }
    el.innerHTML = `<div class="card state"><h3>Gagal memuat (${esc(e.code)})</h3><p>${esc(e.message)}</p><button class="btn">Coba Lagi</button></div>`;
    $('button', el).onclick = () => load(el, fetcher, render, empty, key);
  }
}

function on(el, act, fn) { $$(`[data-act="${act}"]`, el).forEach((b) => { b.onclick = () => fn(b.dataset.id, b); }); }
const chip = (s) => (s ? `<span class="chip ${esc(s)}">${esc(String(s).replace(/_/g, ' '))}</span>` : '');
const alergi = (a) => (a ? `<span class="chip alergi">Alergi: ${esc(a)}</span>` : '');
const tgl = (s) => (s ? new Date(s.length === 10 ? s + 'T00:00:00+07:00' : s).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }) : '');
const jam = (s) => (s ? `${tgl(s)} ${new Date(s).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })}` : '');
const hariIni = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
const umur = (d) => { const [y, m, h] = hariIni().split('-').map(Number), [a, b, c] = String(d).split('-').map(Number); return y - a - (m < b || (m === b && h < c) ? 1 : 0); };
const table = (heads, rows) => `<div class="tablewrap"><table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${heads[i]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const btn = (act, id, label, cls = '') => `<button type="button" class="btn ${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
const header = (title, sub, actions = '') => `<div class="head noprint"><div><h1>${title}</h1><div class="muted">${sub}</div></div><div class="row">${actions}</div></div>`;

function field(name, label, o = {}) {
  const v = o.value ?? '';
  if (o.type === 'checkbox') return `<label class="check ${o.wide ? 'wide' : ''}"><input type="checkbox" name="${name}" ${v ? 'checked' : ''}>${label}</label>`;
  let input;
  if (o.options) input = `<select name="${name}">${o.options.map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  else if (o.type === 'textarea') input = `<textarea name="${name}">${esc(v)}</textarea>`;
  else input = `<input name="${name}" type="${o.type || 'text'}" value="${esc(v)}" ${o.type === 'number' ? 'step="any" inputmode="decimal"' : ''}>`;
  return `<label class="${o.wide ? 'wide' : ''}">${label}${input}</label>`;
}
function values(form) {
  const o = {};
  [...form.elements].forEach((e) => { if (e.name) o[e.name] = e.type === 'checkbox' ? e.checked : e.value; });
  return o;
}

/** Dialog form. submit() boleh melempar error; dialog tetap terbuka. */
function dialog({ title, body, ok = 'Simpan', submit, ready }) {
  const m = $('#modal');
  m.innerHTML = `<div class="veil"><form class="dialog" role="dialog" aria-modal="true" aria-label="${esc(title)}" novalidate><h2>${esc(title)}</h2><div class="grid two">${body}</div><p class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-x>${submit ? 'Batal' : 'Tutup'}</button>${submit ? `<button class="btn">${ok}</button>` : ''}</p></form></div>`;
  const form = $('form', m);
  const close = () => { m.innerHTML = ''; };
  $('[data-x]', m).onclick = close;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!submit) return;
    if (await run($('button:not([data-x])', form), () => submit(values(form), form))) { if (m.contains(form)) close(); }
  };
  if (ready) ready(form, close);
}

function go(view, params = {}) {
  if (state.dirty && !confirm('Perubahan belum disimpan. Tinggalkan halaman?')) return;
  state.dirty = false;
  state.view = view;
  state.params = params;
  render();
  window.scrollTo(0, 0);
}

function render() {
  const u = state.user;
  const menu = MENU[u.role];
  const nav = menu.map((v) => `<button class="nav ${v === state.view ? 'on' : ''}" data-v="${v}">${svg(v)}<span>${LABEL[v]}</span></button>`).join('');
  $('#app').innerHTML = `<div class="shell"><div class="shade"></div>
    <nav class="side"><div class="brand">DokterKu <small>v${VERSI}</small></div>${nav}<div class="who"><b>${esc(u.nama)}</b><br>${u.role}${u.no_sip ? ' • SIP ' + esc(u.no_sip) : ''}<br><button class="btn ghost" data-out style="margin-top:8px">Keluar</button></div></nav>
    <div class="top noprint"><button class="btn ghost" data-menu aria-label="Buka menu">☰ Menu</button><b>DokterKu</b></div>
    <main id="view-${state.view}"></main>
    <div class="bottom">${menu.map((v) => `<button class="${v === state.view ? 'on' : ''}" data-v="${v}">${svg(v)}${LABEL[v].split(' ')[0]}</button>`).join('')}</div></div>`;
  const shell = $('.shell');
  $$('[data-v]').forEach((b) => { b.onclick = () => go(b.dataset.v); });
  $('[data-menu]').onclick = () => shell.classList.add('open');
  $('.shade').onclick = () => shell.classList.remove('open');
  $('[data-out]').onclick = async () => {
    if (state.dirty && !confirm('Perubahan belum disimpan. Tetap keluar?')) return;
    await run(null, () => api('logout'));
    state.user = null; state.dirty = false; lupakan(); katalog = null; showLogin();
  };
  Views[state.view]($('main'));
  if (state.kop.versi !== VERSI) toast('Apps Script belum versi ' + VERSI + '. Perbarui lalu Deploy New version.', true);
}

function showLogin(msg) {
  $('#app').innerHTML = `<div class="login" id="view-login"><div class="box"><div class="art"><h1>DokterKu</h1><p>Rekam medis, antrean, dan farmasi praktik mandiri.</p><img src="klinik.jpg" alt="Ilustrasi klinik"><p class="muted">Prototipe v${VERSI}, gunakan data dummy.</p></div>
  <form novalidate><h2>Masuk Klinik</h2><div class="error" ${msg ? '' : 'hidden'}>${esc(msg)}</div>
  <label>Username<input name="username" autocomplete="username" autocapitalize="none"></label>
  <label>Password<input name="password" type="password" autocomplete="current-password"></label>
  <label class="check"><input type="checkbox" data-show>Tampilkan password</label>
  <button class="btn cta">Masuk ke DokterKu</button></form></div></div>`;
  const form = $('#view-login form');
  $('[data-show]', form).onchange = (e) => { form.elements.password.type = e.target.checked ? 'text' : 'password'; };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const b = $('button', form), box = $('.error', form);
    b.disabled = true; box.hidden = true;
    try {
      masuk(await api('login', { username: form.elements.username.value, password: form.elements.password.value }));
    } catch (err) {
      box.textContent = `${err.code}: ${err.message}`; box.hidden = false; b.disabled = false;
    }
  };
}

function masuk(r) {
  state.user = r.user; state.kop = r.kop; state.view = 'dashboard'; state.params = {};
  lupakan();
  render();
  getKatalog().catch(() => {});   // siapkan di belakang layar
}
async function start() { masuk(await api('me')); }
window.addEventListener('beforeunload', (e) => { if (state.dirty) e.preventDefault(); });
