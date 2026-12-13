// NZ Virtual Numbers - Main Application Logic
import {
  auth, db,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  ref, set, get, push, onValue, update
} from './firebase-config.js';

const API_BASE = '/api/proxy';
const STORAGE_UNLOCK = 'nz_tool_unlocked';

function $(sel, ctx = document) { return ctx.querySelector(sel); }
function $$(sel, ctx = document) { return [...ctx.querySelectorAll(sel)]; }

function toast(msg, type = 'success') {
  const box = $('#toast-container') || createToastContainer();
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function createToastContainer() {
  const c = document.createElement('div');
  c.id = 'toast-container';
  c.className = 'toast-container';
  document.body.appendChild(c);
  return c;
}

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(() => toast('Copied!')).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    toast('Copied!');
  } catch {
    toast('Copy failed', 'error');
  }
  ta.remove();
}

async function getClientIp() {
  try {
    const r = await fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'ip_check' })
    });
    if (!r.ok) return 'unknown';
    const d = await r.json();
    return d.ip || 'unknown';
  } catch {
    return 'unknown';
  }
}

function isUnlocked() {
  return localStorage.getItem(STORAGE_UNLOCK) === '1';
}

function unlockTool() {
  localStorage.setItem(STORAGE_UNLOCK, '1');
  const gate = $('#gate-screen');
  const appRoot = $('#app-root');
  if (gate) gate.style.display = 'none';
  if (appRoot) appRoot.style.display = 'block';
  const page = document.body.dataset.page;
  if (page === 'home' || page === 'dashboard') {
    initDashboard();
  }
}

function initGate() {
  const gate = $('#gate-screen');
  const appRoot = $('#app-root');
  if (!gate) return true;

  if (isUnlocked()) {
    gate.style.display = 'none';
    if (appRoot) appRoot.style.display = 'block';
    return true;
  }

  gate.style.display = 'flex';
  if (appRoot) appRoot.style.display = 'none';

  const verifyBtn = $('#verify-unlock-btn');
  if (verifyBtn && !verifyBtn.dataset.bound) {
    verifyBtn.dataset.bound = '1';
    verifyBtn.addEventListener('click', () => unlockTool());
  }
  return false;
}

async function apiCall(action, params = {}) {
  try {
    const qs = new URLSearchParams({ action, ...params });
    const url = `${API_BASE}?${qs.toString()}`;
    const res = await fetch(url, { method: 'GET', headers: { 'Accept': 'application/json' } });
    const json = await res.json();
    if (!res.ok || !json.success) {
      return { success: false, data: [], error: json.error || `HTTP ${res.status}` };
    }
    return { success: true, data: json.data || [], pagination: json.pagination };
  } catch (err) {
    return { success: false, data: [], error: err.message || 'Network error' };
  }
}

let currentUser = null;
const recordedOtpKeys = new Set();

function initAuth() {
  onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    updateNavAuth(user);
    if (user) {
      await ensureUserProfile(user);
      logVisitor(user);
    } else {
      logVisitor(null);
    }
    if (typeof window.onAuthReady === 'function') {
      window.onAuthReady(user);
    }
  });
}

async function ensureUserProfile(user) {
  try {
    const userRef = ref(db, `users/${user.uid}`);
    const snap = await get(userRef);
    const ip = await getClientIp();
    if (!snap.exists()) {
      await set(userRef, {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'User'),
        createdAt: Date.now(),
        lastLogin: Date.now(),
        ip,
        numbersUsed: 0,
        otpCount: 0
      });
    } else {
      await update(userRef, { lastLogin: Date.now(), ip });
    }
  } catch (e) { /* ignore */ }
}

async function logVisitor(user) {
  try {
    const ip = await getClientIp();
    const visRef = push(ref(db, 'visitors'));
    await set(visRef, {
      ip,
      uid: user ? user.uid : null,
      email: user ? user.email : null,
      path: location.pathname,
      ua: navigator.userAgent.slice(0, 200),
      ts: Date.now()
    });
  } catch (e) { /* ignore */ }
}

function updateNavAuth(user) {
  const loginBtn = $('#nav-login');
  const logoutBtn = $('#nav-logout');
  const profileLink = $('#nav-profile');
  const userLabel = $('#nav-user-label');
  if (loginBtn) loginBtn.style.display = user ? 'none' : 'inline-flex';
  if (logoutBtn) logoutBtn.style.display = user ? 'inline-flex' : 'none';
  if (profileLink) profileLink.style.display = user ? 'inline-flex' : 'none';
  if (userLabel) {
    userLabel.textContent = user ? (user.displayName || user.email) : '';
    userLabel.style.display = user ? 'inline' : 'none';
  }
}

async function handleRegister(email, password, name) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (name) await updateProfile(cred.user, { displayName: name });
  return cred.user;
}

async function handleLogin(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

async function handleLogout() {
  await signOut(auth);
  toast('Logged out');
  location.href = '/';
}

async function recordNumberUse(user, number, service, country) {
  if (!user) return;
  try {
    const histRef = push(ref(db, `users/${user.uid}/history`));
    await set(histRef, { number, service, country, ts: Date.now() });
    const userRef = ref(db, `users/${user.uid}`);
    const snap = await get(userRef);
    const prev = snap.exists() ? (snap.val().numbersUsed || 0) : 0;
    await update(userRef, { numbersUsed: prev + 1 });
    const logRef = push(ref(db, 'numberLogs'));
    await set(logRef, {
      uid: user.uid,
      email: user.email,
      number,
      service,
      country,
      ts: Date.now()
    });
  } catch (e) { /* ignore */ }
}

async function recordOtpView(user, number, otp, service) {
  if (!user || !otp) return;
  const dedupeKey = `${user.uid}_${number}_${otp}_${service || ''}`;
  if (recordedOtpKeys.has(dedupeKey)) return;
  recordedOtpKeys.add(dedupeKey);

  try {
    const otpRef = push(ref(db, `users/${user.uid}/otps`));
    await set(otpRef, { number, otp, service: service || '', ts: Date.now() });
    const userRef = ref(db, `users/${user.uid}`);
    const snap = await get(userRef);
    const prev = snap.exists() ? (snap.val().otpCount || 0) : 0;
    await update(userRef, { otpCount: prev + 1 });
  } catch (e) { /* ignore */ }
}

// ---------- Dashboard ----------
let selectedNumber = null;
let otpPollTimer = null;
let livePollTimer = null;
let allNumbersCache = [];
let dashboardInitialized = false;

async function loadServices() {
  const sel = $('#service-select');
  if (!sel) return;
  sel.innerHTML = '<option value="">Loading...</option>';
  const res = await apiCall('getServices');
  sel.innerHTML = '<option value="all">All Services</option>';
  if (res.success && Array.isArray(res.data) && res.data.length) {
    res.data.forEach((s) => {
      const name = s.name || s.id || s;
      const id = s.id || name;
      if (String(id).toLowerCase() === 'all') return;
      const o = document.createElement('option');
      o.value = id;
      o.textContent = name;
      sel.appendChild(o);
    });
  } else {
    ['WhatsApp', 'Telegram', 'Google', 'Facebook', 'Instagram', 'Twitter', 'TikTok', 'Microsoft', 'Apple', 'Amazon', 'Discord', 'Uber', 'PayPal'].forEach((s) => {
      const o = document.createElement('option');
      o.value = s.toLowerCase();
      o.textContent = s;
      sel.appendChild(o);
    });
  }
}

async function loadCountries() {
  const sel = $('#country-select');
  if (!sel) return;
  sel.innerHTML = '<option value="">Loading ranges...</option>';
  const res = await apiCall('getCountries');
  sel.innerHTML = '<option value="">All Ranges / Countries</option>';
  if (res.success && Array.isArray(res.data) && res.data.length) {
    res.data.forEach((c) => {
      const name = c.name || c.id || c;
      const o = document.createElement('option');
      o.value = name;
      o.textContent = c.count ? `${name} (${c.count})` : name;
      sel.appendChild(o);
    });
  } else {
    sel.innerHTML = '<option value="">All numbers</option>';
  }
}

async function loadNumbers(service, country) {
  const list = $('#number-list');
  if (!list) return;
  list.innerHTML = '<div class="spinner"></div>';

  const params = { per_page: '100' };
  if (country) params.country = country;

  const res = await apiCall('getNumbers', params);
  list.innerHTML = '';

  if (!res.success || !res.data || !res.data.length) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="icon">📭</div>
        <p>No numbers available${country ? ' for this range' : ''}.</p>
        <p style="font-size:0.85rem;margin-top:8px">Try another range or check your IVASMS panel.</p>
      </div>`;
    return;
  }

  allNumbersCache = res.data;
  let rows = res.data;

  if (country) {
    const f = country.toLowerCase();
    rows = rows.filter((n) => (n.range_name || '').toLowerCase().includes(f));
  }

  if (!rows.length) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="icon">📭</div>
        <p>No numbers for this country/range.</p>
        <p style="font-size:0.85rem;margin-top:8px">Try other countries.</p>
      </div>`;
    return;
  }

  rows.forEach((n) => {
    const num = n.number;
    const range = n.range_name || '';
    const el = document.createElement('div');
    el.className = 'number-item';
    el.innerHTML = `
      <div>
        <div class="num">${escapeHtml(String(num))}</div>
        <div class="meta">${escapeHtml(String(range))}</div>
      </div>
      <button class="copy-btn" type="button">Copy</button>
    `;
    el.querySelector('.copy-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      copyText(String(num));
    });
    el.addEventListener('click', () => {
      $$('.number-item').forEach((x) => x.classList.remove('active'));
      el.classList.add('active');
      selectedNumber = String(num);
      const svc = ($('#service-select') && $('#service-select').value) || 'all';
      startOtpPoll(selectedNumber, svc);
      if (currentUser) {
        recordNumberUse(currentUser, selectedNumber, svc, range);
      }
    });
    list.appendChild(el);
  });
}

function extractOtp(text) {
  if (!text) return null;
  const m = String(text).match(/\b(\d{4,8})\b/);
  return m ? m[1] : null;
}

function formatTime(t) {
  if (!t) return '';
  try {
    return new Date(t).toLocaleString();
  } catch {
    return String(t);
  }
}

function escapeHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function renderOtpItems(messages, container, trackUser) {
  if (!container) return;
  if (!messages || !messages.length) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="icon">💬</div>
        <p>Waiting for OTP / SMS...</p>
        <p style="font-size:0.85rem;margin-top:8px">Select a number — new messages appear here live.</p>
      </div>`;
    return;
  }

  container.innerHTML = '';
  messages.forEach((m) => {
    const text = m.text || m.message || '';
    const code = extractOtp(text);
    const num = m.number || selectedNumber || '';
    const src = m.source || m.service || '';
    const time = m.received_at || m.time || '';
    const el = document.createElement('div');
    el.className = 'otp-item';
    el.innerHTML = `
      <div class="otp-meta">
        <span>📱 ${escapeHtml(String(num))}</span>
        ${src ? `<span>🏷️ ${escapeHtml(String(src))}</span>` : ''}
        <span>🕒 ${escapeHtml(formatTime(time))}</span>
      </div>
      ${code ? `<div class="otp-code">${escapeHtml(code)}</div>` : ''}
      <div class="otp-msg">${escapeHtml(text)}</div>
    `;
    if (code) {
      el.style.cursor = 'pointer';
      el.title = 'Click to copy OTP';
      el.addEventListener('click', () => copyText(code));
      if (trackUser && currentUser) {
        recordOtpView(currentUser, num, code, src);
      }
    }
    container.appendChild(el);
  });
}

function startOtpPoll(number, service) {
  stopOtpPoll();
  const box = $('#otp-list');
  if (box) box.innerHTML = '<div class="spinner"></div>';

  const poll = async () => {
    const params = { number };
    if (service && service !== 'all') params.service = service;
    const res = await apiCall('getOtps', params);
    if (res.success) {
      renderOtpItems(Array.isArray(res.data) ? res.data : [], box, true);
    } else if (box && !box.querySelector('.otp-item')) {
      box.innerHTML = `
        <div class="empty-state">
          <div class="icon">💬</div>
          <p>${escapeHtml(res.error || 'No messages yet')}</p>
        </div>`;
    }
  };
  poll();
  otpPollTimer = setInterval(poll, 8000);
}

function stopOtpPoll() {
  if (otpPollTimer) {
    clearInterval(otpPollTimer);
    otpPollTimer = null;
  }
}

function startLiveOtpFeed() {
  stopLiveOtpFeed();
  const box = $('#live-otp-list');
  if (!box) return;

  const poll = async () => {
    const res = await apiCall('getLiveOtps');
    if (res.success) {
      const rows = Array.isArray(res.data) ? res.data.slice(0, 30) : [];
      renderOtpItems(rows, box, false);
    }
  };
  poll();
  livePollTimer = setInterval(poll, 10000);
}

function stopLiveOtpFeed() {
  if (livePollTimer) {
    clearInterval(livePollTimer);
    livePollTimer = null;
  }
}

function initDashboard() {
  if (dashboardInitialized) return;
  const serviceSel = $('#service-select');
  const countrySel = $('#country-select');
  if (!serviceSel || !countrySel) return;

  dashboardInitialized = true;
  loadServices();
  loadCountries();
  loadNumbers('all', '');

  serviceSel.addEventListener('change', () => {
    const s = serviceSel.value;
    const c = countrySel.value;
    if (selectedNumber) startOtpPoll(selectedNumber, s);
    loadNumbers(s, c);
  });

  countrySel.addEventListener('change', () => {
    const s = serviceSel.value;
    const c = countrySel.value;
    loadNumbers(s, c);
  });

  startLiveOtpFeed();
}

async function loadProfile(user) {
  if (!user) {
    location.href = '/login.html';
    return;
  }
  const nameEl = $('#profile-name');
  const emailEl = $('#profile-email');
  const statsNums = $('#stat-numbers');
  const statsOtps = $('#stat-otps');
  const histBody = $('#history-body');
  const otpBody = $('#otp-history-body');

  if (nameEl) nameEl.textContent = user.displayName || (user.email ? user.email.split('@')[0] : 'User');
  if (emailEl) emailEl.textContent = user.email || '';

  try {
    const userRef = ref(db, `users/${user.uid}`);
    const snap = await get(userRef);
    if (snap.exists()) {
      const d = snap.val();
      if (statsNums) statsNums.textContent = d.numbersUsed || 0;
      if (statsOtps) statsOtps.textContent = d.otpCount || 0;
    }
  } catch (e) { /* ignore */ }

  const histRef = ref(db, `users/${user.uid}/history`);
  onValue(histRef, (s) => {
    if (!histBody) return;
    histBody.innerHTML = '';
    if (!s.exists()) {
      histBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-muted)">No numbers used yet</td></tr>';
      return;
    }
    const rows = [];
    s.forEach((c) => rows.push({ id: c.key, ...c.val() }));
    rows.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    rows.slice(0, 50).forEach((r) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(r.number || '')}</td>
        <td>${escapeHtml(r.service || '')}</td>
        <td>${escapeHtml(r.country || '')}</td>
        <td>${r.ts ? new Date(r.ts).toLocaleString() : ''}</td>`;
      histBody.appendChild(tr);
    });
  });

  const otpRef = ref(db, `users/${user.uid}/otps`);
  onValue(otpRef, (s) => {
    if (!otpBody) return;
    otpBody.innerHTML = '';
    if (!s.exists()) {
      otpBody.innerHTML = '<tr><td colspan="3" style="text-align:center;color:var(--text-muted)">No OTPs yet</td></tr>';
      return;
    }
    const rows = [];
    s.forEach((c) => rows.push({ id: c.key, ...c.val() }));
    rows.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    rows.slice(0, 50).forEach((r) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(r.number || '')}</td>
        <td><strong style="color:var(--primary)">${escapeHtml(r.otp || '')}</strong></td>
        <td>${r.ts ? new Date(r.ts).toLocaleString() : ''}</td>`;
      otpBody.appendChild(tr);
    });
  });
}

function initAuthPage() {
  const loginForm = $('#login-form');
  const registerForm = $('#register-form');
  const tabs = $$('.auth-tab');
  const errBox = $('#auth-error');

  tabs.forEach((t) => {
    t.addEventListener('click', () => {
      tabs.forEach((x) => x.classList.remove('active'));
      t.classList.add('active');
      const target = t.dataset.target;
      if (loginForm) loginForm.style.display = target === 'login' ? 'block' : 'none';
      if (registerForm) registerForm.style.display = target === 'register' ? 'block' : 'none';
      if (errBox) { errBox.classList.remove('show'); errBox.textContent = ''; }
    });
  });

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await handleLogin($('#login-email').value.trim(), $('#login-password').value);
        toast('Welcome back!');
        location.href = '/';
      } catch (err) {
        showAuthError(err.message);
      }
    });
  }

  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pass = $('#reg-password').value;
      if (pass.length < 6) {
        showAuthError('Password must be at least 6 characters');
        return;
      }
      try {
        await handleRegister($('#reg-email').value.trim(), pass, $('#reg-name').value.trim());
        toast('Account created!');
        location.href = '/';
      } catch (err) {
        showAuthError(err.message);
      }
    });
  }
}

function showAuthError(msg) {
  const errBox = $('#auth-error');
  if (!errBox) return;
  errBox.textContent = String(msg).replace('Firebase:', '').replace('auth/', '').replace(/-/g, ' ');
  errBox.classList.add('show');
}

function initNav() {
  const toggle = $('#menu-toggle');
  const links = $('#nav-links');
  if (toggle && links) {
    toggle.addEventListener('click', () => links.classList.toggle('open'));
  }
  const logoutBtn = $('#nav-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
      e.preventDefault();
      handleLogout();
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const unlocked = initGate();
  initNav();
  initAuth();

  const page = document.body.dataset.page;
  if (page === 'home' || page === 'dashboard') {
    if (unlocked) initDashboard();
  }
  if (page === 'auth') initAuthPage();
  if (page === 'profile') {
    window.onAuthReady = (user) => loadProfile(user);
  }
});

export { apiCall, toast, copyText, isUnlocked };
