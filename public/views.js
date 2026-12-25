// Dashboard, pendaftaran, antrean, farmasi, cetak, master, pengguna, audit.
const VITAL_FIELDS = [['td_sistol', 'TD Sistol (mmHg)'], ['td_diastol', 'TD Diastol (mmHg)'], ['nadi', 'Nadi (x/mnt)'], ['rr', 'Napas (x/mnt)'], ['suhu', 'Suhu (°C)'], ['spo2', 'SpO2 (%)'], ['bb', 'Berat Badan (kg)'], ['tb', 'Tinggi Badan (cm)']];
const vitalInputs = (k = {}) => `<div class="grid vital wide">${VITAL_FIELDS.map(([n, l]) => field(n, l, { type: 'number', value: k[n] })).join('')}</div>`;
const vitalText = (k) => [k.td_sistol && `TD ${k.td_sistol}/${k.td_diastol || '-'}`, k.nadi && `N ${k.nadi}`, k.rr && `RR ${k.rr}`, k.suhu && `S ${k.suhu}°C`, k.spo2 && `SpO2 ${k.spo2}%`, k.bb && `BB ${k.bb}kg`, k.tb && `TB ${k.tb}cm`].filter(Boolean).join(' • ');

/* ---------- Format resep ---------- */
const signa = (i) => [i.dosis, i.aturan_pakai, i.cara, i.catatan].filter(Boolean).join(', ');
const namaObat = (i) => `${i.nama} ${i.kekuatan} ${i.sediaan}`;
function umurLengkap(lahir, pada) {
  const a = new Date(lahir + 'T00:00:00Z'), b = new Date(pada + 'T00:00:00Z');
  let th = b.getUTCFullYear() - a.getUTCFullYear(), bl = b.getUTCMonth() - a.getUTCMonth(), hr = b.getUTCDate() - a.getUTCDate();
  if (hr < 0) { bl -= 1; hr += new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), 0)).getUTCDate(); if (hr < 0) hr = b.getUTCDate(); }
  if (bl < 0) { th -= 1; bl += 12; }
  return `${th} th ${bl} bl ${hr} hr`;
}
const kopHtml = (k) => `<div class="kop"><h2>${esc(k.nama)}</h2><div class="kop-line"><span>${esc(k.alamat)}</span><span>${k.telepon ? 'Telp. ' + esc(k.telepon) : ''}</span></div></div>`;

function resepHtml(d) {
  const p = d.pasien;
  return `<div class="paper resep">${kopHtml(d.kop)}<h2 class="judul">RESEP OBAT</h2><div class="kanan"><b>${tgl(d.tanggal)}</b></div>
    <div class="muted">${esc(d.resep.no_resep)}${d.resep.revisi > 1 ? ' • Revisi ' + d.resep.revisi : ''}</div>
    ${d.resep.items.map((i) => `<div class="rx"><b>R/</b><div>${esc(namaObat(i))}${[i.dosis, i.aturan_pakai, i.cara, i.catatan].filter(Boolean).map((t) => `<div class="sig">${esc(t)}</div>`).join('')}</div><span>${i.jumlah} ${esc(i.sediaan)}</span></div>`).join('')}
    <dl class="identitas">${[['Nama Pasien', p.nama], ['No. RM', p.no_rm], ['Dokter', d.dokter.nama], ['Umur', umurLengkap(p.tgl_lahir, d.tanggal)], ['BB', d.bb ? d.bb + ' kg' : '-'], ['Alergi', p.alergi || '-']].map(([k, v]) => `<dt>${k}</dt><dd>: ${esc(v)}</dd>`).join('')}</dl>
    <div class="sign">Dokter,<br><br><br><b>${esc(d.dokter.nama)}</b><br>SIP: ${esc(d.dokter.no_sip)}</div></div>`;
}

function ringkasanHtml(d) {
  const p = d.pasien;
  return `<div class="paper">${kopHtml(d.kop)}<h3>RINGKASAN REKAM MEDIS</h3><p><b>${esc(p.nama)}</b> (${esc(p.no_rm)}) • ${p.jk} • ${umur(p.tgl_lahir)} th<br>Alergi: ${esc(p.alergi || '-')}</p>
    <table class="ringkas"><thead><tr><th>Tanggal / Dokter</th><th>Keluhan &amp; Vital</th><th>Diagnosa</th><th>Terapi</th></tr></thead><tbody>${d.kunjungan.filter((v) => v.kunjungan.status !== 'BATAL').map((v) => `<tr>
      <td>${tgl(v.kunjungan.tanggal)}<br>${esc(v.dokter_nama)}${v.kunjungan.status !== 'FINAL' ? '<br><i>Belum final</i>' : ''}</td>
      <td>${esc(v.soap ? v.soap.subjective : v.kunjungan.keluhan_awal)}<br>${esc(vitalText(v.kunjungan))}</td>
      <td>${v.diagnosa.map((x) => esc(`${x.kode_icd10} ${x.nama}`)).join('<br>') || '-'}</td>
      <td>${(v.resep ? v.resep.items : []).map((i) => esc(`${namaObat(i)} (${signa(i)})`)).join('<br>') || '-'}${v.soap && v.soap.nonfarmakologi ? '<br><i>' + esc(v.soap.nonfarmakologi) + '</i>' : ''}${v.adendum.length ? '<br><b>Adendum:</b> ' + v.adendum.map((a) => esc(a.isi)).join('; ') : ''}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- Antrean ---------- */
function antreanTable(el, list, reload) {
  const u = state.user;
  el.innerHTML = `<div class="card">${table(['No.', 'Pasien', 'Dokter', 'Status', 'Aksi'], list.map((k) => {
    const acts = [];
    if (u.role === 'DOKTER') {
      const mine = k.dokter_id === u.dokter_id;
      if (mine && (k.status === 'MENUNGGU' || k.status === 'DIPERIKSA')) acts.push(btn('periksa', k.id, k.status === 'MENUNGGU' ? 'Periksa' : 'Lanjutkan'));
      if (mine && k.resep_status === 'DIKEMBALIKAN') acts.push(btn('revisi', k.id, 'Revisi Resep', 'cta'));
      acts.push(btn('riwayat', k.pasien.id, 'Riwayat', 'ghost'));
    } else {
      if (k.status === 'MENUNGGU') acts.push(btn('vital', k.id, 'Ubah Vital', 'soft'));
      if (k.status === 'MENUNGGU') acts.push(btn('batal', k.id, 'Batalkan', 'ghost'));
      if (k.status === 'FINAL') {
        acts.push(btn('resume', k.id, 'Cetak Resume', 'ghost'));
        if (['DIVERIFIKASI', 'DISERAHKAN'].includes(k.resep_status)) acts.push(btn('resep', k.id, 'Cetak Resep', 'ghost'));
      }
    }
    return [`<span class="mono">${k.no_antrean}</span>`,
      `<div><b>${esc(k.pasien.nama)}</b><br><span class="mono muted">${esc(k.pasien.no_rm)}</span> ${alergi(k.pasien.alergi)}<div class="muted">${esc(vitalText(k))}</div></div>`,
      esc(k.dokter_nama), `<div>${chip(k.status)}${k.resep_status === 'DIKEMBALIKAN' ? '<br>' + chip('DIKEMBALIKAN') : ''}</div>`, `<div class="row">${acts.join('') || '-'}</div>`];
  }))}</div>`;
  on(el, 'periksa', (id) => go('periksa', { id, mulai: true }));
  on(el, 'revisi', (id) => go('periksa', { id }));
  on(el, 'riwayat', (pasien_id) => go('riwayat', { pasien_id }));
  on(el, 'resume', (id) => cetak(id, 'resume'));
  on(el, 'resep', (id) => cetak(id, 'resep'));
  on(el, 'vital', (id) => {
    const k = list.find((x) => x.id === id);
    dialog({ title: `Vital: ${k.pasien.nama}`, body: field('keluhan_awal', 'Keluhan awal', { wide: true, value: k.keluhan_awal }) + vitalInputs(k),
      submit: async (v) => { await api('updateVital', { ...v, id }); toast('Vital disimpan'); reload(); } });
  });
  on(el, 'batal', async (id, b) => { if (confirm('Batalkan antrean ini?') && await run(b, () => api('cancelKunjungan', { id }), 'Antrean dibatalkan')) reload(); });
}

Views.antrean = async (el) => {
  el.innerHTML = header('Daftar Antrean', 'Antrean per dokter', btn('refresh', '', 'Segarkan', 'ghost')) +
    `<form class="card grid">${field('tanggal', 'Tanggal', { type: 'date', value: hariIni() })}${field('dokter_id', 'Dokter', { options: [['', 'Semua Dokter']] })}${field('status', 'Status', { options: [['', 'Semua'], ...['MENUNGGU', 'DIPERIKSA', 'FINAL', 'BATAL'].map((s) => [s, s])] })}</form><div data-list></div>`;
  const form = $('form', el), list = $('[data-list]', el);
  const reload = () => load(list, () => api('listAntrean', values(form)), (d) => antreanTable(list, d, reload), 'Antrean kosong', 'antrean' + JSON.stringify(values(form)));
  form.onchange = reload;
  form.onsubmit = (e) => e.preventDefault();
  on(el, 'refresh', reload);
  reload();
  await run(null, async () => {
    (await getKatalog()).dokter.forEach((d) => form.elements.dokter_id.add(new Option(d.nama, d.id)));
  });
};

Views.dashboard = (el) => {
  el.innerHTML = header('Praktik Hari Ini', `${tgl(hariIni())} • ${esc(state.kop.nama)}`, btn('refresh', '', 'Segarkan', 'ghost')) + '<div data-body></div>';
  const body = $('[data-body]', el);
  const reload = () => load(body, () => api('getDashboard'), (d) => {
    const stats = (o) => `<div class="stats">${Object.entries(o).map(([k, n]) => `<div class="stat ${k}"><span>${k}</span><b>${n}</b></div>`).join('')}</div>`;
    body.innerHTML = `<h2>Kunjungan</h2>${stats(d.kunjungan)}<h2>Resep</h2>${stats(d.resep)}<div data-back></div><div data-q></div>`;
    if (d.dikembalikan.length) {
      const back = $('[data-back]', body);
      back.innerHTML = `<div class="card lemon"><h2>Resep dikembalikan farmasi</h2>${d.dikembalikan.map((k) => `<div class="item between"><span>${esc(k.pasien.nama)} • ${tgl(k.tanggal)}</span>${btn('revisi', k.id, 'Revisi', 'cta')}</div>`).join('')}</div>`;
      on(back, 'revisi', (id) => go('periksa', { id }));
    }
    const q = $('[data-q]', body);
    if (['DOKTER', 'PENDAFTARAN'].includes(state.user.role)) {
      if (d.antrean.length) antreanTable(q, d.antrean, reload);
      else q.innerHTML = '<div class="card state">Belum ada kunjungan hari ini</div>';
    }
  }, '', 'dashboard');
  on(el, 'refresh', reload);
  reload();
};

/* ---------- Pendaftaran ---------- */
function pasienForm(p, done) {
  let force = false;
  dialog({
    title: p.id ? 'Ubah Identitas' : 'Pasien Baru',
    body: field('nama', 'Nama lengkap *', { value: p.nama, wide: true }) + field('nik', 'NIK (16 digit)', { value: p.nik }) +
      field('tgl_lahir', 'Tanggal lahir *', { type: 'date', value: p.tgl_lahir }) + field('jk', 'Jenis kelamin *', { value: p.jk, options: [['L', 'L (Laki-laki)'], ['P', 'P (Perempuan)']] }) +
      field('no_hp', 'No. HP', { value: p.no_hp }) + field('alamat', 'Alamat', { value: p.alamat, wide: true }) + field('alergi', 'Riwayat alergi', { value: p.alergi, wide: true }),
    submit: async (v) => {
      try {
        const saved = await api('savePasien', { ...v, id: p.id, force });
        toast(`Tersimpan: ${saved.no_rm}`);
        done(saved);
      } catch (e) {
        if (e.code === 'DUPLIKAT') { force = true; e.message += ' Tekan Simpan sekali lagi jika ini orang yang berbeda.'; }
        throw e;
      }
    }
  });
}

Views.pendaftaran = (el) => {
  el.innerHTML = header('Pendaftaran Pasien', 'Cari pasien lama atau daftarkan pasien baru', btn('baru', '', '+ Pasien Baru', 'cta')) +
    `<form class="card row" style="flex-wrap:nowrap"><input name="q" placeholder="Nama, No. RM, NIK, atau No. HP" aria-label="Cari pasien"><button class="btn">Cari</button></form>
    <div class="grid two" style="align-items:start"><div data-hasil></div><div data-kunjungan></div></div>`;
  const form = $('form', el), hasil = $('[data-hasil]', el), panel = $('[data-kunjungan]', el);

  async function pilih(p) {
    await load(panel, async () => (await getKatalog()).dokter, (dokter) => {
      panel.innerHTML = `<form class="card lemon"><h2>Tanda Vital &amp; Keluhan</h2><p><b>${esc(p.nama)}</b> <span class="mono">${esc(p.no_rm)}</span></p><div class="grid two">
        ${field('dokter_id', 'Dokter tujuan *', { wide: true, options: [['', 'Pilih dokter'], ...dokter.map((d) => [d.id, d.nama])] })}
        ${field('keluhan_awal', 'Keluhan awal', { wide: true })}${vitalInputs()}</div><p><button class="btn cta">Kirim ke Antrean Dokter</button></p></form>`;
      const f = $('form', panel);
      f.onsubmit = async (e) => {
        e.preventDefault();
        const r = await run($('button', f), () => api('createKunjungan', { ...values(f), pasien_id: p.id }));
        if (r) { toast(`Masuk antrean nomor ${r.no_antrean}`); panel.innerHTML = ''; }
      };
      panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 'Belum ada dokter aktif');
  }

  function tampil(list) {
    hasil.innerHTML = list.map((p) => `<div class="card"><h3>${esc(p.nama)}</h3><div class="mono muted">${esc(p.no_rm)} • NIK ${esc(p.nik || '-')}</div>
      <div class="muted">${p.jk} • ${umur(p.tgl_lahir)} th • ${esc(p.no_hp)} • ${esc(p.alamat)}</div>${alergi(p.alergi)}
      <p class="row">${btn('pilih', p.id, 'Daftarkan Kunjungan')}${btn('ubah', p.id, 'Ubah', 'ghost')}</p></div>`).join('');
    on(hasil, 'pilih', (id) => pilih(list.find((p) => p.id === id)));
    on(hasil, 'ubah', (id) => pasienForm(list.find((p) => p.id === id), (s) => tampil([s])));
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    panel.innerHTML = '';
    load(hasil, () => api('searchPasien', { q: form.elements.q.value }), tampil, 'Pasien tidak ditemukan');
  };
  on(el, 'baru', () => pasienForm({}, (p) => { tampil([p]); pilih(p); }));
};

/* ---------- Farmasi ---------- */
Views.farmasi = (el) => {
  let status = state.params.status || 'DIKIRIM';
  const farmasi = state.user.role === 'FARMASI';
  el.innerHTML = header('Verifikasi Resep', 'Verifikasi, kembalikan ke dokter, atau serahkan obat', (farmasi ? btn('obat', '', '+ Tambah Obat', 'soft') : '') + btn('refresh', '', 'Segarkan', 'ghost')) +
    `<div class="tabs">${['DIKIRIM', 'DIVERIFIKASI', 'DIKEMBALIKAN', 'DISERAHKAN'].map((s) => btn('tab', s, s)).join('')}</div><div data-list></div>`;
  const box = $('[data-list]', el);
  const reload = () => {
    $$('[data-act="tab"]', el).forEach((b) => b.classList.toggle('on', b.dataset.id === status));
    load(box, () => api('listResep', { status }), (list) => {
      box.innerHTML = list.map((r) => `<div class="card" data-r="${r.id}"><div class="between"><div><div class="mono">${esc(r.no_resep)} • Rev ${r.revisi}</div><h3>${esc(r.pasien.nama)}</h3>
        <div class="muted">${esc(r.pasien.no_rm)} • ${umur(r.pasien.tgl_lahir)} th • BB ${esc(r.bb || '-')} kg • ${esc(r.dokter_nama)}</div></div>${chip(r.status)}</div>
        <p>${alergi(r.pasien.alergi) || '<span class="chip">Alergi: tidak tercatat</span>'} ${r.diagnosa.map((d) => `<span class="chip">${esc(d)}</span>`).join(' ')}</p>
        ${table(['Obat', 'Jumlah', 'Aturan Pakai'], r.items.map((i) => [`<b>${esc(i.nama)} ${esc(i.kekuatan)}</b>`, `<span class="mono">${i.jumlah} ${esc(i.sediaan)}</span>`, esc(signa(i))]))}
        ${r.catatan_farmasi ? `<p><b>Catatan farmasi:</b> ${esc(r.catatan_farmasi)}</p>` : ''}
        ${farmasi && ['DIKIRIM', 'DIVERIFIKASI'].includes(r.status) ? '<p><label>Catatan farmasi (wajib jika dikembalikan)<textarea name="catatan"></textarea></label></p>' : ''}
        <div class="row">${farmasi && r.status === 'DIKIRIM' ? btn('verifyResep', r.id, 'Verifikasi') : ''}${farmasi && r.status === 'DIVERIFIKASI' ? btn('serahkanResep', r.id, 'Serahkan Obat', 'cta') : ''}
        ${farmasi && ['DIKIRIM', 'DIVERIFIKASI'].includes(r.status) ? btn('returnResep', r.id, 'Kembalikan ke Dokter', 'soft') : ''}
        ${['DIVERIFIKASI', 'DISERAHKAN'].includes(r.status) ? btn('pResep', r.kunjungan_id, 'Cetak Resep', 'ghost') + btn('pEtiket', r.kunjungan_id, 'Cetak Etiket', 'ghost') : ''}</div></div>`).join('');
      ['verifyResep', 'serahkanResep', 'returnResep'].forEach((a) => on(box, a, async (id, b) => {
        const note = $(`[data-r="${id}"] textarea`, box);
        if (a === 'serahkanResep' && !confirm('Konfirmasi obat sudah diserahkan ke pasien?')) return;
        if (await run(b, () => api(a, { id, catatan: note ? note.value : '' }), 'Status resep diperbarui')) reload();
      }));
      on(box, 'pResep', (id) => cetak(id, 'resep'));
      on(box, 'pEtiket', (id) => cetak(id, 'etiket'));
    }, status === 'DIKIRIM' ? 'Tidak ada resep masuk' : 'Tidak ada resep berstatus ' + status);
  };
  on(el, 'tab', (s) => { status = s; reload(); });
  on(el, 'refresh', reload);
  on(el, 'obat', () => masterForm('obat', {}, () => {}));
  reload();
};

/* ---------- Cetak ---------- */
const cetak = (kunjungan_id, jenis) => go('cetak', { kunjungan_id, jenis, back: state.view, backParams: state.params });

Views.cetak = (el) => {
  const { back, backParams, ...query } = state.params;
  el.innerHTML = header('Pratinjau Cetak', 'A4 hitam putih', btn('back', '', 'Kembali', 'ghost') + btn('print', '', 'Cetak / Simpan PDF')) + '<div data-doc></div>';
  on(el, 'back', () => go(back || 'dashboard', backParams));
  on(el, 'print', () => window.print());
  const box = $('[data-doc]', el);
  load(box, () => api('getPrintData', query), (d) => {
    if (d.jenis === 'ringkasan') { box.innerHTML = ringkasanHtml(d); return; }
    if (d.jenis === 'resep') { box.innerHTML = resepHtml(d); return; }
    const items = d.resep ? d.resep.items : [];
    if (d.jenis === 'etiket') {
      box.innerHTML = items.map((i) => `<div class="paper etiket"><b>${esc(d.kop.nama)}</b><br>${esc(d.pasien.no_rm)} • ${tgl(d.tanggal)}<br><b>${esc(d.pasien.nama)}</b><br>${esc(i.nama)} ${esc(i.kekuatan)} (${i.jumlah} ${esc(i.sediaan)})<br><b>${esc(i.dosis)}</b><br>${esc([i.aturan_pakai, i.cara, i.catatan].filter(Boolean).join(', '))}</div>`).join('');
      return;
    }
    const rx = items.map((i) => `<p><b>R/</b> ${esc(namaObat(i))} No. ${i.jumlah}<br>${esc(signa(i))}</p>`).join('') || '<p>-</p>';
    const diag = (d.diagnosa || []).map((x) => `<p>${esc(x.kode_icd10)} — ${esc(x.nama)} (${x.jenis})</p>`).join('') || '<p>-</p>';
    const rujuk = d.rujukan ? `<h3>Rujukan</h3><p>${d.rujukan.ya ? 'Ya. ' + esc(d.rujukan.catatan) : 'Tidak'}</p>` : '';
    let isi = '';
    if (d.jenis === 'resume') isi = `<h3>Diagnosa</h3>${diag}<h3>Terapi</h3>${d.resep ? rx : '<p>Resep menunggu verifikasi farmasi.</p>'}${d.nonfarmakologi ? `<h3>Terapi nonfarmakologi</h3><p>${esc(d.nonfarmakologi)}</p>` : ''}${rujuk}`;
    if (d.jenis === 'rme') {
      const s = d.soap || {};
      isi = `<h3>Tanda vital</h3><p>${esc(vitalText(d.vital)) || '-'}</p><h3>Subjective</h3><p>${esc(s.subjective || '-')}</p><h3>Objective</h3><p>${esc(s.objective || '-')}</p><h3>Assessment</h3><p>${esc([s.assessment, s.catatan_assessment].filter(Boolean).join('\n') || '-')}</p><h3>Plan</h3><p>${esc(s.plan || '-')}</p>${s.nonfarmakologi ? `<p><b>Nonfarmakologi:</b> ${esc(s.nonfarmakologi)}</p>` : ''}${d.resep && d.resep.revisi > 1 ? `<h3>Resep revisi ${d.resep.revisi} (berlaku)</h3>${rx}` : ''}${rujuk}<h3>Adendum</h3>${d.adendum.map((a) => `<p>${jam(a.created_at)} — ${esc(a.alasan)}: ${esc(a.isi)}</p>`).join('') || '<p>Tidak ada</p>'}`;
    }
    const judul = { resume: 'RESUME MEDIS', rme: 'REKAM MEDIS' }[d.jenis];
    box.innerHTML = `<div class="paper"><div class="kop"><h2>${esc(d.kop.nama)}</h2>${esc(d.kop.alamat)} ${d.kop.telepon ? '• Telp ' + esc(d.kop.telepon) : ''}</div>
      <h3>${judul}</h3>
      <p><b>${esc(d.pasien.nama)}</b> (${esc(d.pasien.no_rm)}) • ${d.pasien.jk} • ${umur(d.pasien.tgl_lahir)} th • BB ${esc(d.bb || '-')} kg<br>Tanggal: ${tgl(d.tanggal)}</p><hr>${isi}
      <div class="sign">Dokter Pemeriksa,<br><br><br><br><b>${esc(d.dokter.nama)}</b><br>SIP: ${esc(d.dokter.no_sip)}</div></div>`;
  });
};

/* ---------- Master ---------- */
const CSV_HEAD = { diagnosa: 'kode_icd10,nama,daftar_144,perlu_rujukan,catatan_rujukan', obat: 'nama,sediaan,kekuatan,fornas', mapping: 'kode_icd10,nama,sediaan,kekuatan,catatan' };

function masterForm(type, row, done) {
  const admin = state.user.role === 'ADMIN';
  const body = type === 'diagnosa'
    ? field('kode_icd10', 'Kode ICD-10 *', { value: row.kode_icd10 }) + field('nama', 'Nama diagnosa *', { value: row.nama }) + field('daftar_144', 'Daftar 144', { type: 'checkbox', value: row.daftar_144 }) + field('perlu_rujukan', 'Perlu rujukan', { type: 'checkbox', value: row.perlu_rujukan }) + field('catatan_rujukan', 'Catatan rujukan', { value: row.catatan_rujukan, wide: true })
    : field('nama', 'Nama obat *', { value: row.nama, wide: true }) + field('sediaan', 'Sediaan * (tablet, sirup)', { value: row.sediaan }) + field('kekuatan', 'Kekuatan * (500 mg)', { value: row.kekuatan }) + field('fornas', 'Fornas', { type: 'checkbox', value: row.fornas });
  dialog({
    title: `${row.id ? 'Ubah' : 'Tambah'} ${type === 'obat' ? 'Obat' : 'Diagnosa'}`,
    body: body + (admin ? field('aktif', 'Aktif', { type: 'checkbox', value: row.id ? row.aktif : true }) : '<p class="muted wide">Akan berlabel Belum diverifikasi sampai ditinjau Admin.</p>'),
    submit: async (v) => {
      const saved = await api(type === 'obat' ? 'saveObat' : 'saveDiagnosa', { ...v, id: row.id });
      toast('Tersimpan');
      done(saved);
    }
  });
}

/** Kolom cari dengan daftar pilihan. */
function picker(box, type, label, pick) {
  box.innerHTML = `<div class="row" style="flex-wrap:nowrap"><input aria-label="${label}" placeholder="${label}"><button type="button" class="btn ghost">Cari</button></div><div></div>`;
  const input = $('input', box), out = box.lastElementChild;
  // Disaring di browser dari katalog, jadi hasil muncul saat mengetik.
  const cari = () => load(out, async () => {
    const q = input.value.trim().toLowerCase();
    return (await getKatalog())[type].filter((x) => !q || [x.kode_icd10, x.nama, x.kekuatan].join(' ').toLowerCase().includes(q)).slice(0, 20);
  }, (list) => {
    out.innerHTML = list.map((x, i) => `<div class="item between"><span>${esc(type === 'obat' ? `${x.nama} ${x.kekuatan} ${x.sediaan}` : `${x.kode_icd10} — ${x.nama}`)} ${x.verifikasi === 'BELUM_DIVERIFIKASI' ? chip(x.verifikasi) : ''}</span>${btn('pick', i, 'Pilih')}</div>`).join('');
    on(out, 'pick', (i) => { pick(list[Number(i)]); out.innerHTML = ''; input.value = ''; });
  }, 'Tidak ditemukan');
  let jeda;
  input.oninput = (e) => { e.stopPropagation(); clearTimeout(jeda); jeda = setTimeout(() => { if (input.value.trim().length >= 2) cari(); else { out.ticket = (out.ticket || 0) + 1; out.innerHTML = ''; } }, 200); };
  $('button', box).onclick = cari;
  input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); cari(); } };
}

function mappingForm(row, done) {
  const chosen = { diagnosa_id: row.diagnosa_id, obat_id: row.obat_id };
  dialog({
    title: row.id ? 'Ubah Pemetaan' : 'Tambah Pemetaan',
    body: `<div class="wide"><b data-l="diagnosa">${esc(row.diagnosa_label || 'Diagnosa belum dipilih')}</b><div data-p="diagnosa"></div></div>
      <div class="wide"><b data-l="obat">${esc(row.obat_label || 'Obat belum dipilih')}</b><div data-p="obat"></div></div>` +
      field('catatan', 'Catatan', { value: row.catatan, wide: true }) + field('aktif', 'Aktif', { type: 'checkbox', value: row.id ? row.aktif : true }),
    ready: (form) => ['diagnosa', 'obat'].forEach((t) => picker($(`[data-p="${t}"]`, form), t, 'Cari ' + t, (x) => {
      chosen[t + '_id'] = x.id;
      $(`[data-l="${t}"]`, form).textContent = t === 'obat' ? `${x.nama} ${x.kekuatan}` : `${x.kode_icd10} ${x.nama}`;
    })),
    submit: async (v) => { await api('saveMapping', { ...v, ...chosen, id: row.id }); toast('Tersimpan'); done(); }
  });
}

function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const sep = text.split('\n')[0].includes(';') ? ';' : ',';
  const rows = [[]];
  let cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  const [head, ...data] = rows.filter((r) => r.some((x) => x.trim()));
  return data.map((r) => Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), (r[i] || '').trim()])));
}

function importDialog(type, done) {
  let rows = [];
  dialog({
    title: 'Impor CSV', ok: 'Impor',
    body: `<p class="wide">Kolom: <span class="mono" style="overflow-wrap:anywhere">${CSV_HEAD[type]}</span></p><input class="wide" type="file" accept=".csv,text/csv" aria-label="File CSV"><div class="wide" data-prev></div>`,
    ready: (form) => {
      $('input[type=file]', form).onchange = async (e) => {
        rows = e.target.files[0] ? parseCsv(await e.target.files[0].text()) : [];
        $('[data-prev]', form).innerHTML = `<p><b>${rows.length} baris.</b> Pratinjau 5 baris:</p>${rows.slice(0, 5).map((r) => `<div class="item">${esc(Object.values(r).join(' | '))}</div>`).join('')}`;
      };
    },
    submit: async () => {
      const r = await api('importCsv', { type, rows });
      toast(`${r.ditambahkan} ditambahkan, ${r.dilewati} dilewati (sudah ada)`);
      done();
    }
  });
}

Views.master = (el) => {
  let type = 'diagnosa';
  el.innerHTML = header('Master Klinis', 'Diagnosa ICD-10, obat, dan pemetaan', btn('csv', '', 'Impor CSV', 'soft') + btn('add', '', '+ Tambah')) +
    `<div class="tabs">${[['diagnosa', 'Diagnosa ICD-10'], ['obat', 'Obat'], ['mapping', 'Pemetaan']].map(([k, t]) => btn('tab', k, t)).join('')}</div><form class="row" style="flex-wrap:nowrap;margin-bottom:12px"><input name="q" placeholder="Cari..." aria-label="Cari master"><button class="btn ghost">Cari</button></form><div data-list></div>`;
  const form = $('form', el), box = $('[data-list]', el);
  const reload = () => {
    $$('[data-act="tab"]', el).forEach((b) => b.classList.toggle('on', b.dataset.id === type));
    load(box, () => api('listMaster', { type, q: form.elements.q.value }), (list) => {
      const aksi = (x) => `<div class="row">${x.verifikasi === 'BELUM_DIVERIFIKASI' ? btn('ok', x.id, 'Verifikasi') : ''}${btn('edit', x.id, 'Ubah', 'ghost')}${btn('off', x.id, x.aktif ? 'Nonaktifkan' : 'Aktifkan', 'soft')}</div>`;
      const st = (x) => `<div>${chip(x.verifikasi)} ${x.aktif ? '' : chip('NONAKTIF')}</div>`;
      let heads, rows;
      if (type === 'diagnosa') { heads = ['Kode', 'Nama', 'Keterangan', 'Status', 'Aksi']; rows = list.map((x) => [`<span class="mono">${esc(x.kode_icd10)}</span>`, esc(x.nama), `<div>${x.daftar_144 ? '<span class="chip">Daftar 144</span> ' : ''}${x.perlu_rujukan ? `<span class="chip">Perlu Rujukan</span> ${esc(x.catatan_rujukan)}` : ''}<div class="muted">oleh ${esc(x.dibuat_oleh)}</div></div>`, st(x), aksi(x)]); }
      else if (type === 'obat') { heads = ['Nama', 'Sediaan', 'Kategori', 'Status', 'Aksi']; rows = list.map((x) => [esc(x.nama), esc(`${x.sediaan} • ${x.kekuatan}`), `<div>${x.fornas ? '<span class="chip">Fornas</span>' : 'Non-Fornas'}<div class="muted">oleh ${esc(x.dibuat_oleh)}</div></div>`, st(x), aksi(x)]); }
      else { heads = ['Diagnosa', 'Obat', 'Catatan', 'Status', 'Aksi']; rows = list.map((x) => [esc(x.diagnosa_label), esc(x.obat_label), esc(x.catatan || '-'), chip(x.aktif ? 'AKTIF' : 'NONAKTIF'), aksi(x)]); }
      box.innerHTML = `<div class="card">${table(heads, rows)}</div>`;
      const find = (id) => list.find((x) => x.id === id);
      const save = (x) => api({ diagnosa: 'saveDiagnosa', obat: 'saveObat', mapping: 'saveMapping' }[type], x);
      on(box, 'edit', (id) => (type === 'mapping' ? mappingForm(find(id), reload) : masterForm(type, find(id), reload)));
      on(box, 'off', async (id, b) => { if (await run(b, () => save({ ...find(id), aktif: !find(id).aktif }), 'Tersimpan')) reload(); });
      on(box, 'ok', async (id, b) => { if (await run(b, () => api('verifyMaster', { type, id }), 'Diverifikasi')) reload(); });
    }, 'Belum ada data');
  };
  form.onsubmit = (e) => { e.preventDefault(); reload(); };
  on(el, 'tab', (k) => { type = k; form.elements.q.value = ''; reload(); });
  on(el, 'add', () => (type === 'mapping' ? mappingForm({}, reload) : masterForm(type, {}, reload)));
  on(el, 'csv', () => importDialog(type, reload));
  reload();
};

/* ---------- Pengguna & kop ---------- */
Views.pengguna = (el) => {
  el.innerHTML = header('Pengguna &amp; Kop Praktik', 'Akun staf dan identitas dokumen', btn('add', '', '+ Tambah Pengguna')) +
    `<div class="split"><div data-list></div><form class="card lemon"><h2>Kop Praktik</h2>${field('nama', 'Nama praktik', { value: state.kop.nama })}${field('alamat', 'Alamat', { value: state.kop.alamat })}${field('telepon', 'Telepon', { value: state.kop.telepon })}<p><button class="btn">Simpan Kop</button></p></form></div>`;
  const box = $('[data-list]', el), form = $('form', el);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const r = await run($('button', form), () => api('saveSettings', values(form)), 'Kop disimpan');
    if (r) state.kop = r;
  };
  const edit = (u) => dialog({
    title: u.id ? 'Ubah Pengguna' : 'Tambah Pengguna',
    body: field('nama', 'Nama lengkap *', { value: u.nama }) + field('username', 'Username *', { value: u.username }) +
      field('role', 'Role *', { value: u.role || 'PENDAFTARAN', options: Object.keys(MENU).map((r) => [r, r]) }) +
      field('password', u.id ? 'Password baru (kosongkan jika tetap)' : 'Password awal * (min. 8)', { type: 'password' }) +
      field('no_sip', 'No. SIP, nomor saja (wajib untuk DOKTER)', { value: u.no_sip }) + field('spesialisasi', 'Spesialisasi', { value: u.spesialisasi }) +
      field('aktif', 'Aktif', { type: 'checkbox', value: u.id ? u.aktif : true }),
    submit: async (v) => { await api('saveUser', { ...v, id: u.id }); toast('Tersimpan'); reload(); }
  });
  const reload = () => load(box, () => api('listUsers'), (list) => {
    box.innerHTML = `<div class="card">${table(['Nama', 'Role', 'Status', 'Aksi'], list.map((u) => [`<div><b>${esc(u.nama)}</b><br><span class="mono muted">${esc(u.username)}</span></div>`, `<div>${u.role}<div class="muted">${u.no_sip ? 'SIP ' + esc(u.no_sip) : ''}</div></div>`, chip(u.aktif ? 'AKTIF' : 'NONAKTIF'), btn('edit', u.id, 'Ubah / Reset', 'ghost')]))}</div>`;
    on(box, 'edit', (id) => edit(list.find((u) => u.id === id)));
  }, 'Belum ada pengguna');
  on(el, 'add', () => edit({}));
  reload();
};

Views.audit = (el) => {
  el.innerHTML = header('Audit Log', 'Hanya baca, 200 entri terbaru', btn('refresh', '', 'Segarkan', 'ghost')) +
    `<form class="card grid">${field('tanggal', 'Tanggal', { type: 'date', value: hariIni() })}${field('user_id', 'Pengguna', { options: [['', 'Semua']] })}${field('aksi', 'Aksi (mis. LOGIN)')}</form><div data-list></div>`;
  const form = $('form', el), box = $('[data-list]', el);
  const reload = () => load(box, () => api('listAudit', { ...values(form), aksi: form.elements.aksi.value.trim().toUpperCase() }), (list) => {
    box.innerHTML = `<div class="card">${table(['Waktu', 'Pengguna', 'Aksi', 'Entitas', 'Detail'], list.map((a) => [`<span class="mono">${jam(a.waktu)}</span>`, esc(a.pengguna), `<span class="chip">${esc(a.aksi)}</span>`, esc(a.entitas), esc(a.detail || '-')]))}</div>`;
  }, 'Belum ada aktivitas');
  form.onchange = reload;
  form.onsubmit = (e) => { e.preventDefault(); reload(); };
  on(el, 'refresh', reload);
  reload();
  run(null, async () => { (await api('listUsers')).forEach((u) => form.elements.user_id.add(new Option(u.username, u.id))); });
};
