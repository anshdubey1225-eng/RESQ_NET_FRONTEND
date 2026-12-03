/**
 * RESQNET — Real-Time Local Notifications & Audit History Manager
 * Synchronizes alerts across same-origin tabs via browser `storage` events.
 * Note: Local browser synchronization only — not a multi-device live server.
 */
(function (global) {
  'use strict';

  function createNotification(options) {
    var Storage = global.ResqStorage;
    var Utils = global.ResqUtils;
    if (!Storage) return null;

    var item = {
      id: Utils ? Utils.generateId('NTF') : 'NTF-' + Date.now(),
      type: options.type || 'info',
      title: options.title || 'RESQNET Alert',
      message: options.message || '',
      incidentId: options.incidentId || null,
      timestamp: new Date().toISOString(),
      read: false
    };
    Storage.insertItem('notifications', item, true);

    if (Utils && typeof Utils.showToast === 'function') {
      var tone = item.type === 'critical' ? 'critical' : item.type === 'resolved' ? 'success' : 'warning';
      Utils.showToast(item.title, item.message, tone);
    }

    updateBellUi();
    return item;
  }

  async function markAsRead(notificationId) {
    var Api = global.ResqApi;
    if (Api) {
      await Api.patch('/notifications/' + encodeURIComponent(notificationId) + '/read', {});
      await updateBellUi();
      return;
    }
    var Storage = global.ResqStorage;
    if (!Storage) return;
    Storage.updateItem('notifications', notificationId, { read: true });
    updateBellUi();
  }

  async function markAllAsRead() {
    var Api = global.ResqApi;
    if (Api) {
      await Api.patch('/notifications/read-all', {});
      await updateBellUi();
      return;
    }
    var Storage = global.ResqStorage;
    if (!Storage) return;
    var list = Storage.getAll('notifications').map(function (n) {
      return Object.assign({}, n, { read: true });
    });
    Storage.saveAll('notifications', list);
    updateBellUi();
  }

  async function updateBellUi() {
    var Api = global.ResqApi;
    var Storage = global.ResqStorage;
    var Utils = global.ResqUtils;
    if (typeof document === 'undefined') return;

    var all = [];
    if (Api && Api.getToken()) {
      try {
        var res = await Api.get('/notifications');
        all = res && res.ok && Array.isArray(res.notifications) ? res.notifications : [];
      } catch (err) {
        all = [];
      }
    } else if (Storage) {
      all = Storage.getAll('notifications');
    }
    var unread = all.filter(function (n) { return !n.read; });

    var countEl = document.getElementById('topbarBellCount');
    if (countEl) {
      countEl.textContent = String(unread.length);
      countEl.classList.toggle('hidden', unread.length === 0);
    }

    var sideBadge = document.getElementById('sidebarNotifBadge');
    if (sideBadge) {
      sideBadge.textContent = String(unread.length);
      sideBadge.classList.toggle('hidden', unread.length === 0);
    }

    var listEl = document.getElementById('topbarNotifList');
    if (!listEl) return;

    if (all.length === 0) {
      listEl.innerHTML = '<div class="empty-state" style="padding:1.25rem;"><p class="text-xs">No alerts recorded yet.</p></div>';
      return;
    }

    listEl.innerHTML = all.slice(0, 8).map(function (n) {
      var linkTarget = n.incidentId ? 'tracking.html?id=' + encodeURIComponent(n.incidentId) : 'notifications.html';
      return (
        '<div class="notif-item' + (n.read ? '' : ' unread') + '" data-notif-id="' + Utils.escapeHtml(n.id) + '" data-href="' + linkTarget + '">' +
          '<div class="flex justify-between items-center gap-1">' +
            '<strong>' + Utils.escapeHtml(n.title) + '</strong>' +
            '<span class="text-xs text-muted">' + Utils.escapeHtml(Utils.formatTimeAgo(n.timestamp)) + '</span>' +
          '</div>' +
          '<div class="text-xs text-muted mt-1">' + Utils.escapeHtml(n.message) + '</div>' +
        '</div>'
      );
    }).join('');

    var items = listEl.querySelectorAll('.notif-item');
    for (var i = 0; i < items.length; i++) {
      items[i].addEventListener('click', async function () {
        var id = this.getAttribute('data-notif-id');
        var href = this.getAttribute('data-href');
        await markAsRead(id);
        if (href) global.location.href = href;
      });
    }
  }

  function initBell() {
    var bellBtn = document.getElementById('topbarBellBtn');
    var dropdown = document.getElementById('topbarNotifDropdown');
    var markAllBtn = document.getElementById('topbarMarkAllRead');

    if (bellBtn && dropdown) {
      bellBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        dropdown.classList.toggle('open');
        updateBellUi();
      });
      document.addEventListener('click', function (e) {
        if (!dropdown.contains(e.target) && e.target !== bellBtn) {
          dropdown.classList.remove('open');
        }
      });
    }

    if (markAllBtn) {
      markAllBtn.addEventListener('click', function () {
        markAllAsRead();
      });
    }

    updateBellUi();
    global.addEventListener('resqnet:data-changed', updateBellUi);
  }

  /**
   * Page controller for notifications.html (Alerts + Chronological Audit History).
   */
  function initNotificationsPage() {
    var Auth = global.ResqAuth;
    var Api = global.ResqApi;
    var Utils = global.ResqUtils;
    if (!Auth) return;

    var user = Auth.initAppShell({
      pageName: 'notifications.html',
      title: 'Alerts & Audit History',
      subtitle: 'MongoDB-backed emergency alerts & chronological action trail'
    });
    if (!user) return;

    var typeFilter = document.getElementById('notifTypeFilter');
    var markAllPageBtn = document.getElementById('markAllReadPageBtn');
    var auditSearch = document.getElementById('auditSearchInput');
    var cachedNotifs = [];
    var cachedLogs = [];

    function renderNotificationsList() {
      var container = document.getElementById('notificationsListContainer');
      if (!container) return;
      var filterVal = typeFilter ? typeFilter.value : 'all';
      var list = cachedNotifs.filter(function (n) {
        if (filterVal === 'unread') return !n.read;
        if (filterVal !== 'all') return n.type === filterVal;
        return true;
      });

      if (list.length === 0) {
        container.innerHTML =
          '<div class="empty-state">' +
            '<i data-lucide="bell-off"></i>' +
            '<p>No notifications match the selected filter.</p>' +
          '</div>';
        Utils.renderIcons();
        return;
      }

      container.innerHTML = list.map(function (n) {
        var tone = n.type === 'critical' ? 'badge-critical'
          : n.type === 'resolved' ? 'badge-resolved'
          : n.type === 'assignment' ? 'badge-dispatched' : 'badge-medium';
        return (
          '<div class="card mb-1" style="padding:0.95rem;' + (n.read ? 'opacity:0.78;' : 'border-color:var(--border-accent);') + '">' +
            '<div class="flex justify-between items-center gap-1 flex-wrap">' +
              '<div class="flex items-center gap-1">' +
                '<span class="badge ' + tone + '">' + Utils.escapeHtml(n.type) + '</span>' +
                '<strong>' + Utils.escapeHtml(n.title) + '</strong>' +
              '</div>' +
              '<span class="text-xs text-muted">' + Utils.escapeHtml(Utils.formatDateTime(n.timestamp)) + ' (' + Utils.escapeHtml(Utils.formatTimeAgo(n.timestamp)) + ')</span>' +
            '</div>' +
            '<p class="text-sm text-muted mt-1">' + Utils.escapeHtml(n.message) + '</p>' +
            '<div class="flex gap-1 mt-1 flex-wrap">' +
              (n.incidentId ? '<a class="btn btn-secondary btn-sm" href="tracking.html?id=' + encodeURIComponent(n.incidentId) + '">Track ' + Utils.escapeHtml(n.incidentId) + '</a>' : '') +
              (!n.read ? '<button type="button" class="btn btn-ghost btn-sm" data-mark-read="' + Utils.escapeHtml(n.id) + '">Mark Read</button>' : '<span class="text-xs text-muted">Read</span>') +
            '</div>' +
          '</div>'
        );
      }).join('');

      var btns = container.querySelectorAll('[data-mark-read]');
      for (var i = 0; i < btns.length; i++) {
        btns[i].addEventListener('click', async function () {
          await markAsRead(this.getAttribute('data-mark-read'));
          await loadData();
        });
      }
      Utils.renderIcons();
    }

    function renderAuditTable() {
      var tbody = document.getElementById('auditTableBody');
      if (!tbody) return;
      var query = auditSearch ? auditSearch.value.trim().toLowerCase() : '';
      var logs = cachedLogs.filter(function (log) {
        if (!query) return true;
        return (
          (log.entityId || '').toLowerCase().indexOf(query) !== -1 ||
          (log.summary || '').toLowerCase().indexOf(query) !== -1 ||
          (log.actorName || '').toLowerCase().indexOf(query) !== -1 ||
          (log.action || '').toLowerCase().indexOf(query) !== -1
        );
      });

      if (logs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-muted" style="text-align:center;padding:1.5rem;">No audit history records found.</td></tr>';
        return;
      }

      tbody.innerHTML = logs.slice(0, 60).map(function (log) {
        return (
          '<tr>' +
            '<td class="mono text-xs">' + Utils.escapeHtml(Utils.formatDateTime(log.timestamp)) + '</td>' +
            '<td><span class="badge badge-dispatched">' + Utils.escapeHtml(log.action) + '</span></td>' +
            '<td class="mono">' + Utils.escapeHtml(log.entityId || '—') + '</td>' +
            '<td>' + Utils.escapeHtml(log.summary) + '</td>' +
            '<td>' + Utils.escapeHtml(log.actorName) + ' <span class="text-xs text-muted">(' + Utils.escapeHtml(log.actorRole) + ')</span></td>' +
          '</tr>'
        );
      }).join('');
    }

    if (typeFilter) typeFilter.addEventListener('change', renderNotificationsList);
    if (auditSearch) auditSearch.addEventListener('input', renderAuditTable);
    if (markAllPageBtn) {
      markAllPageBtn.addEventListener('click', async function () {
        await markAllAsRead();
        await loadData();
        Utils.showToast('Notifications Cleared', 'All alerts marked as read.', 'success');
      });
    }

    async function loadData() {
      try {
        var results = await Promise.all([Api.get('/notifications'), Api.get('/audit-logs')]);
        cachedNotifs = results[0] && results[0].ok && Array.isArray(results[0].notifications) ? results[0].notifications : [];
        cachedLogs = results[1] && results[1].ok && Array.isArray(results[1].auditLogs) ? results[1].auditLogs : [];
        renderNotificationsList();
        renderAuditTable();
      } catch (err) {
        Utils.showToast('Server Error', 'Could not load notifications from backend.', 'warning');
      }
    }

    loadData();
  }

  var api = {
    createNotification: createNotification,
    markAsRead: markAsRead,
    markAllAsRead: markAllAsRead,
    updateBellUi: updateBellUi,
    initBell: initBell,
    initNotificationsPage: initNotificationsPage
  };

  global.ResqNotifications = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : global);
