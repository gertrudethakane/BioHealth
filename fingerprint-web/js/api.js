/**
 * api.js — Centralized API module for FingerScan Web
 * All fetch() calls to the Flask backend go through here.
 */

const API_BASE = 'http://localhost:5000';
const API_KEY_STORAGE = 'fp_api_key';

// ── Auth helpers ────────────────────────────────────────────────────────────

function getApiKey() {
  return localStorage.getItem(API_KEY_STORAGE) || '';
}

function setApiKey(key) {
  localStorage.setItem(API_KEY_STORAGE, key);
}

function clearApiKey() {
  localStorage.removeItem(API_KEY_STORAGE);
}

function isLoggedIn() {
  return !!getApiKey();
}

function requireAuth() {
  if (!isLoggedIn()) {
    window.location.href = 'login.html';
    return false;
  }
  return true;
}

// ── Core fetch wrappers ─────────────────────────────────────────────────────

async function apiGet(endpoint) {
  const key = getApiKey();
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: 'GET',
      headers: {
        ...(key ? { 'X-API-Key': key } : {}),
      },
    });
    if (res.status === 401) {
      clearApiKey();
      window.location.href = 'login.html';
      throw new Error('Unauthorized — please log in again.');
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.message || `Server error ${res.status}`);
    return data;
  } catch (err) {
    if (err.name === 'TypeError' || err.message.includes('fetch')) {
      throw new Error('Cannot reach the server. Is Flask running on port 5000?');
    }
    throw err;
  }
}

async function apiPost(endpoint, formData) {
  const key = getApiKey();
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      headers: {
        ...(key ? { 'X-API-Key': key } : {}),
      },
      body: formData,
    });
    if (res.status === 401) {
      clearApiKey();
      window.location.href = 'login.html';
      throw new Error('Unauthorized — please log in again.');
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.message || `Server error ${res.status}`);
    return data;
  } catch (err) {
    if (err.name === 'TypeError' || err.message.includes('fetch')) {
      throw new Error('Cannot reach the server. Is Flask running on port 5000?');
    }
    throw err;
  }
}

async function apiDelete(endpoint) {
  const key = getApiKey();
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: 'DELETE',
      headers: {
        ...(key ? { 'X-API-Key': key } : {}),
      },
    });
    if (res.status === 401) {
      clearApiKey();
      window.location.href = 'login.html';
      throw new Error('Unauthorized — please log in again.');
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.message || `Server error ${res.status}`);
    return data;
  } catch (err) {
    if (err.name === 'TypeError' || err.message.includes('fetch')) {
      throw new Error('Cannot reach the server. Is Flask running on port 5000?');
    }
    throw err;
  }
}

// ── Endpoint functions ──────────────────────────────────────────────────────

/**
 * GET /api/health
 * @returns {{ status: string, models_loaded: boolean, enrolled_count: number }}
 */
async function checkHealth() {
  return apiGet('/api/health');
}

/**
 * GET /api/enrolled
 * @returns {{ persons: Array<{person_id, name, enrolled_at, template_count}> }}
 */
async function getEnrolled() {
  return apiGet('/api/enrolled');
}

/**
 * GET /api/metrics
 * @returns {{ verification: {eer, accuracy}, identification: {rank1_accuracy} }}
 */
async function getMetrics() {
  return apiGet('/api/metrics');
}

/**
 * GET /api/history[?action=<filter>]
 * @param {string|null} action — 'enroll'|'identify'|'verify'|null for all
 * @returns {{ log: Array<{action, result, confidence, timestamp, ...}> }}
 */
async function getHistory(action) {
  const qs = action ? `?action=${encodeURIComponent(action)}` : '';
  return apiGet(`/api/history${qs}`);
}

/**
 * GET /api/search?name=<query>
 * @param {string} name
 * @returns {{ results: Array<{person_id, name}> }}
 */
async function searchByName(name) {
  return apiGet(`/api/search?name=${encodeURIComponent(name)}`);
}

/**
 * POST /api/enroll
 * @param {{ name, phone?, email?, personId?, imageFile }} params
 */
async function enrollPerson({ name, phone, email, personId, imageFile }) {
  const fd = new FormData();
  fd.append('image', imageFile);
  fd.append('name', name);
  if (phone) fd.append('phone', phone);
  if (email) fd.append('email', email);
  if (personId) fd.append('person_id', personId);
  return apiPost('/api/enroll', fd);
}

/**
 * POST /api/identify
 * @param {File} imageFile
 */
async function identifyPerson(imageFile) {
  const fd = new FormData();
  fd.append('image', imageFile);
  return apiPost('/api/identify', fd);
}

/**
 * POST /api/verify
 * @param {File} image1
 * @param {File} image2
 */
async function verifyPersons(image1, image2) {
  const fd = new FormData();
  fd.append('image1', image1);
  fd.append('image2', image2);
  return apiPost('/api/verify', fd);
}

/**
 * POST /api/quality/assess
 * @param {File} imageFile
 * @returns {{ quality_score, passes_threshold, contrast, entropy, ridge_density }}
 */
async function assessQuality(imageFile) {
  const fd = new FormData();
  fd.append('image', imageFile);
  return apiPost('/api/quality/assess', fd);
}

/**
 * DELETE /api/enrolled/<personId>
 * @param {string} personId
 */
async function deletePerson(personId) {
  return apiDelete(`/api/enrolled/${encodeURIComponent(personId)}`);
}

/**
 * Validate an API key by calling /api/health with it.
 * Returns true if the server responds with status:"ok", false otherwise.
 */
async function validateApiKey(key) {
  try {
    const res = await fetch(`${API_BASE}/api/health`, {
      headers: { 'X-API-Key': key },
    });
    if (res.status === 401) return false;
    const data = await res.json();
    return data.status === 'ok';
  } catch {
    return false;
  }
}

// Export as global object
window.API = {
  getApiKey, setApiKey, clearApiKey, isLoggedIn, requireAuth,
  checkHealth, getEnrolled, getMetrics, getHistory, searchByName,
  enrollPerson, identifyPerson, verifyPersons, assessQuality, deletePerson,
  validateApiKey,
};
