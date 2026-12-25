// Layar dokter: periksa dan riwayat.
function myQueue(el) {
  el.innerHTML = header('Periksa', 'Pilih pasien dari antrean') + '<div data-list></div>';
  const box = $('[data-list]', el);
  const reload = () => load(box, async () => (await api('listAntrean', { dokter_id: state.user.dokter_id })).filter((k) => k.status === 'MENUNGGU' || k.status === 'DIPERIKSA'),
    (d) => antreanTable(box, d, reload), 'Pilih pasien dari antrean. Saat ini tidak ada pasien menunggu.');
  reload();
}

Views.periksa = (el) => {
  const id = state.params.id;
  if (!id) return myQueue(el);
  load(el, async () => {
    const d = await api('getKunjungan', { id });
    if (d.milik_saya && d.kunjungan.status === 'MENUNGGU') return api('startPeriksa', { id });
    return d;
  }, (d) => periksaForm(el, d));
};

function periksaForm(el, d) {
  const k = d.kunjungan, p = d.pasien, s = d.soap || {};
  const revisi = d.milik_saya && k.status === 'FINAL' && d.resep && d.resep.status === 'DIKEMBALIKAN';
  if (!d.milik_saya || (k.status !== 'DIPERIKSA' && !revisi)) return go('riwayat', { pasien_id: p.id });
  let diagnosa = d.diagnosa.slice();
  let items = d.resep && d.resep.status !== 'BATAL' ? d.resep.items.map((i) => ({ ...i })) : [];
  const dirty = () => { state.dirty = true; };

  el.innerHTML = `${header(esc(p.nama), `<span class="mono">${esc(p.no_rm)}</span> • ${umur(p.tgl_lahir)} th (${p.jk}) • ${esc(vitalText(k))}`, btn('riwayat', p.id, 'Riwayat', 'ghost') + btn('alergi', p.id, 'Ubah Alergi', 'soft'))}
    <p data-alergi>${alergi(p.alergi) || '<span class="chip">Alergi: tidak tercatat</span>'}</p>
    ${revisi ? `<div class="card lemon"><h2>Resep dikembalikan farmasi</h2><p>${esc(d.resep.catatan_farmasi)}</p></div>` : `<p class="muted">Keluhan: ${esc(k.keluhan_awal || '-')}</p>`}
    <div class="${revisi ? '' : 'split'}">
    ${revisi ? '' : `<div><form class="card" data-soap><h2>Catatan SOAP</h2><div class="grid two">${['Subjective', 'Objective', 'Assessment', 'Plan'].map((t) => field(t.toLowerCase(), t, { type: 'textarea', value: s[t.toLowerCase()] })).join('')}</div></form>
      <div class="card"><div class="between"><h2>Diagnosa ICD-10</h2>${btn('newDiag', '', '+ Diagnosa Baru', 'ghost')}</div><div data-diagpick></div><div data-diag></div>
      <form data-rujuk>${field('rujukan', 'Rujuk ke fasilitas lanjutan', { type: 'checkbox', value: s.rujukan })}${field('catatan_rujukan', 'Catatan rujukan (tujuan dan alasan)', { value: s.catatan_rujukan })}</form></div></div>`}
    <div>${revisi ? '' : '<div class="card lemon"><h2>Saran Obat</h2><div data-saran></div></div>'}</div></div>
    <div class="card"><div class="between"><h2>Resep Obat</h2>${btn('newObat', '', '+ Obat Baru', 'ghost')}</div><div data-obatpick></div><div data-items></div></div>
    <div class="row" style="justify-content:flex-end">${revisi ? btn('kirim', '', 'Kirim Revisi ke Farmasi', 'cta') : btn('draft', '', 'Simpan Draft') + btn('final', '', 'Finalisasi', 'cta')}</div>`;

  const addObat = (o) => {
    if (items.some((i) => i.obat_id === o.id)) return toast('Obat sudah ada di resep', true);
    items.push({ obat_id: o.id, nama: o.nama, kekuatan: o.kekuatan, sediaan: o.sediaan, jumlah: '', dosis: '', aturan_pakai: '', catatan: '' });
    dirty(); drawItems();
  };
  function drawItems() {
    const box = $('[data-items]', el);
    box.innerHTML = items.length ? items.map((i, n) => `<div class="item" data-n="${n}"><div class="between"><b>${esc(i.nama)} ${esc(i.kekuatan)} ${esc(i.sediaan)}</b>${btn('del', n, 'Hapus', 'ghost')}</div>
      <div class="grid">${field('jumlah', 'Jumlah *', { type: 'number', value: i.jumlah })}${field('dosis', 'Dosis *', { value: i.dosis })}${field('aturan_pakai', 'Aturan pakai *', { value: i.aturan_pakai })}${field('catatan', 'Catatan', { value: i.catatan, wide: true })}</div></div>`).join('') : '<p class="muted">Belum ada obat.</p>';
    $$('[data-n] input', box).forEach((inp) => { inp.oninput = () => { items[inp.closest('[data-n]').dataset.n][inp.name] = inp.value; dirty(); }; });
    on(box, 'del', (n) => { items.splice(Number(n), 1); dirty(); drawItems(); });
  }

  const addDiag = (x) => {
    if (diagnosa.some((v) => v.diagnosa_id === x.id)) return;
    diagnosa.push({ ...x, diagnosa_id: x.id, jenis: diagnosa.some((v) => v.jenis === 'UTAMA') ? 'SEKUNDER' : 'UTAMA' });
    if (x.perlu_rujukan && x.catatan_rujukan) toast('Perlu rujukan: ' + x.catatan_rujukan);
    dirty(); drawDiag();
  };
  function drawDiag() {
    const box = $('[data-diag]', el);
    box.innerHTML = diagnosa.length ? diagnosa.map((x, n) => `<div class="item"><div class="between"><span><span class="mono">${esc(x.kode_icd10)}</span> ${esc(x.nama)}<br>
      ${x.daftar_144 ? '<span class="chip">Daftar 144</span>' : ''} ${x.perlu_rujukan ? '<span class="chip alergi">Perlu Rujukan</span>' : ''} ${x.verifikasi === 'BELUM_DIVERIFIKASI' ? chip(x.verifikasi) : ''}</span>${btn('del', n, 'Hapus', 'ghost')}</div>
      <select data-n="${n}" aria-label="Jenis diagnosa">${['UTAMA', 'SEKUNDER'].map((j) => `<option ${x.jenis === j ? 'selected' : ''}>${j}</option>`).join('')}</select></div>`).join('') : '<p class="muted">Belum ada diagnosa.</p>';
    $$('select', box).forEach((sel) => { sel.onchange = () => { diagnosa[sel.dataset.n].jenis = sel.value; dirty(); }; });
    on(box, 'del', (n) => { diagnosa.splice(Number(n), 1); dirty(); drawDiag(); });
    const saran = $('[data-saran]', el);
    if (!diagnosa.length) { saran.ticket = (saran.ticket || 0) + 1; saran.innerHTML = '<p class="muted">Pilih diagnosa untuk melihat saran.</p>'; return; }
    load(saran, () => api('suggestObat', { diagnosa_ids: diagnosa.map((x) => x.diagnosa_id) }), (list) => {
      saran.innerHTML = list.map((o, i) => `<div class="item between"><span>${esc(o.nama)} ${esc(o.kekuatan)}<br>${o.fornas ? '<span class="chip FINAL">Fornas</span>' : ''} ${o.verifikasi === 'BELUM_DIVERIFIKASI' ? chip(o.verifikasi) : ''}<div class="muted">${esc(o.catatan_map)}</div></span>${btn('pick', i, 'Pilih')}</div>`).join('');
      on(saran, 'pick', (i) => addObat(list[Number(i)]));
    }, 'Belum ada pemetaan obat untuk diagnosa ini.');
  }

  const payload = () => ({
    ...values($('[data-soap]', el)), ...values($('[data-rujuk]', el)), kunjungan_id: k.id, version: k.version,
    diagnosa: diagnosa.map((x) => ({ diagnosa_id: x.diagnosa_id, jenis: x.jenis })), items
  });
  const saved = (r, msg) => { state.dirty = false; toast(msg); periksaForm(el, r); };

  picker($('[data-obatpick]', el), 'obat', 'Cari obat', addObat);
  on(el, 'newObat', () => masterForm('obat', {}, addObat));
  drawItems();
  if (!revisi) {
    picker($('[data-diagpick]', el), 'diagnosa', 'Cari kode atau nama diagnosa', addDiag);
    on(el, 'newDiag', () => masterForm('diagnosa', {}, addDiag));
    drawDiag();
    $('[data-soap]', el).oninput = dirty;
    $('[data-rujuk]', el).oninput = dirty;
    $$('[data-soap],[data-rujuk]', el).forEach((f) => { f.onsubmit = (e) => e.preventDefault(); });
  }
  on(el, 'riwayat', (pasien_id) => go('riwayat', { pasien_id }));
  on(el, 'alergi', (pid) => dialog({ title: 'Alergi pasien', body: field('alergi', 'Riwayat alergi', { wide: true, value: p.alergi }),
    submit: async (v) => { const r = await api('savePasien', { id: pid, alergi: v.alergi }); p.alergi = r.alergi; $('[data-alergi]', el).innerHTML = alergi(p.alergi) || '<span class="chip">Alergi: tidak tercatat</span>'; toast('Alergi disimpan'); } }));
  on(el, 'draft', async (_, b) => { const r = await run(b, () => api('saveSoap', payload())); if (r) saved(r, 'Draft disimpan'); });
  on(el, 'final', () => dialog({
    title: 'Finalisasi kunjungan?', ok: 'Ya, Finalisasi',
    body: `<p class="wide">SOAP dan diagnosa akan terkunci. Koreksi hanya lewat adendum, dan resep (${items.length} obat) dikirim ke Farmasi.</p>${p.alergi ? `<p class="wide">${alergi(p.alergi)}</p>` : ''}`,
    submit: async () => { await api('finalizeKunjungan', payload()); state.dirty = false; toast('Kunjungan difinalisasi'); setTimeout(() => go('riwayat', { pasien_id: p.id })); }
  }));
  on(el, 'kirim', async (_, b) => {
    if (await run(b, () => api('reviseResep', { kunjungan_id: k.id, items }), 'Revisi dikirim')) { state.dirty = false; go('dashboard'); }
  });
}

Views.riwayat = (el) => {
  const pasien_id = state.params.pasien_id;
  if (!pasien_id) {
    el.innerHTML = header('Riwayat Pasien', 'Cari pasien untuk membaca riwayat') + '<form class="card row" style="flex-wrap:nowrap"><input name="q" placeholder="Nama, No. RM, NIK, atau No. HP" aria-label="Cari pasien"><button class="btn">Cari</button></form><div data-list></div>';
    const form = $('form', el), box = $('[data-list]', el);
    form.onsubmit = (e) => {
      e.preventDefault();
      load(box, () => api('searchPasien', { q: form.elements.q.value }), (list) => {
        box.innerHTML = list.map((p) => `<div class="card between"><div><h3>${esc(p.nama)}</h3><span class="mono muted">${esc(p.no_rm)} • ${umur(p.tgl_lahir)} th</span></div>${btn('open', p.id, 'Buka')}</div>`).join('');
        on(box, 'open', (id) => go('riwayat', { pasien_id: id }));
      }, 'Pasien tidak ditemukan');
    };
    return;
  }
  const draw = () => load(el, () => api('getRiwayat', { pasien_id }), (d) => {
    const p = d.pasien;
    el.innerHTML = header('Riwayat Pasien', `<b>${esc(p.nama)}</b> <span class="mono">${esc(p.no_rm)}</span> • ${umur(p.tgl_lahir)} th (${p.jk}) ${alergi(p.alergi)}`, btn('cari', '', 'Pasien Lain', 'ghost')) +
      (d.kunjungan.map((v) => {
        const k = v.kunjungan, s = v.soap;
        return `<div class="card ${v.milik_saya ? '' : 'lemon'}"><div class="between"><div><span class="mono muted">${tgl(k.tanggal)}</span><h3>${esc(v.dokter_nama)}${v.milik_saya ? ' (Kunjungan Anda)' : ''}</h3></div><div class="row">${v.milik_saya ? '' : '<span class="chip">Hanya Baca</span>'}${chip(k.status)}</div></div>
          <div class="muted">${esc(vitalText(k))}</div>
          ${v.diagnosa.map((x) => `<p><b><span class="mono">${esc(x.kode_icd10)}</span> ${esc(x.nama)}</b> (${x.jenis})</p>`).join('')}
          ${s ? ['subjective', 'objective', 'assessment', 'plan'].map((f) => `<div><b>${f[0].toUpperCase()}:</b> ${esc(s[f] || '-')}</div>`).join('') : '<p class="muted">Belum ada catatan.</p>'}
          ${s && s.rujukan ? `<p><b>Rujukan:</b> ${esc(s.catatan_rujukan || 'Ya')}</p>` : ''}
          ${v.resep && v.resep.items.length ? `<p><b>Resep</b> ${chip(v.resep.status)}<br>${v.resep.items.map((i) => esc(`${i.nama} ${i.kekuatan}, ${i.jumlah} ${i.sediaan}, ${i.aturan_pakai}`)).join('<br>')}</p>` : ''}
          ${v.adendum.map((a) => `<div class="item"><b>ADENDUM • ${esc(a.penulis)} • ${jam(a.created_at)}</b><div>Alasan: ${esc(a.alasan)}</div><div>${esc(a.isi)}</div></div>`).join('')}
          <div class="row">${k.status === 'FINAL' ? btn('rme', k.id, 'Cetak RME', 'ghost') + btn('resume', k.id, 'Cetak Resume', 'ghost') : ''}${v.milik_saya && k.status === 'FINAL' ? btn('adendum', k.id, 'Tambah Adendum') : ''}${v.milik_saya && k.status === 'DIPERIKSA' ? btn('lanjut', k.id, 'Lanjutkan Periksa') : ''}${v.milik_saya && v.resep && v.resep.status === 'DIKEMBALIKAN' ? btn('lanjut', k.id, 'Revisi Resep', 'cta') : ''}</div></div>`;
      }).join('') || '<div class="card state">Belum ada riwayat</div>');
    on(el, 'cari', () => go('riwayat'));
    on(el, 'rme', (id) => cetak(id, 'rme'));
    on(el, 'resume', (id) => cetak(id, 'resume'));
    on(el, 'lanjut', (id) => go('periksa', { id }));
    on(el, 'adendum', (kunjungan_id) => dialog({ title: 'Tambah Adendum', body: field('alasan', 'Alasan koreksi *', { wide: true }) + field('isi', 'Isi adendum *', { type: 'textarea', wide: true }),
      submit: async (v) => { await api('addAdendum', { ...v, kunjungan_id }); toast('Adendum disimpan'); draw(); } }));
  });
  draw();
};

start().catch((e) => showLogin(e.code === 'AUTH-EXPIRED' ? '' : `${e.code}: ${e.message}`));
