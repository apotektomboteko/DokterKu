// Proxy Vercel: menyimpan secret, mem-hash password (scrypt), dan memegang token di cookie HttpOnly.
const crypto = require('crypto');

const COOKIE = 'dk_session';
const hash = (password, salt) => crypto.scryptSync(password, salt, 64).toString('base64');
const same = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

async function gas(action, payload, token) {
  const r = await fetch(process.env.GAS_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: process.env.API_SECRET, action, payload, token }),
    redirect: 'follow'
  });
  try { return await r.json(); } catch (e) {
    return { ok: false, code: 'BACKEND', message: 'Backend tidak merespons dengan benar. Periksa URL dan akses deployment GAS.' };
  }
}

function setCookie(req, res, value, maxAge) {
  const secure = (req.headers['x-forwarded-proto'] || 'https') === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`);
}

function checkPassword(p) {
  if (typeof p !== 'string' || p.length < 8 || p.length > 128) return { ok: false, code: 'VALIDASI', message: 'Password 8 sampai 128 karakter.' };
}

async function handle(req, res) {
  const { action, payload = {} } = req.body || {};
  const token = (String(req.headers.cookie || '').match(new RegExp(`${COOKIE}=([^;]+)`)) || [])[1];

  if (action === 'bootstrapAdmin' || action === 'getSalt') return { ok: false, code: 'FORBIDDEN', message: 'Akses ditolak.' };

  if (action === 'login') {
    const username = String(payload.username || '').trim().toLowerCase();
    const password = String(payload.password || '');
    if (!username || !password || password.length > 128) return { ok: false, code: 'AUTH-401', message: 'Username atau password salah.' };
    let s = await gas('getSalt', { username });
    if (!s.ok) return s;
    const { BOOTSTRAP_ADMIN_USER: bu, BOOTSTRAP_ADMIN_PASSWORD: bp } = process.env;
    if (s.data.belum_ada_user && bu && bp && bp.length >= 8 && same(username, bu.toLowerCase()) && same(password, bp)) {
      const salt = crypto.randomBytes(16).toString('base64');
      const made = await gas('bootstrapAdmin', { username, salt, password_hash: hash(password, salt) });
      if (!made.ok) return made;
      s = await gas('getSalt', { username });
      if (!s.ok) return s;
    }
    const r = await gas('login', { username, password_hash: hash(password, s.data.salt) });
    if (!r.ok) return r;
    setCookie(req, res, r.data.token, 12 * 3600);
    return { ok: true, data: { user: r.data.user, kop: r.data.kop } };
  }

  if (!token) return { ok: false, code: 'AUTH-EXPIRED', message: 'Silakan masuk.' };

  const body = { ...payload };
  if (action === 'saveUser') {
    delete body.password_hash;
    delete body.salt;
    if (body.password) {
      const bad = checkPassword(body.password);
      if (bad) return bad;
      body.salt = crypto.randomBytes(16).toString('base64');
      body.password_hash = hash(body.password, body.salt);
    }
    delete body.password;
  }
  const r = await gas(String(action), body, token);
  if (action === 'logout' || r.code === 'AUTH-EXPIRED') setCookie(req, res, '', 0);
  return r;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const origin = req.headers.origin;
  const json = String(req.headers['content-type'] || '').startsWith('application/json');
  if (req.method !== 'POST' || !json || (origin && new URL(origin).host !== req.headers.host)) {
    return res.status(403).json({ ok: false, code: 'FORBIDDEN', message: 'Permintaan ditolak.' });
  }
  if (!process.env.GAS_API_URL || !process.env.API_SECRET) {
    return res.status(200).json({ ok: false, code: 'CONFIG', message: 'GAS_API_URL dan API_SECRET belum diatur di Vercel.' });
  }
  try {
    res.status(200).json(await handle(req, res));
  } catch (e) {
    console.error(e.message);
    res.status(200).json({ ok: false, code: 'PROXY', message: 'Gagal menghubungi server.' });
  }
};
