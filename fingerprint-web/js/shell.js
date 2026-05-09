/**
 * shell.js — Injects the shared sidebar + topbar HTML into every page.
 * Called before app.js boots.
 */
(function () {
  const NAV = [
    { page: 'dashboard', href: 'dashboard.html', label: 'Dashboard',
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>` },
    { page: 'enroll', href: 'enroll.html', label: 'Enroll',
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>` },
    { page: 'identify', href: 'identify.html', label: 'Identify',
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>` },
    { page: 'verify', href: 'verify.html', label: 'Verify',
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>` },
    { page: 'gallery', href: 'gallery.html', label: 'Gallery',
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>` },
    { page: 'history', href: 'history.html', label: 'History',
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>` },
    { page: 'quality', href: 'quality.html', label: 'Quality Check',
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>` },
  ];

  const navHTML = NAV.map(n =>
    `<a href="${n.href}" class="nav-item" data-page="${n.page}" aria-current="false">${n.icon}${n.label}</a>`
  ).join('');

  const PAGE_TITLES = {
    dashboard: 'Dashboard', enroll: 'Enroll Person', identify: 'Identify',
    verify: 'Verify Match', gallery: 'Gallery', history: 'History', quality: 'Quality Check',
  };

  const currentPage = document.body.dataset.page || '';
  const title = PAGE_TITLES[currentPage] || 'FingerScan';

  const shell = `
    <div id="sidebarOverlay" class="sidebar-overlay"></div>
    <aside class="sidebar" id="sidebar" role="navigation" aria-label="Main navigation">
      <div class="sidebar-header">
        <div class="sidebar-brand">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 11a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17m3.839 1.132c.645-2.266.99-4.659.99-7.132A8 8 0 008 4.07M3 15.364c.64-1.319 1-2.8 1-4.364 0-1.457.39-2.823 1.07-4"/>
          </svg>
          <span class="sidebar-brand-name">Finger<span>Scan</span></span>
        </div>
        <button class="sidebar-close-btn" id="sidebarCloseBtn" aria-label="Close menu">✕</button>
      </div>
      <nav class="sidebar-nav">
        <div class="nav-section-label">Main</div>
        ${navHTML}
      </nav>
      <div class="sidebar-footer">
        <button class="btn btn-ghost btn-block" id="logoutBtn" style="justify-content:flex-start;gap:8px">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          Log Out
        </button>
      </div>
    </aside>

    <div class="main-wrapper">
      <div class="offline-banner" id="offlineBanner">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        Flask server is offline — start it with <code style="margin:0 4px;background:rgba(0,0,0,0.3);padding:1px 6px;border-radius:4px">python scripts/server.py</code> and refresh.
      </div>

      <header class="topbar">
        <div class="topbar-left">
          <button class="menu-btn" id="menuBtn" aria-label="Open menu" aria-expanded="false">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
          <h1 class="topbar-title">${title}</h1>
        </div>
        <div class="topbar-right">
          <div class="status-badge">
            <span class="status-dot" id="statusDot"></span>
            <span id="statusText">Checking…</span>
          </div>
          <div class="topbar-divider"></div>
          <div class="enrolled-badge">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
            <strong id="enrolledCount">—</strong>&nbsp;enrolled
          </div>
        </div>
      </header>

      <div class="page-content" id="pageContent">
  `;

  // Insert before first child of body
  document.body.insertAdjacentHTML('afterbegin', shell);

  // Close the main wrapper div after page content — handled by each page's closing </div></div>
})();
