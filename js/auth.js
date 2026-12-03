/**
 * RESQNET — Simulated Role-Based Authentication & Navigation Shell
 * Note: Uses browser LocalStorage for simulated hackathon demo sessions.
 * This is NOT production-grade server-side authentication.
 */
(function (global) {
  'use strict';

  var ROLE_PERMISSIONS = {
    guest: ['report.html', 'tracking.html'],
    citizen: ['report.html', 'tracking.html', 'notifications.html'],
    coordinator: [
      'dashboard.html',
      'report.html',
      'incidents.html',
      'teams.html',
      'tracking.html',
      'analytics.html',
      'notifications.html'
    ],
    responder: ['dashboard.html', 'tracking.html', 'teams.html', 'notifications.html']
  };

  var ROLE_HOME = {
    guest: 'report.html',
    citizen: 'report.html',
    coordinator: 'dashboard.html',
    responder: 'tracking.html'
  };

  var NAV_ITEMS = [
    { href: 'dashboard.html', label: 'Command Dashboard', icon: 'layout-dashboard', roles: ['coordinator', 'responder'] },
    { href: 'report.html', label: 'Report Emergency', icon: 'siren', roles: ['guest', 'citizen', 'coordinator'] },
    { href: 'incidents.html', label: 'Priority Board', icon: 'list-ordered', roles: ['coordinator'] },
    { href: 'teams.html', label: 'Response Teams', icon: 'users', roles: ['coordinator', 'responder'] },
    { href: 'tracking.html', label: 'Incident Tracking', icon: 'activity', roles: ['guest', 'citizen', 'coordinator', 'responder'] },
    { href: 'analytics.html', label: 'Analytics', icon: 'bar-chart-3', roles: ['coordinator'] },
    { href: 'notifications.html', label: 'Alerts & Audit Log', icon: 'bell', roles: ['citizen', 'coordinator', 'responder'] }
  ];

  function getCurrentUser() {
    var Storage = global.ResqStorage;
    if (!Storage) return null;
    var session = Storage.readJson(Storage.KEYS.session, null);
    if (!session || !session.email || !session.role) return null;
    return session;
  }

  function login(email, password) {
    var Storage = global.ResqStorage;
    var Api = global.ResqApi;
    if (Api) {
      return Api.post('/login', { email: email, password: password }).then(function (res) {
        if (!res || !res.ok) {
          return { ok: false, error: (res && res.error) || 'Invalid demo email or password.' };
        }
        Api.setToken(res.token);
        if (Storage) Storage.writeJson(Storage.KEYS.session, res.user);
        return { ok: true, user: res.user, homeUrl: res.homeUrl || ROLE_HOME[res.user.role] || 'dashboard.html' };
      });
    }

    var Seed = global.ResqSeed;
    if (Seed) Seed.ensureInitialized();

    var users = Storage.getAll('users');
    var normalizedEmail = String(email || '').trim().toLowerCase();
    var match = null;
    for (var i = 0; i < users.length; i++) {
      if (users[i].email.toLowerCase() === normalizedEmail && users[i].password === password) {
        match = users[i];
        break;
      }
    }

    if (!match) {
      return { ok: false, error: 'Invalid demo email or password.' };
    }

    var sessionUser = {
      id: match.id,
      name: match.name,
      email: match.email,
      role: match.role,
      title: match.title,
      teamId: match.teamId || null,
      loggedInAt: new Date().toISOString()
    };
    Storage.writeJson(Storage.KEYS.session, sessionUser);
    return { ok: true, user: sessionUser, homeUrl: ROLE_HOME[match.role] || 'dashboard.html' };
  }

  function logout() {
    var Storage = global.ResqStorage;
    var Api = global.ResqApi;
    if (Api) Api.setToken(null);
    if (Storage) {
      Storage.writeJson(Storage.KEYS.session, null);
    }
    if (typeof global.location !== 'undefined') {
      global.location.href = 'login.html';
    }
  }

  function isRoleAllowedOnPage(role, pageName) {
    var allowed = ROLE_PERMISSIONS[role] || [];
    return allowed.indexOf(pageName) !== -1;
  }

  function getDefaultHome(role) {
    return ROLE_HOME[role] || 'login.html';
  }

  /**
   * Guards protected pages: verifies active session and role permissions.
   * Returns current user if allowed, or null after redirecting/rendering block.
   */
  function requireAuth(pageName) {
    var Seed = global.ResqSeed;
    if (Seed) Seed.ensureInitialized();

    var user = getCurrentUser();
    if (!user) {
      if (typeof global.location !== 'undefined') {
        global.location.href = 'login.html?next=' + encodeURIComponent(pageName || '');
      }
      return null;
    }

    if (pageName && !isRoleAllowedOnPage(user.role, pageName)) {
      renderRoleRestrictedNotice(user, pageName);
      return null;
    }

    return user;
  }

  function renderRoleRestrictedNotice(user, pageName) {
    var Utils = global.ResqUtils;
    var topbarButtons = document.querySelectorAll('.topbar-actions > .btn');
    for (var i = 0; i < topbarButtons.length; i++) {
      topbarButtons[i].classList.add('hidden');
    }
    var main = document.getElementById('pageContent');
    if (!main) {
      global.location.href = getDefaultHome(user.role);
      return;
    }
    main.innerHTML =
      '<div class="card" style="max-width:560px;margin:2rem auto;">' +
        '<div class="alert-box alert-warning mb-2">' +
          '<i data-lucide="shield-alert"></i>' +
          '<div>' +
            '<strong>Role Access Restricted</strong><br>' +
            'Signed in as <strong>' + Utils.escapeHtml(user.name) + '</strong> (' + Utils.escapeHtml(user.role) + '). ' +
            'The page <code>' + Utils.escapeHtml(pageName) + '</code> requires a different operational role.' +
          '</div>' +
        '</div>' +
        '<div class="flex gap-1 flex-wrap">' +
          '<a class="btn btn-primary" href="' + getDefaultHome(user.role) + '">Go to My Workspace</a>' +
          '<a class="btn btn-secondary" href="login.html">Switch Demo Account</a>' +
        '</div>' +
      '</div>';
    if (Utils && Utils.renderIcons) Utils.renderIcons();
  }

  /**
   * Builds sidebar navigation, topbar controls, notification bell, and demo reset.
   * When options.allowGuest is true, unauthenticated visitors receive a guest context
   * instead of being redirected to login.html.
   */
  function initAppShell(options) {
    var opts = options || {};
    var Utils = global.ResqUtils;
    var Seed = global.ResqSeed;
    if (Seed) Seed.ensureInitialized();

    var user = null;
    if (opts.allowGuest) {
      var sessionUser = getCurrentUser();
      if (sessionUser) {
        if (opts.pageName && !isRoleAllowedOnPage(sessionUser.role, opts.pageName)) {
          renderSidebar(sessionUser, opts.pageName);
          renderRoleRestrictedNotice(sessionUser, opts.pageName);
          return null;
        }
        user = sessionUser;
      } else {
        user = { id: null, name: 'Guest Citizen', email: '', role: 'guest', isGuest: true };
      }
    } else {
      user = requireAuth(opts.pageName);
      if (!user) {
        renderSidebar(null, opts.pageName);
        return null;
      }
    }

    renderSidebar(user, opts.pageName);

    var titleEl = document.getElementById('topbarTitle');
    var subEl = document.getElementById('topbarSubtitle');
    if (titleEl && opts.title) titleEl.textContent = opts.title;
    if (subEl && opts.subtitle) subEl.textContent = opts.subtitle;

    // Mobile drawer bindings
    var sidebar = document.getElementById('appSidebar');
    var backdrop = document.getElementById('sidebarBackdrop');
    var menuBtn = document.getElementById('mobileMenuBtn');
    var closeDrawer = function () {
      if (sidebar) sidebar.classList.remove('open');
      if (backdrop) backdrop.classList.remove('open');
    };
    if (menuBtn) {
      menuBtn.addEventListener('click', function () {
        if (sidebar) sidebar.classList.toggle('open');
        if (backdrop) backdrop.classList.toggle('open');
      });
    }
    if (backdrop) backdrop.addEventListener('click', closeDrawer);

    // Hide internal notification bell for unauthenticated guests; initialize for signed-in users
    var bellWrap = document.querySelector('.notif-dropdown-wrap');
    if (user && !user.isGuest) {
      if (global.ResqNotifications && typeof global.ResqNotifications.initBell === 'function') {
        global.ResqNotifications.initBell();
      }
    } else if (bellWrap) {
      bellWrap.classList.add('hidden');
    }

    // Periodically refresh waiting-time priority scores every 60s
    if (global.ResqPriority && typeof global.ResqPriority.recalculateAllScores === 'function') {
      global.ResqPriority.recalculateAllScores();
      setInterval(function () {
        global.ResqPriority.recalculateAllScores();
      }, 60000);
    }

    if (Utils && Utils.renderIcons) Utils.renderIcons();
    return user;
  }

  function renderSidebar(user, activePage) {
    var Utils = global.ResqUtils;
    var Seed = global.ResqSeed;
    var Storage = global.ResqStorage;
    var sidebar = document.getElementById('appSidebar');
    if (!sidebar) return;

    var currentUser = user || getCurrentUser();
    var isGuest = !currentUser || Boolean(currentUser.isGuest);
    var role = isGuest ? 'guest' : currentUser.role;
    var unreadCount = 0;
    if (!isGuest && Storage) {
      unreadCount = Storage.getAll('notifications').filter(function (n) { return !n.read; }).length;
    }

    var navHtml = '<div class="nav-section-label">' + (isGuest ? 'Public Portal' : 'Operations') + '</div>';
    NAV_ITEMS.forEach(function (item) {
      if (item.roles.indexOf(role) === -1) return;
      var activeClass = item.href === activePage ? ' active' : '';
      var badgeHtml = '';
      if (item.href === 'notifications.html' && unreadCount > 0) {
        badgeHtml = '<span class="nav-badge" id="sidebarNotifBadge">' + unreadCount + '</span>';
      }
      navHtml +=
        '<a class="nav-link' + activeClass + '" href="' + item.href + '">' +
          '<i data-lucide="' + item.icon + '"></i>' +
          '<span>' + Utils.escapeHtml(item.label) + '</span>' +
          badgeHtml +
        '</a>';
    });

    navHtml += '<div class="nav-section-label">System</div>';
    navHtml +=
      '<a class="nav-link" href="index.html">' +
        '<i data-lucide="home"></i>' +
        '<span>Public Landing</span>' +
      '</a>';
    if (isGuest) {
      navHtml +=
        '<a class="nav-link" href="login.html">' +
          '<i data-lucide="shield-check"></i>' +
          '<span>Authorized Login</span>' +
        '</a>';
    }

    var initials = !isGuest && currentUser.name
      ? currentUser.name.split(' ').map(function (p) { return p[0]; }).slice(0, 2).join('').toUpperCase()
      : 'GU';

    sidebar.innerHTML =
      '<div class="sidebar-header">' +
        '<a class="brand-lockup" href="index.html">' +
          '<img src="assets/logo.svg" alt="RESQNET Logo" />' +
          '<div class="brand-text">' +
            '<span class="brand-name">RESQ<span>NET</span></span>' +
            '<span class="brand-tagline">Every Second Counts.</span>' +
          '</div>' +
        '</a>' +
      '</div>' +
      '<nav class="sidebar-nav" aria-label="Main Navigation">' + navHtml + '</nav>' +
      '<div class="sidebar-footer">' +
        (!isGuest
          ? '<div class="user-pill">' +
              '<div class="user-avatar">' + Utils.escapeHtml(initials) + '</div>' +
              '<div class="user-meta">' +
                '<div class="user-meta-name">' + Utils.escapeHtml(currentUser.name) + '</div>' +
                '<div class="user-meta-role">' + Utils.escapeHtml(currentUser.role) + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="flex gap-1">' +
              '<button type="button" class="btn btn-secondary btn-sm" id="resetDemoBtn" style="flex:1;">' +
                '<i data-lucide="rotate-ccw"></i> Reset Data' +
              '</button>' +
              '<button type="button" class="btn btn-ghost btn-sm" id="logoutBtn" title="Log Out">' +
                '<i data-lucide="log-out"></i>' +
              '</button>' +
            '</div>'
          : '<div class="user-pill">' +
              '<div class="user-avatar">GU</div>' +
              '<div class="user-meta">' +
                '<div class="user-meta-name">Guest Citizen</div>' +
                '<div class="user-meta-role">No Login Required</div>' +
              '</div>' +
            '</div>' +
            '<a class="btn btn-primary btn-sm" href="login.html" style="width:100%;">' +
              '<i data-lucide="log-in"></i> Personnel / Citizen Login' +
            '</a>') +
      '</div>';

    var logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', logout);
    }

    var resetBtn = document.getElementById('resetDemoBtn');
    if (resetBtn && Utils) {
      resetBtn.addEventListener('click', function () {
        Utils.openConfirmModal({
          title: 'Reset Demo Data?',
          message: 'This restores the initial fictional NYC incidents, 7 response teams, and audit history in MongoDB. Any custom reports you created will be cleared.',
          confirmText: 'Reset Demo Data',
          danger: true,
          onConfirm: async function () {
            if (global.ResqApi) {
              var res = await global.ResqApi.post('/reset-demo', {});
              if (!res || !res.ok) {
                Utils.showToast('Reset Failed', (res && res.error) || 'Could not reset MongoDB data.', 'warning');
                return;
              }
            } else if (Seed) {
              Seed.resetDemoData();
            }
            Utils.showToast('Demo Data Reset', 'Initial fictional NYC emergency dataset restored.', 'success');
            setTimeout(function () {
              global.location.reload();
            }, 500);
          }
        });
      });
    }
  }

  var api = {
    ROLE_PERMISSIONS: ROLE_PERMISSIONS,
    ROLE_HOME: ROLE_HOME,
    getCurrentUser: getCurrentUser,
    login: login,
    logout: logout,
    isRoleAllowedOnPage: isRoleAllowedOnPage,
    getDefaultHome: getDefaultHome,
    requireAuth: requireAuth,
    initAppShell: initAppShell
  };

  global.ResqAuth = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : global);
