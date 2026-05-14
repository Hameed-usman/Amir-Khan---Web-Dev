/**
 * api.js — Global API helper with JWT handling.
 * Included in every HTML page.
 */

const API_BASE = '/api';

/**
 * Get the stored JWT token.
 */
function getToken() {
  return localStorage.getItem('scp_token');
}

/**
 * Get the stored user object.
 */
function getUser() {
  const raw = localStorage.getItem('scp_user');
  return raw ? JSON.parse(raw) : null;
}

/**
 * Save auth data after login.
 */
function saveAuth(token, user) {
  localStorage.setItem('scp_token', token);
  localStorage.setItem('scp_user', JSON.stringify(user));
}

/**
 * Clear auth data and redirect to login.
 */
function logout() {
  localStorage.removeItem('scp_token');
  localStorage.removeItem('scp_user');
  window.location.href = '/index.html';
}

/**
 * Check if user is authenticated. Redirect to login if not.
 * Optionally check for a required role.
 */
function requireAuth(requiredRole) {
  const token = getToken();
  const user = getUser();

  if (!token || !user) {
    logout();
    return null;
  }

  // Check token expiry (decode JWT payload)
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    if (payload.exp * 1000 < Date.now()) {
      showToast('Session expired. Please login again.', 'warning');
      logout();
      return null;
    }
  } catch (e) {
    logout();
    return null;
  }

  // Check role
  if (requiredRole && user.role !== requiredRole) {
    window.location.href = user.role === 'admin' ? '/admin/dashboard.html' : '/student/dashboard.html';
    return null;
  }

  return user;
}

/**
 * Authenticated fetch wrapper.
 */
async function apiFetch(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });

    const data = await response.json();

    if (response.status === 401) {
      showToast('Session expired. Redirecting to login...', 'warning');
      setTimeout(() => logout(), 1500);
      return null;
    }

    return data;
  } catch (err) {
    console.error('API Error:', err);
    showToast('Network error. Please try again.', 'error');
    return null;
  }
}

/**
 * Shorthand helpers.
 */
async function apiGet(endpoint) {
  return apiFetch(endpoint, { method: 'GET' });
}

async function apiPost(endpoint, body) {
  return apiFetch(endpoint, { method: 'POST', body: JSON.stringify(body) });
}

async function apiPut(endpoint, body) {
  return apiFetch(endpoint, { method: 'PUT', body: JSON.stringify(body) });
}

async function apiDelete(endpoint) {
  return apiFetch(endpoint, { method: 'DELETE' });
}

async function apiPatch(endpoint, body) {
  return apiFetch(endpoint, { method: 'PATCH', body: JSON.stringify(body) });
}

/**
 * Format a date string for display.
 */
function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

function getCookie(name) {
  return document.cookie.split('; ').reduce((r, v) => {
    const parts = v.split('=');
    return parts[0] === name ? decodeURIComponent(parts[1]) : r;
  }, '');
}

// ─── Global Notification Badge Polling ─────────────────────
let notifBadgeInterval = null;

async function pollNotifications() {
  const token = getCookie('token');
  if (!token) return;

  try {
    const res = await fetch('/api/notifications', {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.data) {
        const unreadCount = data.data.filter(n => !n.is_read).length;
        
        // Update all badges with id="sidebarNotifs" or "notifBadge"
        const sidebarBadge = document.getElementById('sidebarNotifs');
        if (sidebarBadge) {
          sidebarBadge.textContent = unreadCount;
          sidebarBadge.style.display = unreadCount > 0 ? 'inline-flex' : 'none';
        }
        
        const topBadge = document.getElementById('notifBadge');
        if (topBadge) {
          topBadge.textContent = unreadCount;
          topBadge.style.display = unreadCount > 0 ? 'inline-flex' : 'none';
        }
      }
    }
  } catch (err) {
    // silently fail
  }
}

// Start polling if user is logged in
if (getCookie('token')) {
  pollNotifications(); // initial fetch
  notifBadgeInterval = setInterval(pollNotifications, 30000);
}

// Cleanup interval on page unload
window.addEventListener('beforeunload', () => {
  if (notifBadgeInterval) {
    clearInterval(notifBadgeInterval);
  }
});

function timeAgo(dateStr) {
  const now = new Date();
  const date = new Date(dateStr);
  const seconds = Math.floor((now - date) / 1000);

  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} minutes ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)} days ago`;
  return formatDate(dateStr);
}

// ─── Smart Bonus Utility Functions ─────────────────────

function renderSeatBar(available, total) {
  const pct = total > 0 ? ((total - available) / total) * 100 : 0;
  const availPct = 100 - pct;
  let color = 'var(--success)'; // Green >50%
  if (availPct <= 50 && availPct >= 10) color = 'var(--warning)'; // Orange 10-50%
  if (availPct < 10) color = 'var(--danger)'; // Red <10%
  
  return `
    <div class="seat-progress-container" style="width:100%; background:var(--bg-alt); border-radius:4px; height:8px; overflow:hidden; margin-top:8px;">
      <div class="seat-progress-fill" style="width:${pct}%; background:${color}; height:100%; transition:width 0.3s ease;"></div>
    </div>
    <div style="font-size:0.75rem; color:var(--text-muted); margin-top:4px; text-align:right;">
      ${available} / ${total} seats available
    </div>
  `;
}

function showSkeleton(elId, count = 3) {
  const el = document.getElementById(elId);
  if (!el) return;
  
  let html = '';
  for (let i = 0; i < count; i++) {
    html += `
      <div class="skeleton-card" style="padding:20px; border:1px solid var(--border); border-radius:12px; margin-bottom:12px;">
        <div class="skeleton-line" style="width:60%; height:20px; margin-bottom:12px;"></div>
        <div class="skeleton-line" style="width:40%; height:14px; margin-bottom:24px;"></div>
        <div class="skeleton-line" style="width:100%; height:10px; margin-bottom:8px;"></div>
        <div class="skeleton-line" style="width:80%; height:10px;"></div>
      </div>
    `;
  }
  el.innerHTML = html;
}

function hideSkeleton(elId) {
  const el = document.getElementById(elId);
  if (el) el.innerHTML = '';
}

