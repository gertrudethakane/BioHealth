/**
 * app.js — Page-specific logic for FingerScan Web
 * Each page sets <body data-page="..."> and init is called on DOMContentLoaded.
 */

// ── Shared Icons (inline SVG strings) ──────────────────────────────────────
const ICONS = {
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  x:     `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  info:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
  warn:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
};

// ── Toast notification system ───────────────────────────────────────────────
function toast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const iconMap = { success: ICONS.check, error: ICONS.x, info: ICONS.info };
  const el = document.createElement('div');
  el.className = `toast toast-${type === 'error' ? 'error' : type === 'success' ? 'success' : 'info'}`;
  el.innerHTML = `${iconMap[type] || iconMap.info}<span class="toast-msg">${msg}</span>`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

// ── Shared sidebar + topbar setup ───────────────────────────────────────────
function initShell() {
  // Sidebar toggle (mobile)
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const menuBtn = document.getElementById('menuBtn');
  const closeBtn = document.getElementById('sidebarCloseBtn');

  function openSidebar() {
    sidebar?.classList.add('open');
    overlay?.classList.add('visible');
  }
  function closeSidebar() {
    sidebar?.classList.remove('open');
    overlay?.classList.remove('visible');
  }

  menuBtn?.addEventListener('click', openSidebar);
  closeBtn?.addEventListener('click', closeSidebar);
  overlay?.addEventListener('click', closeSidebar);

  // Active nav item
  const currentPage = document.body.dataset.page;
  document.querySelectorAll('.nav-item').forEach(link => {
    if (link.dataset.page === currentPage) link.classList.add('active');
  });

  // Logout
  document.getElementById('logoutBtn')?.addEventListener('click', () => {
    API.clearApiKey();
    window.location.href = 'login.html';
  });

  // Poll server status in topbar
  updateTopbarStatus();
  setInterval(updateTopbarStatus, 30000);
}

async function updateTopbarStatus() {
  const dot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const enrolledCount = document.getElementById('enrolledCount');
  const offlineBanner = document.getElementById('offlineBanner');

  try {
    const health = await API.checkHealth();
    const isOnline = health.status === 'ok';

    if (dot) { dot.className = `status-dot ${isOnline ? 'online' : 'offline'}`; }
    if (statusText) statusText.textContent = isOnline ? 'Online' : 'Degraded';
    if (enrolledCount) enrolledCount.textContent = health.enrolled_count ?? '—';
    if (offlineBanner) offlineBanner.classList.remove('visible');
  } catch {
    if (dot) dot.className = 'status-dot offline';
    if (statusText) statusText.textContent = 'Offline';
    if (offlineBanner) offlineBanner.classList.add('visible');
  }
}

// ── File drop-zone helper ───────────────────────────────────────────────────
function initDropZone(zoneId, previewId, filenameId, onFile) {
  const zone = document.getElementById(zoneId);
  const preview = previewId ? document.getElementById(previewId) : null;
  const filenameEl = filenameId ? document.getElementById(filenameId) : null;
  if (!zone) return;

  const input = zone.querySelector('input[type="file"]');

  function handleFile(file) {
    if (!file) return;
    if (filenameEl) filenameEl.textContent = file.name;
    if (preview) {
      const reader = new FileReader();
      reader.onload = e => {
        preview.src = e.target.result;
        preview.classList.add('visible');
      };
      reader.readAsDataURL(file);
    }
    onFile && onFile(file);
  }

  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('drag-over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.classList.remove('drag-over');
    handleFile(e.dataTransfer.files[0]);
    if (input) input.files = e.dataTransfer.files;
  });
  input?.addEventListener('change', () => handleFile(input.files[0]));
}

// ── Confidence color helper ─────────────────────────────────────────────────
function confidenceColor(pct) {
  if (pct >= 70) return 'good';
  if (pct >= 40) return 'medium';
  return 'poor';
}

// ── Initials helper ─────────────────────────────────────────────────────────
function initials(name) {
  return (name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
}

// ── Format date ─────────────────────────────────────────────────────────────
function fmtDate(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleString(); } catch { return iso; }
}

// ── Modal helper ─────────────────────────────────────────────────────────────
function showModal({ title, body, confirmLabel = 'Confirm', confirmClass = 'btn-primary', onConfirm }) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="${title}">
      <div class="modal-header">
        <h3 class="modal-title">${title}</h3>
        <button class="modal-close" aria-label="Close">✕</button>
      </div>
      <div class="modal-body"><p>${body}</p></div>
      <div class="modal-footer">
        <button class="btn btn-ghost cancel-btn">Cancel</button>
        <button class="btn ${confirmClass} confirm-btn">${confirmLabel}</button>
      </div>
    </div>`;
  document.body.appendChild(backdrop);
  const close = () => backdrop.remove();
  backdrop.querySelector('.modal-close').addEventListener('click', close);
  backdrop.querySelector('.cancel-btn').addEventListener('click', close);
  backdrop.querySelector('.confirm-btn').addEventListener('click', () => { close(); onConfirm(); });
}

// ────────────────────────────────────────────────────────────────────────────
// ── Page: DASHBOARD ─────────────────────────────────────────────────────────
// ────────────────────────────────────────────────────────────────────────────
async function initDashboard() {
  await loadDashboardData();
  setInterval(loadDashboardData, 30000);
}

async function loadDashboardData() {
  try {
    const [health, metrics, historyData] = await Promise.allSettled([
      API.checkHealth(),
      API.getMetrics(),
      API.getHistory(),
    ]);

    // Metric cards
    const h = health.status === 'fulfilled' ? health.value : null;
    const m = metrics.status === 'fulfilled' ? metrics.value : null;

    setEl('metricEnrolled', h?.enrolled_count ?? '—');
    setEl('metricAccuracy', m?.verification?.accuracy != null
      ? `${(m.verification.accuracy * 100).toFixed(1)}%` : '—');
    setEl('metricEer', m?.verification?.eer != null
      ? `${(m.verification.eer * 100).toFixed(2)}%` : '—');
    setEl('metricRank1', m?.identification?.rank1_accuracy != null
      ? `${(m.identification.rank1_accuracy * 100).toFixed(1)}%` : '—');

    // Server status card
    const statusEl = document.getElementById('serverStatusBadge');
    if (statusEl) {
      const online = h?.status === 'ok';
      statusEl.className = `badge ${online ? 'badge-success' : 'badge-danger'}`;
      statusEl.textContent = online ? 'Online' : 'Offline';
    }

    // Recent activity table
    const log = historyData.status === 'fulfilled' ? (historyData.value?.log || []) : [];
    renderHistoryTable('recentActivityTable', log.slice(0, 10));
  } catch (err) {
    console.error('Dashboard load error:', err);
  }
}

function renderHistoryTable(tableId, log) {
  const tbody = document.querySelector(`#${tableId} tbody`);
  if (!tbody) return;
  if (!log.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center" style="color:var(--text-3);padding:24px">No activity yet</td></tr>`;
    return;
  }
  tbody.innerHTML = log.map(row => {
    const action = row.action || '—';
    const result = row.result || '—';
    const isSuccess = result.includes('match') || result.includes('found') || result === 'enrolled';
    const rowClass = isSuccess ? 'row-success' : result.includes('no_match') || result === 'failed' ? 'row-danger' : '';
    const conf = row.confidence != null ? `${row.confidence.toFixed(1)}%` : '—';
    const badge = isSuccess ? 'badge-success' : 'badge-default';
    return `<tr class="${rowClass}">
      <td class="td-primary">${fmtDate(row.timestamp)}</td>
      <td><span class="badge badge-info history-action">${action}</span></td>
      <td><span class="badge ${badge}">${result}</span></td>
      <td>${conf}</td>
      <td class="td-mono" style="font-size:11px;color:var(--text-3)">${row.subject_id || row.person_id || '—'}</td>
    </tr>`;
  }).join('');
}

function setEl(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ────────────────────────────────────────────────────────────────────────────
// ── Page: ENROLL ─────────────────────────────────────────────────────────────
// ────────────────────────────────────────────────────────────────────────────
function initEnroll() {
  let selectedFile = null;

  initDropZone('enrollDropZone', 'enrollPreview', 'enrollFilename', file => {
    selectedFile = file;
    document.getElementById('enrollQualitySection')?.classList.add('hidden');
  });

  document.getElementById('enrollQualityBtn')?.addEventListener('click', async () => {
    if (!selectedFile) { toast('Please select a fingerprint image first.', 'error'); return; }
    const btn = document.getElementById('enrollQualityBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Checking…';
    try {
      const q = await API.assessQuality(selectedFile);
      renderEnrollQuality(q);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg> Check Quality`;
    }
  });

  document.getElementById('enrollForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!selectedFile) { toast('Please select a fingerprint image.', 'error'); return; }
    const btn = document.getElementById('enrollSubmitBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Enrolling…';
    clearAlert('enrollAlert');
    try {
      const result = await API.enrollPerson({
        name:      document.getElementById('enrollName').value.trim(),
        phone:     document.getElementById('enrollPhone').value.trim(),
        email:     document.getElementById('enrollEmail').value.trim(),
        personId:  document.getElementById('enrollPersonId').value.trim(),
        imageFile: selectedFile,
      });
      renderEnrollSuccess(result);
      toast('Enrolled successfully!', 'success');
    } catch (err) {
      showAlert('enrollAlert', err.message, 'danger');
    } finally {
      btn.disabled = false;
      btn.innerHTML = 'Enroll Person';
    }
  });
}

function renderEnrollQuality(q) {
  const sec = document.getElementById('enrollQualitySection');
  if (!sec) return;
  const score = q.quality_score ?? 0;
  const cls = score >= 60 ? 'good' : score >= 30 ? 'medium' : 'poor';
  const pass = q.passes_threshold;
  sec.innerHTML = `
    <div class="alert ${pass ? 'alert-success' : 'alert-danger'}" style="margin-bottom:12px">
      ${pass ? ICONS.check : ICONS.warn}
      <div><strong>Quality Score: ${score.toFixed(1)}</strong> — ${pass ? 'Acceptable for enrollment' : 'Quality too low — use a clearer image'}</div>
    </div>
    <div class="quality-breakdown">
      ${qualityRow('Contrast',     q.contrast     ?? 0, 100)}
      ${qualityRow('Entropy',      (q.entropy     ?? 0) * 100, 100)}
      ${qualityRow('Ridge Density',(q.ridge_density ?? 0) * 100, 100)}
    </div>`;
  sec.classList.remove('hidden');
}

function qualityRow(label, value, max) {
  const pct = Math.min(100, (value / max) * 100);
  const cls = pct >= 60 ? 'good' : pct >= 30 ? 'medium' : 'poor';
  return `<div class="quality-row">
    <div class="quality-row-header">
      <span class="quality-row-label">${label}</span>
      <span class="quality-row-value" style="color:var(--${cls === 'good' ? 'success' : cls === 'medium' ? 'warning' : 'danger'})">${value.toFixed(1)}</span>
    </div>
    <div class="progress-wrap"><div class="progress-bar ${cls}" style="width:${pct}%"></div></div>
  </div>`;
}

function renderEnrollSuccess(r) {
  const sec = document.getElementById('enrollResultSection');
  if (!sec) return;
  sec.innerHTML = `
    <div class="enroll-success">
      <div class="enroll-success-title">${ICONS.check} Enrolled Successfully</div>
      <div class="enroll-detail-grid">
        <div class="enroll-detail"><div class="enroll-detail-label">Person ID</div><div class="enroll-detail-value td-mono">${r.person_id || '—'}</div></div>
        <div class="enroll-detail"><div class="enroll-detail-label">Name</div><div class="enroll-detail-value">${r.name || '—'}</div></div>
        <div class="enroll-detail"><div class="enroll-detail-label">Minutiae Detected</div><div class="enroll-detail-value">${r.minutiae_detected ?? '—'}</div></div>
        <div class="enroll-detail"><div class="enroll-detail-label">Templates Stored</div><div class="enroll-detail-value">${r.total_templates ?? '—'}</div></div>
      </div>
    </div>`;
  sec.classList.remove('hidden');
}

// ────────────────────────────────────────────────────────────────────────────
// ── Page: IDENTIFY ───────────────────────────────────────────────────────────
// ────────────────────────────────────────────────────────────────────────────
function initIdentify() {
  let selectedFile = null;

  initDropZone('identifyDropZone', 'identifyPreview', 'identifyFilename', file => {
    selectedFile = file;
    document.getElementById('identifyResultSection')?.classList.add('hidden');
  });

  document.getElementById('identifyBtn')?.addEventListener('click', async () => {
    if (!selectedFile) { toast('Please select a fingerprint image.', 'error'); return; }
    const btn = document.getElementById('identifyBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Searching…';
    clearAlert('identifyAlert');
    showLoading('identifyResultSection', 'Searching gallery…');

    try {
      const result = await API.identifyPerson(selectedFile);
      renderIdentifyResult(result);
    } catch (err) {
      showAlert('identifyAlert', err.message, 'danger');
      document.getElementById('identifyResultSection')?.classList.add('hidden');
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg> Identify`;
    }
  });
}

function renderIdentifyResult(data) {
  const sec = document.getElementById('identifyResultSection');
  if (!sec) return;

  const top = data.top_match;
  const results = data.results || [];
  const noMatch = !top || top.confidence < 30;

  if (noMatch) {
    sec.innerHTML = `
      <div class="result-banner no-match">
        <div class="result-icon">❌</div>
        <div class="result-verdict no-match">No Match Found</div>
        <div class="result-confidence">No subject in the gallery matched this fingerprint.</div>
      </div>`;
    sec.classList.remove('hidden');
    return;
  }

  const confCls = confidenceColor(top.confidence);
  const topHtml = `
    <div class="top-match-card">
      <div class="top-match-avatar">${initials(top.name)}</div>
      <div class="top-match-info">
        <div class="top-match-name">${top.name || 'Unknown'}</div>
        <div class="top-match-id">${top.person_id || ''}</div>
        <div style="margin-top:10px">
          <div class="confidence-row">
            <div class="confidence-label">Confidence</div>
            <div class="progress-wrap" style="flex:1"><div class="progress-bar ${confCls}" style="width:${top.confidence}%"></div></div>
            <div class="confidence-pct">${top.confidence.toFixed(1)}%</div>
          </div>
        </div>
      </div>
      <div class="top-match-confidence">
        <div class="top-match-confidence-num">${top.confidence.toFixed(1)}%</div>
        <div class="top-match-confidence-label">Confidence</div>
      </div>
    </div>`;

  const rowsHtml = results.map((r, i) => {
    const cls = i === 0 ? 'rank-1' : '';
    const cc = confidenceColor(r.confidence ?? 0);
    return `<tr class="${cls}">
      <td><span class="rank-num">#${r.rank ?? i + 1}</span></td>
      <td class="td-primary td-mono">${r.subject_id || r.person_id || '—'}</td>
      <td>${(r.score ?? 0).toFixed(4)}</td>
      <td>
        <div class="confidence-row">
          <div class="progress-wrap" style="flex:1"><div class="progress-bar ${cc}" style="width:${r.confidence ?? 0}%"></div></div>
          <div class="confidence-pct">${(r.confidence ?? 0).toFixed(1)}%</div>
        </div>
      </td>
      <td><span class="badge badge-default">${r.method || '—'}</span></td>
    </tr>`;
  }).join('');

  const patientHtml = top.name ? renderMedicalCard({
    person_id: top.person_id,
    name:      top.name,
    contact:   top.contact || {},
    medical:   top.medical || {},
  }) : '';

  sec.innerHTML = `
    ${topHtml}
    ${patientHtml}
    <div class="card" style="margin-top:16px">
      <div class="card-header"><h3 class="card-title">All Candidates</h3></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Rank</th><th>Subject ID</th><th>Score</th><th>Confidence</th><th>Method</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>`;
  sec.classList.remove('hidden');
}

// ────────────────────────────────────────────────────────────────────────────
// ── Page: VERIFY ─────────────────────────────────────────────────────────────
// ────────────────────────────────────────────────────────────────────────────
function initVerify() {
  let file1 = null, file2 = null;

  initDropZone('verifyZone1', 'verifyPreview1', 'verifyFile1Name', f => { file1 = f; });
  initDropZone('verifyZone2', 'verifyPreview2', 'verifyFile2Name', f => { file2 = f; });

  document.getElementById('verifyBtn')?.addEventListener('click', async () => {
    if (!file1 || !file2) { toast('Please upload both fingerprint images.', 'error'); return; }
    const btn = document.getElementById('verifyBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Comparing…';
    clearAlert('verifyAlert');
    showLoading('verifyResultSection', 'Comparing fingerprints…');

    try {
      const result = await API.verifyPersons(file1, file2);
      renderVerifyResult(result);
    } catch (err) {
      showAlert('verifyAlert', err.message, 'danger');
      document.getElementById('verifyResultSection')?.classList.add('hidden');
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg> Verify Match`;
    }
  });
}

function renderMedicalCard(patient) {
  if (!patient) return '';
  const m = patient.medical || {};
  const c = patient.contact || {};
  const rows = [
    ['Blood Type',        m.blood_type],
    ['Conditions',        m.conditions],
    ['Medications',       m.medications],
    ['Allergies',         m.allergies],
    ['Emergency Contact', m.emergency_contacts || c.emergency],
    ['Primary Physician', m.primary_physician],
    ['Phone',             c.phone],
    ['Email',             c.email],
  ].filter(([, v]) => v);

  if (!rows.length && !patient.name) return '';

  return `
    <div class="card" style="margin-top:16px;border-left:4px solid var(--primary)">
      <div class="card-header" style="display:flex;align-items:center;gap:10px">
        <div class="top-match-avatar" style="width:36px;height:36px;font-size:14px">${initials(patient.name)}</div>
        <div>
          <h3 class="card-title" style="margin:0">${patient.name || 'Unknown Patient'}</h3>
          <div style="font-size:12px;color:var(--text-3)">${patient.person_id || ''}</div>
        </div>
        <span class="badge badge-success" style="margin-left:auto">Patient Found</span>
      </div>
      <div class="card-body" style="padding:16px 20px">
        ${rows.length ? `<div class="enroll-detail-grid">
          ${rows.map(([label, val]) => `
            <div class="enroll-detail">
              <div class="enroll-detail-label">${label}</div>
              <div class="enroll-detail-value">${val}</div>
            </div>`).join('')}
        </div>` : '<p style="color:var(--text-3);font-size:13px">No medical record on file.</p>'}
      </div>
    </div>`;
}

function renderVerifyResult(data) {
  const sec = document.getElementById('verifyResultSection');
  if (!sec) return;
  const match = data.match;
  const conf = data.confidence ?? 0;
  const method = data.method || '—';
  sec.innerHTML = `
    <div class="result-banner ${match ? 'match' : 'no-match'}">
      <div class="result-icon">${match ? '✅' : '❌'}</div>
      <div class="result-verdict ${match ? 'match' : 'no-match'}">${match ? 'MATCH' : 'NO MATCH'}</div>
      <div class="result-confidence">Confidence: <strong>${conf.toFixed(1)}%</strong></div>
      <div class="result-method">Algorithm: ${method.toUpperCase()}</div>
      <div style="width:100%;max-width:280px;margin-top:8px">
        <div class="progress-wrap" style="height:10px">
          <div class="progress-bar ${confidenceColor(conf)}" style="width:${conf}%"></div>
        </div>
      </div>
    </div>
    ${match ? renderMedicalCard(data.patient) : ''}`;
  sec.classList.remove('hidden');
}

// ────────────────────────────────────────────────────────────────────────────
// ── Page: GALLERY ────────────────────────────────────────────────────────────
// ────────────────────────────────────────────────────────────────────────────
let galleryPersons = [];
let galleryPage = 1;
const GALLERY_PER_PAGE = 20;
let gallerySearchTimeout = null;

async function initGallery() {
  await loadGallery();

  document.getElementById('galleryRefreshBtn')?.addEventListener('click', loadGallery);
  document.getElementById('gallerySearchInput')?.addEventListener('input', e => {
    clearTimeout(gallerySearchTimeout);
    const q = e.target.value.trim();
    gallerySearchTimeout = setTimeout(() => {
      if (q.length >= 2) searchGallery(q);
      else if (q.length === 0) loadGallery();
    }, 350);
  });
}

async function loadGallery() {
  showLoading('galleryGrid', 'Loading gallery…');
  try {
    const data = await API.getEnrolled();
    galleryPersons = data.persons || [];
    galleryPage = 1;
    renderGallery();
  } catch (err) {
    document.getElementById('galleryGrid').innerHTML = emptyState('Could not load gallery', err.message);
  }
}

async function searchGallery(query) {
  showLoading('galleryGrid', 'Searching…');
  try {
    const data = await API.searchByName(query);
    galleryPersons = data.results || [];
    galleryPage = 1;
    renderGallery();
  } catch (err) {
    document.getElementById('galleryGrid').innerHTML = emptyState('Search failed', err.message);
  }
}

function renderGallery() {
  const grid = document.getElementById('galleryGrid');
  const countEl = document.getElementById('galleryCount');
  if (!grid) return;

  const total = galleryPersons.length;
  if (countEl) countEl.textContent = `${total} person${total !== 1 ? 's' : ''}`;

  if (!total) {
    grid.innerHTML = emptyState('No persons enrolled', 'Use the Enroll page to add fingerprints.');
    renderPagination('galleryPagination', 0, 0);
    return;
  }

  const start = (galleryPage - 1) * GALLERY_PER_PAGE;
  const page = galleryPersons.slice(start, start + GALLERY_PER_PAGE);
  const totalPages = Math.ceil(total / GALLERY_PER_PAGE);

  grid.innerHTML = page.map(p => `
    <div class="person-card">
      <div class="person-avatar">${initials(p.name)}</div>
      <div class="person-name">${p.name || 'Unknown'}</div>
      <div class="person-id">${p.person_id || '—'}</div>
      <div class="person-meta">${p.template_count ?? 0} template${p.template_count !== 1 ? 's' : ''}</div>
      <div class="person-meta" style="font-size:11px;color:var(--text-3)">${fmtDate(p.enrolled_at)}</div>
      <div class="person-actions">
        <button class="btn btn-danger btn-sm" onclick="confirmDelete('${p.person_id}','${(p.name||'').replace(/'/g,"\\'")}')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
          Delete
        </button>
      </div>
    </div>`).join('');

  renderPagination('galleryPagination', galleryPage, totalPages);
}

function confirmDelete(personId, name) {
  showModal({
    title: 'Delete Person',
    body: `Are you sure you want to delete <strong>${name}</strong> (${personId})?<br><br>This will permanently remove all their templates.`,
    confirmLabel: 'Delete',
    confirmClass: 'btn-danger',
    onConfirm: async () => {
      try {
        await API.deletePerson(personId);
        toast(`Deleted ${name}`, 'success');
        await loadGallery();
      } catch (err) {
        toast(err.message, 'error');
      }
    },
  });
}

function renderPagination(containerId, currentPage, totalPages) {
  const el = document.getElementById(containerId);
  if (!el || totalPages <= 1) { if (el) el.innerHTML = ''; return; }

  let html = `<button class="page-btn" onclick="changePage(${currentPage - 1})" ${currentPage === 1 ? 'disabled' : ''}>‹</button>`;
  for (let i = 1; i <= totalPages; i++) {
    if (totalPages > 7 && Math.abs(i - currentPage) > 2 && i !== 1 && i !== totalPages) {
      if (i === 2 || i === totalPages - 1) html += `<span style="color:var(--text-3);padding:0 4px">…</span>`;
      continue;
    }
    html += `<button class="page-btn ${i === currentPage ? 'active' : ''}" onclick="changePage(${i})">${i}</button>`;
  }
  html += `<button class="page-btn" onclick="changePage(${currentPage + 1})" ${currentPage === totalPages ? 'disabled' : ''}>›</button>`;
  el.innerHTML = html;
}

function changePage(p) {
  const totalPages = Math.ceil(galleryPersons.length / GALLERY_PER_PAGE);
  if (p < 1 || p > totalPages) return;
  galleryPage = p;
  renderGallery();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ────────────────────────────────────────────────────────────────────────────
// ── Page: HISTORY ────────────────────────────────────────────────────────────
// ────────────────────────────────────────────────────────────────────────────
let historyFilter = '';
let historyAutoRefresh = false;
let historyInterval = null;
let historyLog = [];

async function initHistory() {
  await loadHistory();

  document.querySelectorAll('.filter-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      historyFilter = btn.dataset.filter;
      loadHistory();
    });
  });

  document.getElementById('historyAutoRefresh')?.addEventListener('change', e => {
    historyAutoRefresh = e.target.checked;
    clearInterval(historyInterval);
    if (historyAutoRefresh) {
      historyInterval = setInterval(loadHistory, 10000);
    }
  });

  document.getElementById('exportCsvBtn')?.addEventListener('click', exportHistoryCsv);
}

async function loadHistory() {
  showLoading('historyTableBody', 'Loading history…', 6);
  try {
    const data = await API.getHistory(historyFilter || null);
    historyLog = data.log || [];
    renderHistoryFull();
  } catch (err) {
    document.getElementById('historyTableBody').innerHTML =
      `<tr><td colspan="6" style="text-align:center;color:var(--danger);padding:24px">${err.message}</td></tr>`;
  }
}

function renderHistoryFull() {
  const tbody = document.getElementById('historyTableBody');
  if (!tbody) return;

  const countEl = document.getElementById('historyCount');
  if (countEl) countEl.textContent = `${historyLog.length} events`;

  if (!historyLog.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-3);padding:32px">No events found</td></tr>`;
    return;
  }

  tbody.innerHTML = historyLog.map(row => {
    const action = row.action || '—';
    const result = row.result || '—';
    const isSuccess = ['found', 'match', 'enrolled', 'ok'].some(s => result.includes(s));
    const isFail = ['no_match', 'fail', 'error', 'not_found'].some(s => result.includes(s));
    const rowClass = isSuccess ? 'row-success' : isFail ? 'row-danger' : '';
    const badgeCls = isSuccess ? 'badge-success' : isFail ? 'badge-danger' : 'badge-default';
    const conf = row.confidence != null ? `${row.confidence.toFixed(1)}%` : '—';
    return `<tr class="${rowClass}">
      <td style="white-space:nowrap;font-size:12px">${fmtDate(row.timestamp)}</td>
      <td><span class="badge badge-info history-action">${action}</span></td>
      <td><span class="badge ${badgeCls}">${result}</span></td>
      <td>${conf}</td>
      <td class="td-mono" style="font-size:12px">${row.subject_id || row.person_id || '—'}</td>
      <td style="font-size:11.5px;color:var(--text-3)">${row.method || '—'}</td>
    </tr>`;
  }).join('');
}

function exportHistoryCsv() {
  if (!historyLog.length) { toast('No history to export.', 'error'); return; }
  const headers = ['Timestamp', 'Action', 'Result', 'Confidence', 'Subject', 'Method'];
  const rows = historyLog.map(r => [
    r.timestamp || '', r.action || '', r.result || '',
    r.confidence != null ? r.confidence.toFixed(2) : '',
    r.subject_id || r.person_id || '', r.method || '',
  ]);
  const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `fingerscan-history-${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast('History exported.', 'success');
}

// ────────────────────────────────────────────────────────────────────────────
// ── Page: QUALITY ────────────────────────────────────────────────────────────
// ────────────────────────────────────────────────────────────────────────────
function initQuality() {
  let selectedFile = null;

  initDropZone('qualityDropZone', 'qualityPreview', 'qualityFilename', file => {
    selectedFile = file;
    document.getElementById('qualityResultSection')?.classList.add('hidden');
    document.getElementById('qualityAssessBtn').disabled = false;
  });

  document.getElementById('qualityAssessBtn')?.addEventListener('click', async () => {
    if (!selectedFile) { toast('Please select a fingerprint image.', 'error'); return; }
    const btn = document.getElementById('qualityAssessBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Assessing…';
    clearAlert('qualityAlert');

    try {
      const q = await API.assessQuality(selectedFile);
      renderQualityResult(q);
    } catch (err) {
      showAlert('qualityAlert', err.message, 'danger');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '🔍 Assess Quality';
    }
  });
}

function renderQualityResult(q) {
  const sec = document.getElementById('qualityResultSection');
  if (!sec) return;
  const score = q.quality_score ?? 0;
  const cls = score >= 60 ? 'good' : score >= 30 ? 'medium' : 'poor';
  const pass = q.passes_threshold;

  const colMap = { good: 'var(--success)', medium: 'var(--warning)', poor: 'var(--danger)' };

  sec.innerHTML = `
    <div style="text-align:center;margin-bottom:24px">
      <div class="score-ring ${cls}">
        <div class="score-num">${score.toFixed(0)}</div>
        <div class="score-unit">/ 100</div>
      </div>
      <span class="badge ${pass ? 'badge-success' : 'badge-danger'}" style="font-size:13px;padding:5px 14px">
        ${pass ? '✓ PASS' : '✗ FAIL'}
      </span>
      <p style="margin-top:10px;color:var(--text-2);font-size:13px">
        ${pass ? 'This image meets the minimum quality threshold for enrollment.'
                : 'This image does not meet the quality threshold. Use a clearer scan.'}
      </p>
    </div>
    <div class="quality-breakdown">
      ${qualityRow('Contrast',      q.contrast ?? 0,                   100)}
      ${qualityRow('Entropy',       (q.entropy ?? 0) * 100,            100)}
      ${qualityRow('Ridge Density', (q.ridge_density ?? 0) * 100,      100)}
      ${qualityRow('Overall Score', score,                              100)}
    </div>`;
  sec.classList.remove('hidden');
}

// ────────────────────────────────────────────────────────────────────────────
// ── Shared utilities ─────────────────────────────────────────────────────────
// ────────────────────────────────────────────────────────────────────────────

function showAlert(containerId, msg, type = 'danger') {
  const el = document.getElementById(containerId);
  if (!el) return;
  const icon = type === 'danger' ? ICONS.x : type === 'success' ? ICONS.check : ICONS.info;
  el.innerHTML = `<div class="alert alert-${type}">${icon}<div>${msg}</div></div>`;
}

function clearAlert(containerId) {
  const el = document.getElementById(containerId);
  if (el) el.innerHTML = '';
}

function showLoading(sectionId, text = 'Loading…', colspan = 1) {
  const el = document.getElementById(sectionId);
  if (!el) return;
  if (el.tagName === 'TBODY') {
    el.innerHTML = `<tr><td colspan="${colspan}" style="padding:40px;text-align:center"><div class="loading-state" style="padding:0"><div class="spinner"></div><span>${text}</span></div></td></tr>`;
  } else {
    el.innerHTML = `<div class="loading-state"><div class="spinner spinner-lg"></div><span>${text}</span></div>`;
    el.classList.remove('hidden');
  }
}

function emptyState(title, desc) {
  return `<div class="empty-state" style="grid-column:1/-1">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
    <h3>${title}</h3><p>${desc}</p></div>`;
}

// ── Boot ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const page = document.body.dataset.page;

  // Pages that don't require auth
  if (page === 'login') return;

  // Auth gate
  if (!API.requireAuth()) return;

  // Shell (sidebar + topbar)
  initShell();

  // Page-specific init
  const inits = {
    dashboard: initDashboard,
    enroll:    initEnroll,
    identify:  initIdentify,
    verify:    initVerify,
    gallery:   initGallery,
    history:   initHistory,
    quality:   initQuality,
  };

  inits[page]?.();
});
