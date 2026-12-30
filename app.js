// ============================================================
// KONFIGURASI UTAMA API GOOGLE APPS SCRIPT
// Tempel URL Web App hasil Deploy Google Apps Script di sini:
// ============================================================
const API_URL = "https://script.google.com/a/macros/sekolahindonesia.edu.my/s/AKfycbxkpMurRb3_9yC-3kFXDImGTetmrWm29sir80APN7Z5jfTdmG2MsbNHumNGHEYSF7nm/exec";

const state = {
  currentPage: 'dashboard',
  apiUrl: '',
  searchQuery: '',
  suratMasuk: [],
  suratKeluar: [],
  referensi: {
    Status_Masuk: ['Baru', 'Proses', 'Terkirim', 'Dibatalkan', 'Terlewat', 'Terlaksana', 'Duplikasi', 'Selesai'],
    Kategori_Kegiatan: ['KKN', 'Kunjungan', 'Penelitian', 'Peringatan', 'PKM', 'PPL', 'Undangan'],
    Metode_Surat: ['Email SILN', 'Email SIKL', 'WhatsApp', 'Kepala Sekolah', 'Dispo Atdik', 'Dispo KBRI', 'Pos', 'Lainnya'],
    Tujuan_Disposisi: ['Humas', 'KTU', 'Kurikulum', 'Kesiswaan', 'Sarpras', 'PNF', 'Lainnya']
  },
  pengaturan: {
    SPREADSHEET_ID: '1M85R2-UEaetAARfwbncaq_-cjbrC7dQ9e8g-2oRKp0c',
    ID_FOLDER_LAMPIRAN: '1uitAH-02hP-BCcmXFAK0AzXKDRo5u1cU',
    ID_FOLDER_BALASAN: '1RkalyPBxHxa7uDqgUWipIJVnmz-MWW8E',
    ID_TEMPLATE_BALASAN: '1S0EhZW3Bpl4i_3jlxDQnwne5zUrjtTOiFRK59Uh9KIg',
    PREFIX_ID_MASUK: 'SIKL-'
  },
  kpi: { totalMasuk: 0, baru: 0, prosesDisposisi: 0, selesaiTerlaksana: 0, totalKeluar: 0 }
};

function loadLiveCache() {
  try {
    const raw = localStorage.getItem('sikl_live_cache_v6');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.data || (parsed.apiUrl && parsed.apiUrl !== state.apiUrl)) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function saveLiveCache() {
  try {
    localStorage.setItem('sikl_live_cache_v6', JSON.stringify({
      apiUrl: state.apiUrl,
      updatedAt: Date.now(),
      data: {
        suratMasuk: state.suratMasuk,
        suratKeluar: state.suratKeluar,
        referensi: state.referensi,
        pengaturan: state.pengaturan
      }
    }));
  } catch {}
}

document.addEventListener('DOMContentLoaded', () => {
  lucide.createIcons();
  const saved = localStorage.getItem('sikl_runtime_api_url') || '';
  state.apiUrl = (API_URL && API_URL !== 'TEMPEL_URL_WEB_APP_DISINI') ? API_URL : saved;
  document.getElementById('setting-api-url').value = state.apiUrl;
  updateApiStatusText();

  const cached = isApiConfigured() ? loadLiveCache() : null;
  if (cached) {
    state.suratMasuk = cached.suratMasuk || [];
    state.suratKeluar = cached.suratKeluar || [];
    if (cached.referensi) state.referensi = cached.referensi;
    if (cached.pengaturan) state.pengaturan = cached.pengaturan;
    state.kpi = computeLocalKpi();
    populateStaticSelects();
    renderAll();
    // Sinkronisasi latar belakang tanpa memblokir layar
    refreshAllData({ silent: true, showToast: false });
  } else {
    populateStaticSelects();
    refreshAllData({ silent: false, showToast: false });
  }
});

function updateApiStatusText() {
  const el = document.getElementById('setting-api-status');
  if (!el) return;
  if (isApiConfigured()) {
    el.innerHTML = '<span class="text-emerald-700 font-semibold">Terhubung ke URL Web App GAS:</span> <span class="font-mono-num break-all">' + escapeHtml(state.apiUrl) + '</span>';
  } else {
    el.innerHTML = '<span class="text-amber-700 font-semibold">API_URL belum diisi.</span> Silakan tempel URL Web App Google Apps Script Anda di atas atau di baris ke-5 file <code>app.js</code>.';
  }
}

function isApiConfigured() {
  return /^https:\/\/script\.google(usercontent)?\.com\//.test((state.apiUrl || '').trim());
}

function saveRuntimeApiUrl() {
  const val = document.getElementById('setting-api-url').value.trim();
  state.apiUrl = val;
  if (val) localStorage.setItem('sikl_runtime_api_url', val);
  else localStorage.removeItem('sikl_runtime_api_url');
  updateApiStatusText();
  refreshAllData({ silent: false, showToast: true });
}

// ---------- Komunikasi API (CORS-Free POST + JSONP Fallback) ----------
async function apiPost(payload) {
  if (!isApiConfigured()) {
    throw new Error('API_URL belum dikonfigurasi. Buka menu Pengaturan untuk mengisi URL Web App.');
  }
  let res;
  try {
    res = await fetch(state.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow'
    });
  } catch (err) {
    const msg = (err && err.message) ? err.message : String(err);
    if (/failed to fetch|networkerror|load failed/i.test(msg)) {
      throw new Error('Redirect ke Login Google / CORS diblokir. Pastikan Deploy Web App → Who has access: "Anyone" (Siapa saja).');
    }
    throw err;
  }
  if (!res.ok) throw new Error('HTTP ' + res.status + ' dari Google Apps Script');
  const txt = await res.text();
  try {
    return JSON.parse(txt);
  } catch {
    throw new Error('Respon bukan JSON valid (kemungkinan redirect ke Login Google). Set "Who has access" = "Anyone".');
  }
}

function apiJsonp(action) {
  return new Promise((resolve, reject) => {
    const cb = 'sikl_cb_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
    const script = document.createElement('script');
    const sep = state.apiUrl.includes('?') ? '&' : '?';
    script.src = state.apiUrl + sep + 'action=' + encodeURIComponent(action) + '&callback=' + cb;

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Timeout JSONP dari server'));
    }, 15000);

    function cleanup() {
      clearTimeout(timer);
      if (script.parentNode) script.parentNode.removeChild(script);
      delete window[cb];
    }

    window[cb] = (data) => {
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      cleanup();
      reject(new Error('Gagal memuat skrip JSONP'));
    };
    document.head.appendChild(script);
  });
}

async function refreshAllData(opts) {
  const silent = Boolean(opts && opts.silent);
  const showSuccess = Boolean(opts && opts.showToast);
  if (!isApiConfigured()) {
    renderAll();
    if (!silent) showToast('warning', 'API_URL Belum Diatur', 'Isi URL Web App Apps Script di app.js atau menu Pengaturan.');
    return;
  }

  if (!silent) setLoading(true, 'Menyinkronkan data...');
  try {
    let data;
    try {
      data = await apiPost({ action: 'getInitialData' });
    } catch {
      data = await apiJsonp('getInitialData');
    }

    if (!data || !data.success) {
      throw new Error((data && data.message) || 'Gagal memuat data awal.');
    }

    let legacyKeluarDetected = false;
    state.suratMasuk = data.suratMasuk || [];
    state.suratKeluar = (data.suratKeluar || []).map(row => {
      if (row && Object.prototype.hasOwnProperty.call(row, 'ID_Surat_Keluar')) {
        legacyKeluarDetected = true;
        const oldColF = String(row.Kegiatan || '').trim();
        const oldLink = String(row.Link_Dokumen || '').trim();
        return {
          Tanggal_Surat: String(row.ID_Surat_Keluar || '').trim(),
          Nomor_Surat: String(row.Nomor_Surat || '').trim(),
          Tujuan_Surat: String(row.Tanggal_Surat || '').trim(),
          Perihal: String(row.Tujuan_Surat || '').trim(),
          Catatan: String(row.Perihal || '').trim(),
          Link_Dokumen: oldColF || oldLink,
          _rowIndex: row._rowIndex
        };
      }
      return {
        Tanggal_Surat: String((row && row.Tanggal_Surat) || '').trim(),
        Nomor_Surat: String((row && row.Nomor_Surat) || '').trim(),
        Tujuan_Surat: String((row && row.Tujuan_Surat) || '').trim(),
        Perihal: String((row && row.Perihal) || '').trim(),
        Catatan: String((row && row.Catatan) || '').trim(),
        Link_Dokumen: String((row && row.Link_Dokumen) || '').trim(),
        _rowIndex: row ? row._rowIndex : undefined
      };
    });
    if (data.referensi) state.referensi = data.referensi;
    if (data.pengaturan) state.pengaturan = data.pengaturan;
    state.kpi = data.kpi || computeLocalKpi();
    saveLiveCache();

    populateStaticSelects();
    renderAll();
    if (legacyKeluarDetected) {
      showToast('warning', 'Perlu Update Code.gs (v6)', 'Kolom Surat Keluar disesuaikan otomatis. Deploy ulang Code.gs terbaru (New version) agar loading & upload jauh lebih cepat.');
    } else if (showSuccess) {
      showToast('success', 'Data diperbarui', state.suratMasuk.length + ' surat masuk & ' + state.suratKeluar.length + ' surat keluar.');
    }
  } catch (err) {
    if (!silent) showToast('error', 'Gagal Memuat Data', err.message);
  } finally {
    if (!silent) setLoading(false);
  }
}

function computeLocalKpi() {
  let baru = 0, proses = 0, selesai = 0;
  state.suratMasuk.forEach(r => {
    const s = (r.Status || '').toLowerCase();
    if (s === 'baru') baru++;
    if (s === 'proses' || s === 'terkirim') proses++;
    if (s === 'selesai' || s === 'terlaksana') selesai++;
  });
  return {
    totalMasuk: state.suratMasuk.length,
    baru,
    prosesDisposisi: proses,
    selesaiTerlaksana: selesai,
    totalKeluar: state.suratKeluar.length
  };
}

// ---------- Navigasi & Sidebar ----------
function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  const collapsed = sb.classList.toggle('collapsed');
  const icon = document.getElementById('sidebar-toggle-icon');
  if (icon) {
    icon.setAttribute('data-lucide', collapsed ? 'chevron-right' : 'chevron-left');
    lucide.createIcons();
  }
}

function toggleMobileSidebar(open) {
  const sb = document.getElementById('sidebar');
  const bd = document.getElementById('mobile-backdrop');
  if (open) {
    sb.classList.add('mobile-open');
    bd.classList.remove('hidden');
  } else {
    sb.classList.remove('mobile-open');
    bd.classList.add('hidden');
  }
}

function switchPage(page) {
  state.currentPage = page;
  toggleMobileSidebar(false);

  const views = ['dashboard', 'surat-masuk', 'surat-keluar', 'pengaturan'];
  views.forEach(v => {
    document.getElementById('view-' + v).classList.toggle('hidden', v !== page);
  });

  document.querySelectorAll('.nav-btn').forEach(btn => {
    const active = btn.getAttribute('data-nav') === page;
    btn.classList.toggle('bg-[#2a4f86]', active);
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('text-slate-300', !active);
    btn.classList.toggle('hover:bg-white/10', !active);
    btn.classList.toggle('hover:text-white', !active);
  });

  const titles = {
    'dashboard': ['Dashboard', 'Ringkasan korespondensi & disposisi Sekolah Indonesia Kuala Lumpur'],
    'surat-masuk': ['Surat Masuk', 'Kelola arsip surat masuk, lampiran Drive, disposisi, dan surat balasan'],
    'surat-keluar': ['Surat Keluar', 'Daftar nomor surat keluar & unggah arsip lampiran (PDF / Gambar)'],
    'pengaturan': ['Pengaturan', 'Konfigurasi endpoint Google Apps Script dan ID folder Google Drive']
  };
  document.getElementById('page-title').textContent = titles[page][0];
  document.getElementById('page-subtitle').textContent = titles[page][1];
  const addBtn = document.getElementById('btn-primary-add');
  if (addBtn) addBtn.classList.toggle('hidden', page === 'surat-keluar');
  document.getElementById('btn-add-label').textContent = 'Tambah Surat';
  document.getElementById('kpi-strip').classList.toggle('hidden', page === 'pengaturan');
}

function openPrimaryAddModal() {
  openSuratMasukModal(null);
}

// ---------- Dropdown & Checkbox Dinamis ----------
function populateStaticSelects() {
  fillSelect('filter-status', state.referensi.Status_Masuk, 'Semua Status');
  fillSelect('filter-kegiatan', state.referensi.Kategori_Kegiatan, 'Semua Kegiatan');

  // Dynamic Tahun dropdown (Surat Masuk)
  const nowYear = new Date().getFullYear();
  const yearSet = new Set([String(nowYear), String(nowYear + 1)]);
  (state.suratMasuk || []).forEach(r => {
    const y = String(r.Tgl_Kegiatan || '').split('-')[0];
    if (/^\d{4}$/.test(y)) yearSet.add(y);
  });
  fillSelect('filter-tahun-kegiatan', Array.from(yearSet).sort(), 'Semua Tahun');

  // Dynamic Tahun dropdown (Surat Keluar)
  const kYearSet = new Set([String(nowYear), String(nowYear + 1)]);
  (state.suratKeluar || []).forEach(r => {
    const y = String(r.Tanggal_Surat || '').split('-')[0];
    if (/^\d{4}$/.test(y)) kYearSet.add(y);
  });
  fillSelect('filter-keluar-tahun', Array.from(kYearSet).sort(), 'Semua Tahun');

  fillSelect('m-status', state.referensi.Status_Masuk);
  fillSelect('m-kegiatan', state.referensi.Kategori_Kegiatan);
  fillSelect('m-sumber', state.referensi.Metode_Surat);

  document.getElementById('info-ss-id').textContent = state.pengaturan.SPREADSHEET_ID;
  document.getElementById('info-folder-lampiran').textContent = state.pengaturan.ID_FOLDER_LAMPIRAN;
  document.getElementById('info-folder-balasan').textContent = state.pengaturan.ID_FOLDER_BALASAN;
  document.getElementById('info-template-id').textContent = state.pengaturan.ID_TEMPLATE_BALASAN;
}

function fillSelect(id, options, placeholder) {
  const el = document.getElementById(id);
  if (!el) return;
  const current = el.value;
  let html = placeholder !== undefined ? '<option value="">' + escapeHtml(placeholder) + '</option>' : '';
  (options || []).forEach(opt => {
    html += '<option value="' + escapeHtml(opt) + '">' + escapeHtml(opt) + '</option>';
  });
  el.innerHTML = html;
  el.value = current;
}

// ---------- Render UI ----------
function renderAll() {
  state.kpi = computeLocalKpi();
  document.getElementById('kpi-total').textContent = state.kpi.totalMasuk;
  document.getElementById('kpi-baru').textContent = state.kpi.baru;
  document.getElementById('kpi-proses').textContent = state.kpi.prosesDisposisi;
  document.getElementById('kpi-selesai').textContent = state.kpi.selesaiTerlaksana;

  renderDashboard();
  applyFilters();
  applyKeluarFilters();
  lucide.createIcons();
}

function renderDashboard() {
  const pendingContainer = document.getElementById('dashboard-pending-list');
  const countBadge = document.getElementById('dashboard-pending-count');
  if (!pendingContainer) {
    throw new Error('File index.html belum diperbarui (versi berbeda dengan app.js). Silakan perbarui index.html lalu refresh paksa (Ctrl+Shift+R).');
  }
  const pending = state.suratMasuk.filter(r =>
    String(r.Status || '').trim().toLowerCase() === 'baru' &&
    !String(r.Disposisi || '').trim()
  );

  if (countBadge) countBadge.textContent = pending.length;

  if (!pending.length) {
    pendingContainer.innerHTML =
      '<div class="py-10 px-4 text-center">' +
        '<div class="text-[13px] font-bold text-slate-800">Semua Surat Baru Sudah Didisposisi</div>' +
        '<div class="text-[11.5px] text-slate-500 mt-1">Tidak ada surat berstatus Baru dengan Disposisi Pimpinan kosong saat ini.</div>' +
      '</div>';
  } else {
    pendingContainer.innerHTML = pending.map((r, idx) => {
      const idEsc = escapeAttr(r.ID_Surat);
      const selectedKepada = (r.Kepada || '').split(',').map(s => s.trim()).filter(Boolean);
      const qdOptions = [...new Set([...(state.referensi.Tujuan_Disposisi || []), 'Lainnya'])];
      const hasLainnya = selectedKepada.some(s => s.toLowerCase() === 'lainnya');
      const kepadaChips = qdOptions.map(opt => {
        const isSel = selectedKepada.includes(opt);
        const cls = isSel
          ? 'bg-emerald-600 border-emerald-600 text-white'
          : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50';
        const isLainnya = opt.trim().toLowerCase() === 'lainnya' ? ' data-qd-lainnya="1"' : '';
        return '<button type="button" data-qd-kepada="' + idx + '" data-val="' + escapeAttr(opt) + '"' + isLainnya + ' onclick="toggleQuickKepada(this, ' + idx + ')" class="px-2 py-0.5 rounded-full border text-[10.5px] font-semibold transition-colors ' + cls + '">' + escapeHtml(opt) + '</button>';
      }).join('');

      const lampiranBar =
        '<div class="flex flex-wrap items-center gap-1.5 pt-0.5">' +
          (r.Link_Lampiran
            ? '<a href="' + escapeAttr(r.Link_Lampiran) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#1B365D]/30 bg-[#1B365D]/5 hover:bg-[#1B365D]/10 text-[#1B365D] text-[11px] font-semibold transition-colors"><i data-lucide="paperclip" class="w-3 h-3"></i><span>Lampiran Surat</span></a>'
            : '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-slate-400 text-[10.5px]"><i data-lucide="paperclip" class="w-3 h-3"></i><span>Belum ada lampiran</span></span>') +
          (r.Link_Lampiran_Lain
            ? '<a href="' + escapeAttr(r.Link_Lampiran_Lain) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold transition-colors"><i data-lucide="paperclip" class="w-3 h-3"></i><span>Lain</span></a>'
            : '') +
          (r.Link_Balasan
            ? '<a href="' + escapeAttr(r.Link_Balasan) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#1B365D]/30 bg-[#1B365D]/5 hover:bg-[#1B365D]/10 text-[#1B365D] text-[11px] font-semibold transition-colors"><i data-lucide="paperclip" class="w-3 h-3"></i><span>Balasan</span></a>'
            : '') +
        '</div>';

      return (
        '<div class="grid grid-cols-1 lg:grid-cols-[minmax(250px,0.9fr)_minmax(380px,1.5fr)] hover:bg-slate-50/70 transition-colors">' +
          '<!-- Kolom 1: Data Surat -->' +
          '<div class="p-3.5 lg:border-r border-slate-200 space-y-1.5 min-w-0">' +
            '<div class="flex items-start justify-between gap-2">' +
              '<div class="flex flex-wrap items-center gap-1.5 min-w-0">' +
                '<span class="font-mono-num font-bold text-[#1B365D] text-[11.5px]">' + escapeHtml(r.ID_Surat) + '</span>' +
                badgeHtml(r.Status, getStatusClass(r.Status)) +
                badgeHtml(r.Kegiatan, getKegiatanClass(r.Kegiatan)) +
              '</div>' +
              '<div class="flex items-center gap-1 shrink-0">' +
                '<button type="button" onclick="viewSuratMasuk(\'' + idEsc + '\')" title="Lihat Ringkasan" class="p-1 rounded border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700"><i data-lucide="eye" class="w-3.5 h-3.5"></i></button>' +
                '<button type="button" onclick="editSuratMasuk(\'' + idEsc + '\')" title="Edit Lengkap" class="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>' +
              '</div>' +
            '</div>' +
            '<div class="font-bold text-slate-900 text-[12.5px] leading-snug">' + escapeHtml(r.Asal_Surat_Institusi) + '</div>' +
            '<div class="text-[11.5px] text-slate-600 leading-snug">' + escapeHtml(r.Perihal) + '</div>' +
            (r.Tgl_Kegiatan ? '<div class="text-[10.5px] text-slate-500">Tanggal Kegiatan: <strong class="font-mono-num text-slate-700">' + escapeHtml(formatDateId(r.Tgl_Kegiatan)) + '</strong></div>' : '') +
            lampiranBar +
          '</div>' +
          '<!-- Kolom 2: Catatan Admin (Atas) & Disposisi Pimpinan (Bawah) -->' +
          '<div class="border-t lg:border-t-0 border-slate-200 flex flex-col min-w-0">' +
            '<div class="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">' +
              '<span class="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 shrink-0">Catatan Admin:</span>' +
              (r.Catatan_Admin
                ? '<span class="text-[12px] text-slate-700 leading-snug">' + escapeHtml(r.Catatan_Admin) + '</span>'
                : '<span class="text-[11.5px] italic text-slate-400">Tidak ada catatan</span>') +
            '</div>' +
            '<div class="p-3.5 bg-emerald-50/70 space-y-2 flex-1 flex flex-col justify-between">' +
              '<textarea id="qd-text-' + idx + '" rows="3" class="sikl-textarea bg-white border-emerald-300 text-[12.5px] min-h-[72px]" placeholder="Tulis arahan / instruksi disposisi Kepala Sekolah..."></textarea>' +
              '<div class="space-y-2">' +
                '<div class="flex flex-wrap items-center justify-between gap-2">' +
                  '<div class="flex flex-wrap items-center gap-1">' +
                    '<span class="text-[10.5px] font-semibold text-emerald-800 mr-0.5">Kepada:</span>' +
                    kepadaChips +
                  '</div>' +
                  '<button type="button" onclick="saveQuickDisposisi(\'' + idEsc + '\', ' + idx + ')" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11.5px] font-semibold transition-colors whitespace-nowrap">' +
                    '<i data-lucide="check" class="w-3.5 h-3.5"></i>' +
                    '<span>Simpan</span>' +
                  '</button>' +
                '</div>' +
                '<div id="qd-lainnya-wrap-' + idx + '" class="' + (hasLainnya ? '' : 'hidden') + '">' +
                  '<input id="qd-lainnya-input-' + idx + '" type="text" class="w-full px-3 py-1.5 rounded-lg border border-emerald-400 bg-white text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20" placeholder="Ketik tujuan disposisi lainnya (pisahkan koma jika lebih dari satu)..." />' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  // Category distribution bars
  const counts = {};
  state.referensi.Kategori_Kegiatan.forEach(k => counts[k] = 0);
  state.suratMasuk.forEach(r => {
    const k = r.Kegiatan || 'Lainnya';
    counts[k] = (counts[k] || 0) + 1;
  });
  const total = Math.max(1, state.suratMasuk.length);
  document.getElementById('dashboard-category-bars').innerHTML = Object.entries(counts).map(([k, v]) => {
    const pct = Math.round((v / total) * 100);
    return (
      '<div class="space-y-1">' +
        '<div class="flex justify-between text-[11px]"><span class="font-semibold text-slate-700">' + escapeHtml(k) + '</span><span class="font-mono-num text-slate-500">' + v + ' (' + pct + '%)</span></div>' +
        '<div class="h-1.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full bg-[#1B365D]" style="width:' + pct + '%"></div></div>' +
      '</div>'
    );
  }).join('');
}

function toggleQuickKepada(btn, idx) {
  const isSel = btn.classList.contains('bg-emerald-600');
  if (isSel) {
    btn.classList.remove('bg-emerald-600', 'border-emerald-600', 'text-white');
    btn.classList.add('bg-white', 'border-slate-300', 'text-slate-600');
  } else {
    btn.classList.remove('bg-white', 'border-slate-300', 'text-slate-600');
    btn.classList.add('bg-emerald-600', 'border-emerald-600', 'text-white');
  }
  if (btn.getAttribute('data-qd-lainnya') === '1' && typeof idx !== 'undefined') {
    const wrap = document.getElementById('qd-lainnya-wrap-' + idx);
    const inp = document.getElementById('qd-lainnya-input-' + idx);
    if (wrap) {
      wrap.classList.toggle('hidden', isSel);
      if (!isSel && inp) inp.focus();
    }
  }
}

async function saveQuickDisposisi(id, idx) {
  const item = state.suratMasuk.find(r => r.ID_Surat === id);
  if (!item) return;
  const textarea = document.getElementById('qd-text-' + idx);
  const disposisiText = (textarea ? textarea.value : '').trim();
  if (!disposisiText) {
    showToast('warning', 'Disposisi Kosong', 'Isi arahan Disposisi Pimpinan terlebih dahulu.');
    return;
  }
  const rawSelected = [...document.querySelectorAll('button[data-qd-kepada="' + idx + '"].bg-emerald-600')]
    .map(b => b.getAttribute('data-val'))
    .filter(Boolean);
  const hasLainnya = rawSelected.some(u => u.trim().toLowerCase() === 'lainnya');
  const customInp = document.getElementById('qd-lainnya-input-' + idx);
  const customItems = (customInp ? customInp.value : '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const selectedKepada = hasLainnya
    ? [...new Set([
        ...rawSelected.filter(u => u.trim().toLowerCase() !== 'lainnya'),
        ...(customItems.length ? customItems : ['Lainnya'])
      ])]
    : rawSelected;

  const updated = Object.assign({}, item, {
    Disposisi: disposisiText,
    Kepada: selectedKepada.length ? selectedKepada.join(', ') : (item.Kepada || ''),
    Status: 'Proses'
  });

  setLoading(true, 'Menyimpan disposisi...');
  try {
    const res = await apiPost({ action: 'saveSuratMasuk', isEdit: true, data: updated, lampiranFile: null, lampiranLainFile: null });
    if (!res.success) throw new Error(res.message || 'Gagal menyimpan disposisi.');
    const savedItem = Object.assign({}, updated, res.data || {});
    const idxMatch = state.suratMasuk.findIndex(r => r.ID_Surat === savedItem.ID_Surat);
    if (idxMatch >= 0) state.suratMasuk[idxMatch] = savedItem;
    state.kpi = computeLocalKpi();
    saveLiveCache();
    renderAll();
    showToast('success', 'Disposisi disimpan', savedItem.ID_Surat);
  } catch (err) {
    showToast('error', 'Gagal Menyimpan', err.message);
  } finally {
    setLoading(false);
  }
}

function handleSearch(val) {
  state.searchQuery = (val || '').toLowerCase().trim();
  applyFilters();
  applyKeluarFilters();
}

function resetFilters() {
  document.getElementById('filter-status').value = '';
  document.getElementById('filter-kegiatan').value = '';
  document.getElementById('filter-bulan-kegiatan').value = '';
  document.getElementById('filter-tahun-kegiatan').value = '';
  applyFilters();
}

function applyFilters() {
  const fStatus = (document.getElementById('filter-status').value || '').toLowerCase();
  const fKegiatan = (document.getElementById('filter-kegiatan').value || '').toLowerCase();
  const fBulan = (document.getElementById('filter-bulan-kegiatan').value || '').trim();
  const fTahun = (document.getElementById('filter-tahun-kegiatan').value || '').trim();
  const q = state.searchQuery;

  const filtered = state.suratMasuk.filter(r => {
    if (fStatus && (r.Status || '').toLowerCase() !== fStatus) return false;
    if (fKegiatan && (r.Kegiatan || '').toLowerCase() !== fKegiatan) return false;
    if (fBulan || fTahun) {
      const parts = String(r.Tgl_Kegiatan || '').split('T')[0].split('-');
      const rowYear = parts[0] || '';
      const rowMonth = parts[1] || '';
      if (fTahun && rowYear !== fTahun) return false;
      if (fBulan && rowMonth !== fBulan) return false;
    }
    if (q) {
      const hay = [r.ID_Surat, r.Nomor_Surat, r.Asal_Surat_Institusi, r.Perihal, r.Narahubung, r.Kepada, r.Disposisi].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  document.getElementById('count-masuk').textContent = filtered.length;
  const tbody = document.getElementById('tbody-surat-masuk');
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="9" class="text-center py-8 text-slate-400">Tidak ada data Surat Masuk yang sesuai filter.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(r => {
    const idEsc = escapeAttr(r.ID_Surat);
    const statusVal = String(r.Status || '');
    const kegVal = String(r.Kegiatan || '');
    const statusEsc = escapeAttr(statusVal);
    const kegEsc = escapeAttr(kegVal);
    const statusActive = fStatus && fStatus === statusVal.toLowerCase();
    const kegActive = fKegiatan && fKegiatan === kegVal.toLowerCase();

    const linkBtn = (url, label, cls) => url
      ? '<a href="' + escapeAttr(url) + '" target="_blank" rel="noopener noreferrer" style="font-size:10.5px" class="inline-flex items-center justify-center px-1.5 py-0.5 rounded border font-semibold leading-tight ' + cls + '">' + label + '</a>'
      : '';

    const attachHtml = [
      linkBtn(r.Link_Lampiran, 'Surat', 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100'),
      linkBtn(r.Link_Lampiran_Lain, 'Lain', 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'),
      linkBtn(r.Link_Balasan, 'Balasan', 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100')
    ].filter(Boolean).join('') || '<span class="text-slate-300">-</span>';

    const dispHtml = r.Disposisi
      ? '<div class="px-2.5 py-1.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 leading-relaxed whitespace-pre-wrap break-words">' + escapeHtml(r.Disposisi) + '</div>'
      : '<span class="italic text-amber-700">Belum diisi pimpinan</span>';

    return (
      '<tr class="hover:bg-indigo-50/70 transition-colors cursor-default">' +
        '<td class="whitespace-nowrap font-mono-num font-bold text-[#1B365D]">' + escapeHtml(r.ID_Surat) + '</td>' +
        '<td>' +
          '<div class="grid grid-cols-2 gap-1">' +
            '<button type="button" onclick="viewSuratMasuk(\'' + idEsc + '\')" title="Lihat Detail" style="font-size:10px" class="inline-flex items-center justify-center gap-1 px-1 py-1 rounded border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700 font-semibold leading-none whitespace-nowrap"><i data-lucide="eye" class="w-3 h-3 shrink-0"></i><span>Lihat</span></button>' +
            '<button type="button" onclick="editSuratMasuk(\'' + idEsc + '\')" title="Edit" style="font-size:10px" class="inline-flex items-center justify-center gap-1 px-1 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold leading-none whitespace-nowrap"><i data-lucide="pencil" class="w-3 h-3 shrink-0"></i><span>Edit</span></button>' +
            '<button type="button" onclick="quickGenerateBalasan(\'' + idEsc + '\')" title="Buat Balasan Docs" style="font-size:10px" class="inline-flex items-center justify-center gap-1 px-1 py-1 rounded border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold leading-none whitespace-nowrap"><i data-lucide="file-text" class="w-3 h-3 shrink-0"></i><span>Balas</span></button>' +
            '<button type="button" onclick="deleteSuratMasuk(\'' + idEsc + '\')" title="Hapus" style="font-size:10px" class="inline-flex items-center justify-center gap-1 px-1 py-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold leading-none whitespace-nowrap"><i data-lucide="trash-2" class="w-3 h-3 shrink-0"></i><span>Hapus</span></button>' +
          '</div>' +
        '</td>' +
        '<td>' +
          '<div class="flex flex-col items-start gap-1">' +
            '<button type="button" onclick="toggleQuickFilterStatus(\'' + statusEsc + '\')" title="Filter Status: ' + statusEsc + '" style="font-size:10px" class="inline-flex items-center px-2 py-0.5 rounded-full font-semibold leading-tight cursor-pointer hover:opacity-85 ' + getStatusClass(statusVal) + (statusActive ? ' ring-2 ring-[#1B365D]/40' : '') + '">' + escapeHtml(statusVal || '-') + '</button>' +
            '<button type="button" onclick="toggleQuickFilterKegiatan(\'' + kegEsc + '\')" title="Filter Kegiatan: ' + kegEsc + '" style="font-size:10px" class="inline-flex items-center px-2 py-0.5 rounded-full font-semibold leading-tight cursor-pointer hover:opacity-85 ' + getKegiatanClass(kegVal) + (kegActive ? ' ring-2 ring-[#1B365D]/40' : '') + '">' + escapeHtml(kegVal || '-') + '</button>' +
          '</div>' +
        '</td>' +
        '<td class="font-semibold text-slate-800 leading-snug break-words">' + escapeHtml(r.Asal_Surat_Institusi) + '</td>' +
        '<td class="text-slate-700 leading-snug break-words">' + escapeHtml(r.Perihal) + '</td>' +
        '<td class="font-mono-num text-slate-700 leading-snug break-words">' + escapeHtml(formatDateId(r.Tgl_Kegiatan)) + '</td>' +
        '<td><div class="flex flex-col items-center gap-1">' + attachHtml + '</div></td>' +
        '<td class="text-slate-600 leading-snug whitespace-pre-wrap break-words">' + escapeHtml(r.Catatan_Admin || '-') + '</td>' +
        '<td class="break-words">' + dispHtml + '</td>' +
      '</tr>'
    );
  }).join('');

  lucide.createIcons();
}

function toggleQuickFilterStatus(val) {
  const sel = document.getElementById('filter-status');
  if (!sel) return;
  sel.value = (sel.value.toLowerCase() === String(val || '').toLowerCase()) ? '' : val;
  applyFilters();
}

function toggleQuickFilterKegiatan(val) {
  const sel = document.getElementById('filter-kegiatan');
  if (!sel) return;
  sel.value = (sel.value.toLowerCase() === String(val || '').toLowerCase()) ? '' : val;
  applyFilters();
}

function viewSuratMasuk(id) {
  const r = state.suratMasuk.find(item => item.ID_Surat === id);
  if (!r) return;

  const slot = (url, label) => url
    ? '<a href="' + escapeAttr(url) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#1B365D] text-[#1B365D] hover:bg-[#1B365D]/5 text-[12px] font-semibold transition-colors w-full">' +
        '<i data-lucide="paperclip" class="w-3.5 h-3.5"></i><span>' + escapeHtml(label) + '</span></a>'
    : '<div class="text-[11.5px] text-slate-400 py-2">Tidak ada ' + escapeHtml(label.toLowerCase()) + '</div>';

  const body = document.getElementById('detail-masuk-body');
  const kontak = (r.Narahubung || '-') + ' (' + (r.No_Narahubung || '-') + ')';
  const waDigits = (r.No_Narahubung || '').replace(/\D/g, '');
  const kontakHtml = waDigits
    ? '<a href="https://wa.me/' + waDigits + '" target="_blank" rel="noopener noreferrer" class="text-slate-800 hover:text-emerald-700 hover:underline">' + escapeHtml(kontak) + '</a>'
    : escapeHtml(kontak);

  const dispHtml = r.Disposisi
    ? '<div class="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-[13px] font-semibold text-emerald-950 whitespace-pre-wrap leading-relaxed">' + escapeHtml(r.Disposisi) + '</div>'
    : '<div class="rounded-md border border-emerald-200 bg-emerald-50/40 px-3 py-2.5 text-[12.5px] italic text-slate-500">Belum ada disposisi pimpinan.</div>';

  body.innerHTML =
    '<div class="flex items-start justify-between gap-3">' +
      '<div class="min-w-0">' +
        '<div class="text-[16px] font-extrabold text-[#1B365D] leading-snug">' + escapeHtml(r.ID_Surat) + ' - ' + escapeHtml(r.Asal_Surat_Institusi || '-') + '</div>' +
        '<div class="text-[12px] text-slate-500 mt-0.5">Kegiatan: ' + escapeHtml(r.Kegiatan || '-') + ' | Metode: ' + escapeHtml(r.Sumber || '-') + '</div>' +
      '</div>' +
      '<div class="shrink-0">' + badgeHtml(r.Status, getStatusClass(r.Status)) + '</div>' +
    '</div>' +

    '<div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">' +
      '<div><div class="text-[11.5px] font-medium text-slate-500">Nomor Surat</div><div class="text-[13px] text-slate-800 mt-0.5 break-words">' + escapeHtml(r.Nomor_Surat || '-') + '</div></div>' +
      '<div><div class="text-[11.5px] font-medium text-slate-500">Tanggal Surat</div><div class="text-[13px] text-slate-800 font-mono-num mt-0.5">' + escapeHtml(r.Tanggal_Surat || '-') + '</div></div>' +
    '</div>' +

    '<div>' +
      '<div class="text-[11.5px] font-medium text-slate-500 mb-1">Perihal Surat</div>' +
      '<div class="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] text-slate-800">' + escapeHtml(r.Perihal || '-') + '</div>' +
    '</div>' +

    '<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">' +
      '<div><div class="text-[11.5px] font-medium text-slate-500">Tanggal Kegiatan</div><div class="text-[13px] text-slate-800 font-mono-num mt-0.5">' + escapeHtml(r.Tgl_Kegiatan || '-') + (r.Tgl_Kegiatan_Selesai && r.Tgl_Kegiatan_Selesai !== r.Tgl_Kegiatan ? ' s.d. ' + escapeHtml(r.Tgl_Kegiatan_Selesai) : '') + '</div></div>' +
      '<div><div class="text-[11.5px] font-medium text-slate-500">Narahubung &amp; No HP</div><div class="text-[13px] mt-0.5">' + kontakHtml + '</div></div>' +
    '</div>' +

    '<div>' +
      '<div class="text-[12px] font-semibold text-emerald-700 mb-1">Disposisi Pimpinan</div>' +
      dispHtml +
    '</div>' +

    '<div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-3 border-b border-slate-200">' +
      '<div><div class="text-[11.5px] font-medium text-slate-500">Tujuan Disposisi (Kepada)</div><div class="text-[13px] font-medium text-slate-800 mt-0.5">' + escapeHtml(r.Kepada || '-') + '</div></div>' +
      '<div><div class="text-[11.5px] font-medium text-slate-500">Catatan Admin</div><div class="text-[13px] text-slate-800 mt-0.5">' + escapeHtml(r.Catatan_Admin || '-') + '</div></div>' +
    '</div>' +

    '<div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">' +
      slot(r.Link_Lampiran, 'Lampiran Surat') +
      slot(r.Link_Lampiran_Lain, 'Lampiran lain') +
      slot(r.Link_Balasan, 'Surat balasan') +
    '</div>';

  document.getElementById('detail-btn-edit').onclick = () => {
    closeModal('modal-detail-masuk');
    editSuratMasuk(r.ID_Surat);
  };
  document.getElementById('detail-btn-balasan').onclick = () => {
    closeModal('modal-detail-masuk');
    quickGenerateBalasan(r.ID_Surat);
  };

  openModal('modal-detail-masuk');
}

function resetKeluarFilters() {
  document.getElementById('filter-keluar-bulan').value = '';
  document.getElementById('filter-keluar-tahun').value = '';
  document.getElementById('filter-keluar-dokumen').value = '';
  applyKeluarFilters();
}

function applyKeluarFilters() {
  const fBulan = (document.getElementById('filter-keluar-bulan').value || '').trim();
  const fTahun = (document.getElementById('filter-keluar-tahun').value || '').trim();
  const fDokumen = (document.getElementById('filter-keluar-dokumen').value || '').trim();
  const q = state.searchQuery;

  const filtered = state.suratKeluar.filter(r => {
    if (fBulan || fTahun) {
      const parts = String(r.Tanggal_Surat || '').split('T')[0].split('-');
      const rowYear = parts[0] || '';
      const rowMonth = parts[1] || '';
      if (fTahun && rowYear !== fTahun) return false;
      if (fBulan && rowMonth !== fBulan) return false;
    }
    const hasDoc = Boolean(r.Link_Dokumen && String(r.Link_Dokumen).trim());
    if (fDokumen === 'ada' && !hasDoc) return false;
    if (fDokumen === 'belum' && hasDoc) return false;
    if (q) {
      const hay = [r.Tanggal_Surat, r.Nomor_Surat, r.Tujuan_Surat, r.Perihal, r.Catatan].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  document.getElementById('count-keluar').textContent = filtered.length;
  const tbody = document.getElementById('tbody-surat-keluar');
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center py-10 px-4 text-slate-500">Belum ada data Surat Keluar yang cocok. Data ditarik otomatis dari daftar nomor surat keluar (kolom A–E), lalu Anda dapat mengunggah lampiran PDF atau gambar di kolom <strong>Link Dokumen</strong>.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(r => {
    const nomorEsc = escapeAttr(r.Nomor_Surat || '');
    const rowIdx = Number(r._rowIndex || 0);
    const hasDoc = Boolean(r.Link_Dokumen && /^https?:\/\//i.test(String(r.Link_Dokumen).trim()));

    const viewBtn = hasDoc
      ? '<a href="' + escapeAttr(r.Link_Dokumen) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#1B365D]/30 bg-[#1B365D]/5 hover:bg-[#1B365D]/10 text-[#1B365D] text-[11px] font-semibold transition-colors"><i data-lucide="file-check-2" class="w-3.5 h-3.5"></i><span>Lihat Dokumen</span></a>'
      : '';

    const uploadBtn =
      '<label class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold transition-colors cursor-pointer">' +
        '<i data-lucide="upload" class="w-3.5 h-3.5"></i>' +
        '<span>' + (hasDoc ? 'Ganti File' : 'Upload PDF/Gambar') + '</span>' +
        '<input type="file" accept=".pdf,image/*" class="hidden" onchange="handleUploadDokumenKeluar(this, ' + rowIdx + ', \'' + nomorEsc + '\')" />' +
      '</label>';

    return (
      '<tr class="hover:bg-slate-50/80 transition-colors cursor-default">' +
        '<td class="font-mono-num whitespace-nowrap text-slate-700">' + escapeHtml(formatDateId(r.Tanggal_Surat)) + '</td>' +
        '<td class="font-mono-num font-bold text-[#1B365D] break-words">' + escapeHtml(r.Nomor_Surat || '-') + '</td>' +
        '<td class="font-semibold text-slate-900 leading-snug whitespace-normal break-words">' + escapeHtml(r.Tujuan_Surat || '-') + '</td>' +
        '<td class="text-slate-700 leading-snug whitespace-normal break-words">' + escapeHtml(r.Perihal || '-') + '</td>' +
        '<td class="text-slate-600 leading-snug whitespace-pre-wrap break-words">' + (r.Catatan ? escapeHtml(r.Catatan) : '<span class="text-slate-300">-</span>') + '</td>' +
        '<td class="whitespace-nowrap"><div class="flex flex-wrap items-center gap-1.5">' + viewBtn + uploadBtn + '</div></td>' +
      '</tr>'
    );
  }).join('');

  lucide.createIcons();
}

// ---------- Modal Surat Masuk ----------
function openSuratMasukModal(item) {
  const isEdit = Boolean(item);
  document.getElementById('modal-masuk-title').textContent = isEdit ? 'Edit Surat Masuk — ' + item.ID_Surat : 'Tambah Surat Masuk Baru';
  document.getElementById('m-is-edit').value = isEdit ? '1' : '0';

  document.getElementById('m-id').value = isEdit ? item.ID_Surat : predictNextIdMasuk();
  document.getElementById('m-status').value = isEdit ? item.Status : (state.referensi.Status_Masuk[0] || 'Baru');
  document.getElementById('m-kegiatan').value = isEdit ? item.Kegiatan : (state.referensi.Kategori_Kegiatan[0] || '');
  document.getElementById('m-sumber').value = isEdit ? item.Sumber : (state.referensi.Metode_Surat[0] || '');
  document.getElementById('m-tgl-surat').value = isEdit ? item.Tanggal_Surat : getTodayISO();
  document.getElementById('m-nomor-surat').value = isEdit ? item.Nomor_Surat : '';
  document.getElementById('m-asal').value = isEdit ? item.Asal_Surat_Institusi : '';
  document.getElementById('m-perihal').value = isEdit ? item.Perihal : '';
  document.getElementById('m-tgl-kegiatan').value = isEdit ? item.Tgl_Kegiatan : '';
  document.getElementById('m-tgl-selesai').value = isEdit ? item.Tgl_Kegiatan_Selesai : '';
  document.getElementById('m-narahubung').value = isEdit ? item.Narahubung : '';
  document.getElementById('m-no-hp').value = isEdit ? item.No_Narahubung : '';
  document.getElementById('m-nama-ttd').value = isEdit ? item.Nama_Penandatangan : '';
  document.getElementById('m-jabatan-ttd').value = isEdit ? item.Jabatan_Penandatangan : '';
  document.getElementById('m-lampiran-link').value = isEdit ? item.Link_Lampiran : '';
  document.getElementById('m-lampiran-lain-link').value = isEdit ? item.Link_Lampiran_Lain : '';
  document.getElementById('m-lampiran-file').value = '';
  document.getElementById('m-lampiran-lain-file').value = '';
  document.getElementById('m-catatan').value = isEdit ? item.Catatan_Admin : '';
  document.getElementById('m-disposisi').value = isEdit ? item.Disposisi : '';
  document.getElementById('m-link-balasan').value = isEdit ? item.Link_Balasan : '';
  document.getElementById('m-kepada-manual').value = '';

  const openBtn = document.getElementById('m-open-balasan');
  if (isEdit && item.Link_Balasan) {
    openBtn.href = item.Link_Balasan;
    openBtn.classList.remove('hidden');
  } else {
    openBtn.classList.add('hidden');
  }

  renderKepadaCheckboxes(isEdit ? item.Kepada : '');
  validatePhoneHint(document.getElementById('m-no-hp').value);

  openModal('modal-masuk');
}

function renderKepadaCheckboxes(csv) {
  const selected = (csv || '').split(',').map(s => s.trim()).filter(Boolean);
  const allOptions = [...new Set([...state.referensi.Tujuan_Disposisi, 'Lainnya', ...selected])];
  const container = document.getElementById('m-kepada-checks');
  container.innerHTML = allOptions.map(opt => {
    const checked = selected.includes(opt) ? 'checked' : '';
    const isLainnya = opt.trim().toLowerCase() === 'lainnya' ? ' onchange="toggleModalLainnyaInput()"' : '';
    return (
      '<label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer hover:bg-indigo-50">' +
        '<input type="checkbox" name="m-kepada-opt" value="' + escapeAttr(opt) + '" ' + checked + isLainnya + ' class="accent-[#1B365D]" />' +
        '<span>' + escapeHtml(opt) + '</span>' +
      '</label>'
    );
  }).join('');
  toggleModalLainnyaInput();
}

function toggleModalLainnyaInput() {
  const wrap = document.getElementById('m-kepada-manual-wrap');
  const inp = document.getElementById('m-kepada-manual');
  if (!wrap) return;
  const checkedLainnya = [...document.querySelectorAll('input[name="m-kepada-opt"]:checked')]
    .some(el => el.value.trim().toLowerCase() === 'lainnya');
  wrap.classList.toggle('hidden', !checkedLainnya);
  if (checkedLainnya && inp && document.activeElement !== inp) inp.focus();
}

function addManualKepada() {
  const input = document.getElementById('m-kepada-manual');
  const additions = (input.value || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!additions.length) return;
  const current = [...document.querySelectorAll('input[name="m-kepada-opt"]:checked')].map(el => el.value);
  const merged = [...new Set([...current, ...additions])];
  renderKepadaCheckboxes(merged.join(', '));
  input.value = '';
}

function validatePhoneHint(val) {
  const hint = document.getElementById('m-phone-hint');
  const digits = (val || '').replace(/\D/g, '');
  if (!digits) {
    hint.className = 'text-[10px] text-slate-500 mt-0.5';
    hint.innerHTML = 'Format internasional diawali angka <strong>6</strong> (tanpa tanda + atau 0 di depan).';
  } else if (digits.startsWith('6')) {
    hint.className = 'text-[10px] text-emerald-700 font-semibold mt-0.5';
    hint.textContent = 'Format valid (diawali angka 6).';
  } else {
    hint.className = 'text-[10px] text-amber-700 font-semibold mt-0.5';
    hint.textContent = 'Disarankan diawali angka 6 (contoh: 62812... atau 6012...).';
  }
}

function editSuratMasuk(id) {
  const found = state.suratMasuk.find(r => r.ID_Surat === id);
  if (found) openSuratMasukModal(found);
}

async function submitSuratMasuk(e) {
  e.preventDefault();
  const isEdit = document.getElementById('m-is-edit').value === '1';
  const rawChecked = [...document.querySelectorAll('input[name="m-kepada-opt"]:checked')].map(el => el.value);
  const manualInp = document.getElementById('m-kepada-manual');
  const manualItems = (manualInp ? manualInp.value : '').split(',').map(s => s.trim()).filter(Boolean);
  const kepadaChecked = [...new Set([
    ...rawChecked.filter(u => !(manualItems.length && u.trim().toLowerCase() === 'lainnya')),
    ...manualItems
  ])];

  const data = {
    ID_Surat: document.getElementById('m-id').value.trim(),
    Status: document.getElementById('m-status').value,
    Kegiatan: document.getElementById('m-kegiatan').value,
    Tanggal_Surat: document.getElementById('m-tgl-surat').value,
    Nomor_Surat: document.getElementById('m-nomor-surat').value.trim(),
    Asal_Surat_Institusi: document.getElementById('m-asal').value.trim(),
    Perihal: document.getElementById('m-perihal').value.trim(),
    Tgl_Kegiatan: document.getElementById('m-tgl-kegiatan').value,
    Tgl_Kegiatan_Selesai: document.getElementById('m-tgl-selesai').value,
    Narahubung: document.getElementById('m-narahubung').value.trim(),
    No_Narahubung: document.getElementById('m-no-hp').value.trim(),
    Nama_Penandatangan: document.getElementById('m-nama-ttd').value.trim(),
    Jabatan_Penandatangan: document.getElementById('m-jabatan-ttd').value.trim(),
    Link_Lampiran: document.getElementById('m-lampiran-link').value.trim(),
    Link_Lampiran_Lain: document.getElementById('m-lampiran-lain-link').value.trim(),
    Kepada: kepadaChecked.join(', '),
    Catatan_Admin: document.getElementById('m-catatan').value.trim(),
    Disposisi: document.getElementById('m-disposisi').value.trim(),
    Link_Balasan: document.getElementById('m-link-balasan').value.trim(),
    Sumber: document.getElementById('m-sumber').value,
    Tanggal_Input: getTodayISO()
  };

  const f1 = document.getElementById('m-lampiran-file').files[0];
  const f2 = document.getElementById('m-lampiran-lain-file').files[0];
  setLoading(true, (f1 || f2) ? 'Menyimpan & mengunggah lampiran...' : 'Menyimpan...');
  try {
    const lampiranFile = f1 ? await fileToBase64(f1) : null;
    const lampiranLainFile = f2 ? await fileToBase64(f2) : null;

    const res = await apiPost({ action: 'saveSuratMasuk', isEdit, data, lampiranFile, lampiranLainFile });
    if (!res.success) throw new Error(res.message || 'Gagal menyimpan.');

    const savedItem = Object.assign({}, data, res.data || {});
    const idxMatch = state.suratMasuk.findIndex(r => r.ID_Surat === savedItem.ID_Surat);
    if (idxMatch >= 0) state.suratMasuk[idxMatch] = savedItem;
    else state.suratMasuk.unshift(savedItem);
    state.kpi = computeLocalKpi();
    saveLiveCache();
    closeModal('modal-masuk');
    renderAll();
    showToast('success', isEdit ? 'Tersimpan' : 'Ditambahkan', savedItem.ID_Surat);
  } catch (err) {
    showToast('error', 'Gagal Menyimpan', err.message);
  } finally {
    setLoading(false);
  }
}

async function deleteSuratMasuk(id) {
  if (!confirm('Hapus Surat Masuk ' + id + '?')) return;
  setLoading(true, 'Menghapus ' + id + '...');
  try {
    const res = await apiPost({ action: 'deleteSuratMasuk', ID_Surat: id });
    if (!res.success) throw new Error(res.message);
    state.suratMasuk = state.suratMasuk.filter(r => r.ID_Surat !== id);
    state.kpi = computeLocalKpi();
    saveLiveCache();
    renderAll();
    showToast('success', 'Terhapus', id);
  } catch (err) {
    showToast('error', 'Gagal Menghapus', err.message);
  } finally {
    setLoading(false);
  }
}

async function generateBalasanFromModal() {
  const payload = {
    action: 'generateBalasanDoc',
    ID_Surat: document.getElementById('m-id').value.trim(),
    Kegiatan: document.getElementById('m-kegiatan').value,
    Nomor_Surat: document.getElementById('m-nomor-surat').value.trim(),
    Perihal: document.getElementById('m-perihal').value.trim(),
    Tanggal_Surat: document.getElementById('m-tgl-surat').value,
    Tgl_Kegiatan: document.getElementById('m-tgl-kegiatan').value || document.getElementById('m-tgl-surat').value,
    Tgl_Kegiatan_Selesai: document.getElementById('m-tgl-selesai').value,
    Asal_Surat_Institusi: document.getElementById('m-asal').value.trim(),
    Narahubung: document.getElementById('m-narahubung').value.trim(),
    No_Narahubung: document.getElementById('m-no-hp').value.trim(),
    Nama_Penandatangan: document.getElementById('m-nama-ttd').value.trim(),
    Jabatan_Penandatangan: document.getElementById('m-jabatan-ttd').value.trim()
  };
  await executeGenerateBalasan(payload, true);
}

async function quickGenerateBalasan(id) {
  const item = state.suratMasuk.find(r => r.ID_Surat === id);
  if (!item) return;
  await executeGenerateBalasan({
    action: 'generateBalasanDoc',
    ID_Surat: item.ID_Surat,
    Kegiatan: item.Kegiatan,
    Nomor_Surat: item.Nomor_Surat,
    Perihal: item.Perihal,
    Tanggal_Surat: item.Tanggal_Surat,
    Tgl_Kegiatan: item.Tgl_Kegiatan || item.Tanggal_Surat,
    Tgl_Kegiatan_Selesai: item.Tgl_Kegiatan_Selesai,
    Asal_Surat_Institusi: item.Asal_Surat_Institusi,
    Narahubung: item.Narahubung,
    No_Narahubung: item.No_Narahubung,
    Nama_Penandatangan: item.Nama_Penandatangan,
    Jabatan_Penandatangan: item.Jabatan_Penandatangan
  }, false);
}

async function executeGenerateBalasan(payload, insideModal) {
  if (!payload.Asal_Surat_Institusi) {
    showToast('warning', 'Lengkapi Data', 'Isi Asal Surat / Institusi terlebih dahulu.');
    return;
  }
  setLoading(true, 'Membuat dokumen balasan...');
  try {
    const res = await apiPost(payload);
    if (!res.success) throw new Error(res.message);

    if (payload.ID_Surat && res.docUrl) {
      const idxMatch = state.suratMasuk.findIndex(r => r.ID_Surat === payload.ID_Surat);
      if (idxMatch >= 0) {
        state.suratMasuk[idxMatch] = Object.assign({}, state.suratMasuk[idxMatch], { Link_Balasan: res.docUrl });
        saveLiveCache();
      }
    }
    if (insideModal) {
      document.getElementById('m-link-balasan').value = res.docUrl;
      const openBtn = document.getElementById('m-open-balasan');
      openBtn.href = res.docUrl;
      openBtn.classList.remove('hidden');
    } else {
      renderAll();
    }
    if (res.apiVersion === 'v4') {
      showToast('success', 'Docs balasan dibuat', res.fileName);
    } else {
      showToast('warning', 'Versi Server Lama Terdeteksi', 'Dokumen dibuat, tetapi placeholder belum diganti otomatis. Deploy ulang Code.gs terbaru sebagai New version.');
    }
    window.open(res.docUrl, '_blank', 'noopener,noreferrer');
  } catch (err) {
    showToast('error', 'Gagal Membuat Docs', err.message);
  } finally {
    setLoading(false);
  }
}

// ---------- Upload Lampiran Surat Keluar (PDF / Gambar ke Kolom F) ----------
async function handleUploadDokumenKeluar(input, rowIndex, nomorSurat) {
  const file = input && input.files ? input.files[0] : null;
  if (!file) return;
  const isValid =
    file.type === 'application/pdf' ||
    file.type.startsWith('image/') ||
    /\.(pdf|png|jpe?g|webp|gif)$/i.test(file.name);
  if (!isValid) {
    showToast('warning', 'Format File Tidak Didukung', 'Pilih file lampiran PDF atau gambar (JPG, PNG, WEBP).');
    input.value = '';
    return;
  }

  setLoading(true, 'Mengunggah ' + (nomorSurat || 'lampiran') + '...');
  try {
    const dokumenFile = await fileToBase64(file);
    const res = await apiPost({
      action: 'uploadDokumenKeluar',
      rowIndex: rowIndex || undefined,
      Nomor_Surat: nomorSurat || '',
      dokumenFile
    });
    if (!res.success) throw new Error(res.message || 'Gagal mengunggah lampiran.');
    state.suratKeluar = state.suratKeluar.map(item => {
      const matchRow = (res.rowIndex && item._rowIndex === res.rowIndex) || (rowIndex && item._rowIndex === rowIndex);
      const matchNomor = nomorSurat && item.Nomor_Surat === nomorSurat;
      return (matchRow || matchNomor)
        ? Object.assign({}, item, { Link_Dokumen: res.linkDokumen })
        : item;
    });
    saveLiveCache();
    applyKeluarFilters();
    showToast('success', 'Lampiran diunggah', nomorSurat || file.name);
  } catch (err) {
    showToast('error', 'Gagal Mengunggah', err.message);
  } finally {
    input.value = '';
    setLoading(false);
  }
}

// ---------- Helpers ----------
function predictNextIdMasuk() {
  const prefix = (state.pengaturan.PREFIX_ID_MASUK || 'SIKL-') + String(new Date().getFullYear()).slice(-2);
  let max = 0;
  state.suratMasuk.forEach(r => {
    const id = String(r.ID_Surat || '');
    if (id.startsWith(prefix)) {
      const n = parseInt(id.slice(prefix.length), 10);
      if (!isNaN(n) && n > max) max = n;
    }
  });
  return prefix + String(max + 1).padStart(3, '0');
}

function getTodayISO() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function formatDateId(dateStr) {
  if (!dateStr) return '-';
  const p = String(dateStr).split('T')[0].split('-');
  if (p.length !== 3) return dateStr;
  const m = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  return p[2] + ' ' + (m[parseInt(p[1], 10) - 1] || p[1]) + ' ' + p[0];
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, mimeType: file.type || 'application/octet-stream', base64: reader.result });
    reader.onerror = () => reject(new Error('Gagal membaca file ' + file.name));
    reader.readAsDataURL(file);
  });
}

function badgeHtml(label, cls) {
  return '<span class="sikl-badge ' + cls + '">' + escapeHtml(label || '-') + '</span>';
}

function getStatusClass(s) {
  const k = (s || '').toLowerCase();
  if (k === 'baru') return 'bg-amber-400 text-amber-950';
  if (k === 'proses' || k === 'menunggu ttd') return 'bg-blue-500 text-white';
  if (k === 'terkirim') return 'bg-indigo-500 text-white';
  if (k === 'selesai' || k === 'terlaksana') return 'bg-emerald-500 text-white';
  if (k === 'dibatalkan' || k === 'terlewat') return 'bg-rose-500 text-white';
  return 'bg-slate-400 text-white';
}

function getKegiatanClass(k) {
  const v = (k || '').toLowerCase();
  if (v === 'kkn') return 'bg-teal-500 text-white';
  if (v === 'kunjungan') return 'bg-purple-500 text-white';
  if (v === 'penelitian') return 'bg-cyan-500 text-white';
  if (v === 'peringatan') return 'bg-orange-500 text-white';
  if (v === 'pkm') return 'bg-fuchsia-500 text-white';
  if (v === 'ppl') return 'bg-sky-600 text-white';
  if (v === 'undangan') return 'bg-indigo-500 text-white';
  return 'bg-slate-500 text-white';
}

function openModal(id) {
  const el = document.getElementById(id);
  el.classList.remove('hidden');
  el.classList.add('flex');
  lucide.createIcons();
}

function closeModal(id) {
  const el = document.getElementById(id);
  el.classList.add('hidden');
  el.classList.remove('flex');
}

function setLoading(show, text) {
  const ov = document.getElementById('loading-overlay');
  document.getElementById('loading-text').textContent = text || 'Memproses...';
  ov.classList.toggle('hidden', !show);
  ov.classList.toggle('flex', show);
}

function showToast(type, title, message) {
  const box = document.getElementById('toast-container');
  const isBrief = type === 'success' || type === 'info';
  if (isBrief) {
    box.querySelectorAll('.toast-item[data-brief="1"]').forEach(el => el.remove());
  }
  const styles = {
    success: 'bg-emerald-950 border-emerald-700 text-emerald-50',
    error: 'bg-rose-950 border-rose-700 text-rose-50',
    warning: 'bg-amber-950 border-amber-700 text-amber-50',
    info: 'bg-slate-900 border-indigo-600 text-white'
  };
  const item = document.createElement('div');
  item.className = 'toast-item pointer-events-auto cursor-pointer border rounded-xl shadow-2xl px-4 py-2.5 max-w-xs w-auto ' + (styles[type] || styles.info);
  item.title = 'Klik untuk menutup';
  item.onclick = () => item.remove();
  if (isBrief) item.setAttribute('data-brief', '1');
  item.innerHTML = '<div class="text-[12.5px] font-bold leading-tight">' + escapeHtml(title) + '</div>' + (message ? '<div class="text-[11.5px] opacity-90 mt-0.5 leading-snug">' + escapeHtml(message) + '</div>' : '');
  box.appendChild(item);
  setTimeout(() => {
    item.style.opacity = '0';
    item.style.transition = 'opacity 0.18s ease';
    setTimeout(() => item.remove(), 200);
  }, isBrief ? 1000 : 4000);
}

function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, '&#39;');
}
