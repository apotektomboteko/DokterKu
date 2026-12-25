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
    if (state.params.mulai) return api('startPeriksa', { id });   // satu panggilan saja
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
  // Draf kosong diisi dari pendaftaran; catatan yang sudah disimpan tidak diubah.
  const barisVital = (v) => (vitalText(v) ? `Tanda vital: ${vitalText(v)}` : '');
  // Catatan bebas dari versi lama dipindah ke kolom tambahan agar tidak hilang.
  const lama = (teks, pola) => String(teks || '').split('\n').filter((x) => x.trim() && !pola.test(x)).join('\n');
  const awal = {
    subjective: s.subjective || (k.keluhan_awal ? `Keluhan: ${k.keluhan_awal}` : ''),
    objective: s.objective || barisVital(k),
    catatan_assessment: s.catatan_assessment || lama(s.assessment, /^[A-Z]\d{2}(\.\d+)? - /),
    nonfarmakologi: s.nonfarmakologi || lama(s.plan, /^R\/ /)
  };

  el.innerHTML = `${header(esc(p.nama), `<span class="mono">${esc(p.no_rm)}</span> • ${umur(p.tgl_lahir)} th (${p.jk}) • ${esc(vitalText(k))}`, btn('riwayat', p.id, 'Riwayat', 'ghost') + btn('alergi', p.id, 'Ubah Alergi', 'soft'))}
    <p data-alergi>${alergi(p.alergi) || '<span class="chip">Alergi: tidak tercatat</span>'}</p>
    ${revisi ? `<div class="card lemon"><h2>Resep dikembalikan farmasi</h2><p>${esc(d.resep.catatan_farmasi)}</p></div>` : `<p class="muted">Keluhan: ${esc(k.keluhan_awal || '-')}</p>`}
    ${revisi ? '' : `<form class="card lemon" data-vital><h2>Tanda Vital</h2><p class="muted">Terisi dari pendaftaran. Cek, lalu lengkapi yang kosong.</p>${vitalInputs(k)}</form>
    <form class="card" data-soap><h2>S &amp; O</h2><div class="grid two">${field('subjective', 'Subjective (keluhan)', { type: 'textarea', value: awal.subjective })}${field('objective', 'Objective (pemeriksaan)', { type: 'textarea', value: awal.objective })}</div></form>
    <div class="split"><div class="card"><div class="between"><h2>A — Assessment (ICD-10)</h2>${btn('newDiag', '', '+ Diagnosa Baru', 'ghost')}</div><div data-diagpick></div><div data-diag></div>
      <label>Assessment (otomatis dari diagnosa)<textarea data-a readonly></textarea></label>
      <form data-catatan>${field('catatan_assessment', 'Catatan tambahan (opsional)', { value: awal.catatan_assessment })}</form></div>
      <div class="card lemon"><h2>Saran Obat</h2><div data-saran></div></div></div>`}
    <div class="card"><div class="between"><h2>P — Plan: Resep Obat</h2>${btn('newObat', '', '+ Obat Baru', 'ghost')}</div><div data-obatpick></div><div data-items></div>
      <datalist id="dl-waktu">${['sesudah makan', 'sebelum makan', 'saat makan', 'sebelum tidur', 'bila perlu'].map((x) => `<option value="${x}">`).join('')}</datalist>
      <datalist id="dl-cara">${['Per Oral (diminum)', 'Dioleskan pada kulit', 'Diteteskan pada mata', 'Dioleskan pada mata', 'Diteteskan pada telinga', 'Dihirup (inhalasi)', 'Injeksi', 'Per rektal'].map((x) => `<option value="${x}">`).join('')}</datalist>
      ${revisi ? '' : `<label>Plan (otomatis dari resep)<textarea data-p readonly></textarea></label>
      <form data-rencana>${field('nonfarmakologi', 'Terapi nonfarmakologi (tidak wajib)', { type: 'textarea', value: awal.nonfarmakologi })}${field('rujukan', 'Rujuk ke fasilitas lanjutan', { type: 'checkbox', value: s.rujukan })}${field('catatan_rujukan', 'Catatan rujukan (tujuan dan alasan)', { value: s.catatan_rujukan })}</form>`}</div>
    <div class="row" style="justify-content:flex-end">${revisi ? btn('kirim', '', 'Kirim Revisi ke Farmasi', 'cta') : btn('draft', '', 'Simpan Draft') + btn('final', '', 'Finalisasi', 'cta')}</div>`;

  // Dosis disimpan sebagai "frekuensi x sekali pakai", mis. "2 x 1 tab".
  const pecah = (i) => { const m = /^(\d+)\s*x\s*(.+)$/i.exec(i.dosis || ''); return { ...i, frek: m ? m[1] : '', takar: m ? m[2] : i.dosis || '' }; };
  const susun = (i) => { i.dosis = i.frek && i.takar ? `${i.frek} x ${i.takar}` : i.takar || ''; };
  const caraAwal = (sediaan) => {
    const x = String(sediaan).toLowerCase();
    if (x.includes('mata')) return x.includes('salep') ? 'Dioleskan pada mata' : 'Diteteskan pada mata';
    if (x.includes('telinga')) return 'Diteteskan pada telinga';
    if (/krim|salep|gel/.test(x)) return 'Dioleskan pada kulit';
    if (/inhaler|nebul/.test(x)) return 'Dihirup (inhalasi)';
    if (x.includes('injeksi')) return 'Injeksi';
    if (x.includes('rektal')) return 'Per rektal';
    return /tablet|kapsul|sirup|suspensi|serbuk/.test(x) ? 'Per Oral (diminum)' : '';
  };
  items = items.map(pecah);
  function tulisOtomatis() {
    const a = $('[data-a]', el), pl = $('[data-p]', el);
    if (a) a.value = diagnosa.slice().sort((x, y) => (x.jenis === 'UTAMA' ? 0 : 1) - (y.jenis === 'UTAMA' ? 0 : 1)).map((x) => `${x.kode_icd10} - ${x.nama} (${x.jenis === 'UTAMA' ? 'Utama' : 'Sekunder'})`).join('\n');
    if (pl) pl.value = items.map((i) => `R/ ${namaObat(i)} No. ${i.jumlah || '?'} - ${signa(i)}`).join('\n');
  }

  const addObat = (o) => {
    if (items.some((i) => i.obat_id === o.id)) return toast('Obat sudah ada di resep', true);
    items.push({ obat_id: o.id, nama: o.nama, kekuatan: o.kekuatan, sediaan: o.sediaan, jumlah: '', frek: '', takar: '', dosis: '', aturan_pakai: '', cara: caraAwal(o.sediaan), catatan: '' });
    dirty(); drawItems();
  };
  function drawItems() {
    const box = $('[data-items]', el);
    box.innerHTML = items.length ? items.map((i, n) => `<div class="item" data-n="${n}"><div class="between"><b>${esc(i.nama)} ${esc(i.kekuatan)} ${esc(i.sediaan)}</b>${btn('del', n, 'Hapus', 'ghost')}</div>
      <div class="grid">${field('jumlah', 'Jumlah *', { type: 'number', value: i.jumlah })}${field('frek', 'Berapa kali sehari', { type: 'number', value: i.frek })}${field('takar', 'Sekali pakai * (mis. 1 tab)', { value: i.takar })}${field('aturan_pakai', 'Waktu pakai', { value: i.aturan_pakai })}${field('cara', 'Cara pemberian', { value: i.cara })}${field('catatan', 'Keterangan (mis. diminum malam)', { value: i.catatan })}</div></div>`).join('') : '<p class="muted">Belum ada obat.</p>';
    $$('[name=aturan_pakai]', box).forEach((x) => x.setAttribute('list', 'dl-waktu'));
    $$('[name=cara]', box).forEach((x) => x.setAttribute('list', 'dl-cara'));
    $$('[data-n] input', box).forEach((inp) => { inp.oninput = () => { const it = items[inp.closest('[data-n]').dataset.n]; it[inp.name] = inp.value; susun(it); dirty(); tulisOtomatis(); }; });
    on(box, 'del', (n) => { items.splice(Number(n), 1); dirty(); drawItems(); });
    tulisOtomatis();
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
    $$('select', box).forEach((sel) => { sel.onchange = () => { diagnosa[sel.dataset.n].jenis = sel.value; dirty(); tulisOtomatis(); }; });
    tulisOtomatis();
    on(box, 'del', (n) => { diagnosa.splice(Number(n), 1); dirty(); drawDiag(); });
    const saran = $('[data-saran]', el);
    if (!diagnosa.length) { saran.ticket = (saran.ticket || 0) + 1; saran.innerHTML = '<p class="muted">Pilih diagnosa untuk melihat saran.</p>'; return; }
    const ids = diagnosa.map((x) => x.diagnosa_id);
    load(saran, async () => {
      const kat = await getKatalog();
      const obat = new Map(kat.obat.map((o) => [o.id, o]));
      const hasil = new Map();
      kat.map.filter((m) => ids.includes(m.diagnosa_id) && obat.has(m.obat_id) && !hasil.has(m.obat_id))
        .forEach((m) => hasil.set(m.obat_id, { ...obat.get(m.obat_id), catatan_map: m.catatan }));
      return [...hasil.values()];
    }, (list) => {
      saran.innerHTML = list.map((o, i) => `<div class="item between"><span>${esc(o.nama)} ${esc(o.kekuatan)} ${esc(o.sediaan)}<br>${o.fornas ? '<span class="chip FINAL">Fornas</span>' : ''} ${o.verifikasi === 'BELUM_DIVERIFIKASI' ? chip(o.verifikasi) : ''}<div class="muted">${esc(o.catatan_map)}</div></span>${btn('pick', i, 'Pilih')}</div>`).join('');
      on(saran, 'pick', (i) => addObat(list[Number(i)]));
    }, 'Belum ada pemetaan obat untuk diagnosa ini.');
  }

  const payload = () => ({
    ...values($('[data-soap]', el)), ...values($('[data-catatan]', el)), ...values($('[data-rencana]', el)), vital: values($('[data-vital]', el)), kunjungan_id: k.id, version: k.version,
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
    const fv = $('[data-vital]', el);
    fv.onsubmit = (e) => e.preventDefault();
    fv.oninput = () => {
      dirty();
      const o = $('[name=objective]', el), baris = barisVital(values(fv));
      const lain = o.value.split('\n').filter((x) => !x.startsWith('Tanda vital:')).join('\n');
      o.value = [baris, lain].filter(Boolean).join('\n');
    };
    $('[data-catatan]', el).oninput = dirty;
    $('[data-rencana]', el).oninput = dirty;
    $$('[data-soap],[data-catatan],[data-rencana]', el).forEach((f) => { f.onsubmit = (e) => e.preventDefault(); });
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
    const hadir = d.kunjungan.filter((v) => v.kunjungan.status !== 'BATAL');
    const baris = (v) => {
      const k = v.kunjungan, s = v.soap, obat = v.resep ? v.resep.items : [];
      const bagian = (j, t) => `<p class="soap"><b>${j}</b> ${esc(t || '-')}</p>`;
      return `<details class="visit"><summary>
          <span class="mono">${tgl(k.tanggal)}</span>
          <span><b>${v.diagnosa.map((x) => esc(`${x.kode_icd10} ${x.nama}`)).join(', ') || esc(k.keluhan_awal || 'Belum ada diagnosa')}</b><br><span class="muted">${esc(v.dokter_nama)}${obat.length ? ' • ' + obat.map((i) => esc(i.nama)).join(', ') : ''}</span></span>
          ${chip(k.status)}</summary>
        <div class="muted">${esc(vitalText(k))}</div>
        ${s ? bagian('S', s.subjective) + bagian('O', s.objective) + bagian('A', [s.assessment, s.catatan_assessment].filter(Boolean).join('\n')) + bagian('P', s.plan) + (s.nonfarmakologi ? bagian('Nonfarmakologi:', s.nonfarmakologi) : '') : '<p class="muted">Belum ada catatan SOAP.</p>'}
        ${s && s.rujukan ? bagian('Rujukan:', s.catatan_rujukan || 'Ya') : ''}
        ${obat.length ? `<p class="soap"><b>Resep${v.resep.revisi > 1 ? ' revisi ' + v.resep.revisi : ''}</b> ${chip(v.resep.status)}\n${obat.map((i) => esc(`${namaObat(i)} No. ${i.jumlah} - ${signa(i)}`)).join('\n')}</p>` : ''}
        ${v.adendum.map((a) => `<div class="item"><b>ADENDUM • ${esc(a.penulis)} • ${jam(a.created_at)}</b><div>Alasan: ${esc(a.alasan)}</div><div>${esc(a.isi)}</div></div>`).join('')}
        <div class="row">${v.milik_saya ? '' : '<span class="chip">Hanya Baca</span>'}${k.status === 'FINAL' ? btn('rme', k.id, 'Cetak RME', 'ghost') + btn('resume', k.id, 'Cetak Resume', 'ghost') + (v.resep && ['DIKIRIM', 'DIVERIFIKASI', 'DISERAHKAN'].includes(v.resep.status) ? btn('resep', k.id, 'Cetak Resep', 'ghost') : '') : ''}${v.milik_saya && k.status === 'FINAL' ? btn('adendum', k.id, 'Tambah Adendum') : ''}${v.milik_saya && k.status === 'DIPERIKSA' ? btn('lanjut', k.id, 'Lanjutkan Periksa') : ''}${v.milik_saya && v.resep && v.resep.status === 'DIKEMBALIKAN' ? btn('lanjut', k.id, 'Revisi Resep', 'cta') : ''}</div>
      </details>`;
    };
    el.innerHTML = header('Rekam Medis', `<b>${esc(p.nama)}</b> <span class="mono">${esc(p.no_rm)}</span> • ${umur(p.tgl_lahir)} th (${p.jk})`, btn('ringkasan', '', 'Cetak Ringkasan') + btn('cari', '', 'Pasien Lain', 'ghost')) +
      `<div class="card"><div class="row">${alergi(p.alergi) || '<span class="chip">Alergi: tidak tercatat</span>'}<span class="chip">${hadir.length} kunjungan</span>${hadir.length ? `<span class="chip">Terakhir ${tgl(hadir[0].kunjungan.tanggal)}</span>` : ''}</div></div>
      <div class="card">${d.kunjungan.map(baris).join('') || '<div class="state">Belum ada riwayat</div>'}</div>`;
    const first = $('details', el);
    if (first) first.open = true;
    const printBack = (jenis, q) => go('cetak', { ...q, jenis, back: 'riwayat', backParams: { pasien_id } });
    on(el, 'ringkasan', () => printBack('ringkasan', { pasien_id }));
    on(el, 'cari', () => go('riwayat'));
    ['rme', 'resume', 'resep'].forEach((j) => on(el, j, (id) => printBack(j, { kunjungan_id: id })));
    on(el, 'lanjut', (id) => go('periksa', { id }));
    on(el, 'adendum', (kunjungan_id) => dialog({ title: 'Tambah Adendum', body: field('alasan', 'Alasan koreksi *', { wide: true }) + field('isi', 'Isi adendum *', { type: 'textarea', wide: true }),
      submit: async (v) => { await api('addAdendum', { ...v, kunjungan_id }); toast('Adendum disimpan'); draw(); } }));
  });
  draw();
};

start().catch((e) => showLogin(e.code === 'AUTH-EXPIRED' ? '' : `${e.code}: ${e.message}`));
