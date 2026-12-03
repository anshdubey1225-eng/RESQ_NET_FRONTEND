/**
 * RESQNET — Shared Utilities & Constants
 * Provides HTML escaping, ID generation, formatting, NYC geo metadata,
 * toast notifications, confirmation modals, and CSV export helpers.
 */
(function (global) {
  'use strict';

  var CATEGORIES = [
    'Fire',
    'Medical emergency',
    'Structural collapse',
    'Explosion',
    'Road accident',
    'Flood',
    'Other'
  ];

  var SEVERITIES = ['Critical', 'High', 'Medium', 'Low'];
  var STATUSES = ['Reported', 'Dispatched', 'In Progress', 'Resolved'];

  var BOROUGHS = {
    'Manhattan': { lat: 40.7831, lng: -73.9712, code: 'MN' },
    'Brooklyn': { lat: 40.6782, lng: -73.9442, code: 'BK' },
    'Queens': { lat: 40.7282, lng: -73.7949, code: 'QN' },
    'Bronx': { lat: 40.8448, lng: -73.8648, code: 'BX' },
    'Staten Island': { lat: 40.5795, lng: -74.1502, code: 'SI' }
  };

  var CATEGORY_SPECIALIZATION_MAP = {
    'Fire': ['Fire response team', 'Search and rescue team'],
    'Medical emergency': ['Medical response team', 'General emergency response team'],
    'Structural collapse': ['Search and rescue team', 'Disaster response team'],
    'Explosion': ['Disaster response team', 'Fire response team', 'Search and rescue team'],
    'Road accident': ['Medical response team', 'General emergency response team'],
    'Flood': ['Disaster response team', 'Search and rescue team'],
    'Other': ['General emergency response team', 'Disaster response team']
  };

  var SEVERITY_COLORS = {
    'Critical': '#ef4444',
    'High': '#f97316',
    'Medium': '#eab308',
    'Low': '#38bdf8'
  };

  /**
   * Escapes unsafe HTML characters to prevent XSS when inserting user strings.
   */
  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Trims and collapses repeated whitespace in text input.
   */
  function sanitizeText(value, maxLength) {
    var clean = String(value || '').trim().replace(/\s+/g, ' ');
    if (maxLength && clean.length > maxLength) {
      return clean.slice(0, maxLength);
    }
    return clean;
  }

  /**
   * Generates a readable unique ID such as INC-4821 or NTF-9012.
   */
  function generateId(prefix) {
    var tag = prefix || 'ID';
    var timePart = String(Date.now()).slice(-4);
    var randPart = String(Math.floor(100 + Math.random() * 900));
    return tag + '-' + timePart + randPart;
  }

  /**
   * Formats an ISO timestamp for UI display.
   */
  function formatDateTime(isoString) {
    if (!isoString) return '—';
    var date = new Date(isoString);
    if (isNaN(date.getTime())) return '—';
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Computes elapsed minutes between two ISO timestamps (end defaults to now).
   */
  function minutesBetween(startIso, endIso) {
    if (!startIso) return 0;
    var start = new Date(startIso).getTime();
    var end = endIso ? new Date(endIso).getTime() : Date.now();
    if (isNaN(start) || isNaN(end)) return 0;
    return Math.max(0, Math.round((end - start) / 60000));
  }

  /**
   * Formats a duration in minutes into a compact human string (e.g. "1h 24m").
   */
  function formatDurationMinutes(totalMinutes) {
    var mins = Math.max(0, Math.round(totalMinutes || 0));
    if (mins < 1) return '< 1m';
    if (mins < 60) return mins + 'm';
    var hours = Math.floor(mins / 60);
    var rem = mins % 60;
    if (hours < 24) {
      return rem > 0 ? hours + 'h ' + rem + 'm' : hours + 'h';
    }
    var days = Math.floor(hours / 24);
    var remHours = hours % 24;
    return days + 'd ' + remHours + 'h';
  }

  /**
   * Returns a relative time string such as "14m ago" or "Just now".
   */
  function formatTimeAgo(isoString) {
    var mins = minutesBetween(isoString);
    if (mins < 1) return 'Just now';
    return formatDurationMinutes(mins) + ' ago';
  }

  /**
   * Calculates Haversine distance in kilometers between two lat/lng points.
   */
  function haversineKm(lat1, lng1, lat2, lng2) {
    if ([lat1, lng1, lat2, lng2].some(function (v) { return typeof v !== 'number' || isNaN(v); })) {
      return Infinity;
    }
    var toRad = function (deg) { return (deg * Math.PI) / 180; };
    var R = 6371;
    var dLat = toRad(lat2 - lat1);
    var dLng = toRad(lng2 - lng1);
    var a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /**
   * Builds a safe severity badge HTML snippet.
   */
  function severityBadgeHtml(severity) {
    var sev = String(severity || 'Low');
    var cls = 'badge-low';
    if (sev === 'Critical') cls = 'badge-critical';
    else if (sev === 'High') cls = 'badge-high';
    else if (sev === 'Medium') cls = 'badge-medium';
    return '<span class="badge ' + cls + '">' + escapeHtml(sev) + '</span>';
  }

  /**
   * Builds a safe status badge HTML snippet.
   */
  function statusBadgeHtml(status) {
    var st = String(status || 'Reported');
    var cls = 'badge-reported';
    if (st === 'Dispatched') cls = 'badge-dispatched';
    else if (st === 'In Progress') cls = 'badge-in-progress';
    else if (st === 'Resolved') cls = 'badge-resolved';
    else if (st === 'Merged') cls = 'badge-merged';
    return '<span class="badge ' + cls + '">' + escapeHtml(st) + '</span>';
  }

  /**
   * Builds a safe team availability badge HTML snippet.
   */
  function availabilityBadgeHtml(availability) {
    var av = String(availability || 'Available');
    var cls = av === 'Available' ? 'badge-available' : 'badge-busy';
    return '<span class="badge ' + cls + '">' + escapeHtml(av) + '</span>';
  }

  /**
   * Displays a non-blocking toast notification in the bottom-right corner.
   */
  function showToast(title, message, variant) {
    if (typeof document === 'undefined') return;
    var container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }

    var toast = document.createElement('div');
    var toneClass = variant ? ' toast-' + variant : '';
    toast.className = 'toast' + toneClass;
    toast.setAttribute('role', 'status');

    var body = document.createElement('div');
    body.className = 'toast-body';
    var titleEl = document.createElement('div');
    titleEl.className = 'toast-title';
    titleEl.textContent = title;
    var msgEl = document.createElement('div');
    msgEl.className = 'toast-msg';
    msgEl.textContent = message || '';

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn btn-ghost btn-sm';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    });

    body.appendChild(titleEl);
    if (message) body.appendChild(msgEl);
    toast.appendChild(body);
    toast.appendChild(closeBtn);
    container.appendChild(toast);

    setTimeout(function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 5000);
  }

  /**
   * Opens an accessible confirmation dialog modal and runs onConfirm if accepted.
   */
  function openConfirmModal(options) {
    if (typeof document === 'undefined') return;
    var existing = document.getElementById('resqConfirmModal');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    var overlay = document.createElement('div');
    overlay.id = 'resqConfirmModal';
    overlay.className = 'modal-overlay open';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    var dialog = document.createElement('div');
    dialog.className = 'modal-dialog';
    dialog.style.maxWidth = '460px';

    var confirmClass = options.danger ? 'btn-danger' : 'btn-primary';
    dialog.innerHTML =
      '<div class="modal-header">' +
        '<h3 class="card-title">' + escapeHtml(options.title || 'Confirm Action') + '</h3>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-confirm-cancel aria-label="Close">×</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<p class="text-sm text-muted">' + escapeHtml(options.message || 'Are you sure?') + '</p>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-secondary" data-confirm-cancel>Cancel</button>' +
        '<button type="button" class="btn ' + confirmClass + '" data-confirm-ok>' + escapeHtml(options.confirmText || 'Confirm') + '</button>' +
      '</div>';

    overlay.appendChild(dialog);
    document.body.appendChild(overlay);

    var close = function () {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };

    var cancels = overlay.querySelectorAll('[data-confirm-cancel]');
    for (var i = 0; i < cancels.length; i++) {
      cancels[i].addEventListener('click', close);
    }
    overlay.querySelector('[data-confirm-ok]').addEventListener('click', function () {
      close();
      if (typeof options.onConfirm === 'function') options.onConfirm();
    });
  }

  /**
   * Escapes a single CSV field according to RFC 4180.
   */
  function csvEscape(value) {
    var str = value === null || value === undefined ? '' : String(value);
    if (/[",\n\r]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  /**
   * Exports an array of incident objects to a downloadable CSV file.
   */
  function exportIncidentsCsv(incidents, teamsMap) {
    var headers = [
      'Incident ID',
      'Title',
      'Category',
      'Severity',
      'Priority Score',
      'Status',
      'Borough',
      'Location',
      'People Affected',
      'Assigned Team',
      'Reported At',
      'Dispatched At',
      'Resolved At'
    ];
    var rows = [headers.map(csvEscape).join(',')];

    (incidents || []).forEach(function (inc) {
      var teamName = 'Unassigned';
      if (inc.assignedTeamId && teamsMap && teamsMap[inc.assignedTeamId]) {
        teamName = teamsMap[inc.assignedTeamId].name;
      } else if (inc.assignedTeamId) {
        teamName = inc.assignedTeamId;
      }
      var line = [
        inc.id,
        inc.title,
        inc.category,
        inc.severity,
        inc.priorityScore,
        inc.status,
        inc.borough,
        inc.location,
        inc.peopleAffected,
        teamName,
        inc.reportedAt,
        inc.dispatchedAt || '',
        inc.resolvedAt || ''
      ].map(csvEscape).join(',');
      rows.push(line);
    });

    var blob = new Blob([rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'resqnet-incidents-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  /**
   * Refreshes Lucide SVG icons safely if the Lucide library is loaded.
   */
  function renderIcons() {
    if (typeof global.lucide !== 'undefined' && typeof global.lucide.createIcons === 'function') {
      global.lucide.createIcons();
    }
  }

  var api = {
    CATEGORIES: CATEGORIES,
    SEVERITIES: SEVERITIES,
    STATUSES: STATUSES,
    BOROUGHS: BOROUGHS,
    CATEGORY_SPECIALIZATION_MAP: CATEGORY_SPECIALIZATION_MAP,
    SEVERITY_COLORS: SEVERITY_COLORS,
    escapeHtml: escapeHtml,
    sanitizeText: sanitizeText,
    generateId: generateId,
    formatDateTime: formatDateTime,
    minutesBetween: minutesBetween,
    formatDurationMinutes: formatDurationMinutes,
    formatTimeAgo: formatTimeAgo,
    haversineKm: haversineKm,
    severityBadgeHtml: severityBadgeHtml,
    statusBadgeHtml: statusBadgeHtml,
    availabilityBadgeHtml: availabilityBadgeHtml,
    showToast: showToast,
    openConfirmModal: openConfirmModal,
    csvEscape: csvEscape,
    exportIncidentsCsv: exportIncidentsCsv,
    renderIcons: renderIcons
  };

  global.ResqUtils = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : global);
