/**
 * RESQNET — Incident Priority Board Controller (incidents.html)
 * Provides sortable table and card views, multi-criteria filtering,
 * incident detail inspection, coordinator severity override,
 * team assignment trigger, duplicate review/merge, and CSV export.
 */
(function (global) {
  'use strict';

  var SEVERITY_RANK = { 'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1 };

  function initIncidentsPage() {
    var Auth = global.ResqAuth;
    var Storage = global.ResqStorage;
    var Utils = global.ResqUtils;
    var Priority = global.ResqPriority;
    var Notifications = global.ResqNotifications;

    var user = Auth.initAppShell({
      pageName: 'incidents.html',
      title: 'Incident Priority Board',
      subtitle: 'Triage emergencies by priority score, severity, and waiting duration'
    });
    if (!user) return;

    var searchInput = document.getElementById('incSearchInput');
    var typeFilter = document.getElementById('incTypeFilter');
    var severityFilter = document.getElementById('incSeverityFilter');
    var boroughFilter = document.getElementById('incBoroughFilter');
    var statusFilter = document.getElementById('incStatusFilter');
    var sortSelect = document.getElementById('incSortSelect');
    var showMergedCheck = document.getElementById('showMergedToggle');
    var viewTableBtn = document.getElementById('viewTableBtn');
    var viewCardBtn = document.getElementById('viewCardBtn');
    var exportCsvBtn = document.getElementById('exportCsvBtn');

    var prefs = Storage.getPreferences();
    var currentView = prefs.boardView === 'card' ? 'card' : 'table';

    function setViewMode(mode) {
      currentView = mode;
      Storage.savePreferences({ boardView: mode });
      if (viewTableBtn) viewTableBtn.classList.toggle('btn-primary', mode === 'table');
      if (viewTableBtn) viewTableBtn.classList.toggle('btn-secondary', mode !== 'table');
      if (viewCardBtn) viewCardBtn.classList.toggle('btn-primary', mode === 'card');
      if (viewCardBtn) viewCardBtn.classList.toggle('btn-secondary', mode !== 'card');
      renderBoard();
    }

    function getTeamsMap() {
      var map = {};
      Storage.getAll('teams').forEach(function (t) { map[t.id] = t; });
      return map;
    }

    function getFilteredSortedIncidents() {
      Priority.recalculateAllScores();
      var all = Storage.getAll('incidents');
      var q = searchInput ? searchInput.value.trim().toLowerCase() : '';
      var cat = typeFilter ? typeFilter.value : 'all';
      var sev = severityFilter ? severityFilter.value : 'all';
      var bor = boroughFilter ? boroughFilter.value : 'all';
      var st = statusFilter ? statusFilter.value : 'all';
      var includeMerged = showMergedCheck ? showMergedCheck.checked : false;

      var filtered = all.filter(function (inc) {
        if (!includeMerged && inc.status === 'Merged') return false;
        if (cat !== 'all' && inc.category !== cat) return false;
        if (sev !== 'all' && inc.severity !== sev) return false;
        if (bor !== 'all' && inc.borough !== bor) return false;
        if (st !== 'all' && inc.status !== st) return false;
        if (q) {
          var hay = (inc.id + ' ' + inc.title + ' ' + inc.location + ' ' + inc.borough).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      var sortBy = sortSelect ? sortSelect.value : 'priority_desc';
      filtered.sort(function (a, b) {
        if (sortBy === 'severity_desc') {
          var diff = (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0);
          return diff !== 0 ? diff : (b.priorityScore || 0) - (a.priorityScore || 0);
        }
        if (sortBy === 'time_desc') {
          return new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime();
        }
        if (sortBy === 'time_asc') {
          return new Date(a.reportedAt).getTime() - new Date(b.reportedAt).getTime();
        }
        return (b.priorityScore || 0) - (a.priorityScore || 0);
      });

      return filtered;
    }

    function getWaitLabel(inc) {
      if (inc.status === 'Resolved') {
        return Utils.formatDurationMinutes(Utils.minutesBetween(inc.reportedAt, inc.resolvedAt));
      }
      if (inc.status === 'Merged') return 'Merged';
      return Utils.formatDurationMinutes(Utils.minutesBetween(inc.reportedAt));
    }

    function renderBoard() {
      var list = getFilteredSortedIncidents();
      var teamsMap = getTeamsMap();
      var container = document.getElementById('incidentsBoardContainer');
      var countLabel = document.getElementById('incResultCount');
      if (countLabel) countLabel.textContent = list.length + ' incident(s)';
      if (!container) return;

      if (list.length === 0) {
        container.innerHTML =
          '<div class="card empty-state">' +
            '<i data-lucide="search-x"></i>' +
            '<p>No incidents match your current search or filters.</p>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="clearBoardFiltersBtn">Reset Filters</button>' +
          '</div>';
        var clearBtn = document.getElementById('clearBoardFiltersBtn');
        if (clearBtn) {
          clearBtn.addEventListener('click', function () {
            if (searchInput) searchInput.value = '';
            if (typeFilter) typeFilter.value = 'all';
            if (severityFilter) severityFilter.value = 'all';
            if (boroughFilter) boroughFilter.value = 'all';
            if (statusFilter) statusFilter.value = 'all';
            renderBoard();
          });
        }
        Utils.renderIcons();
        return;
      }

      if (currentView === 'table') {
        var rowsHtml = list.map(function (inc) {
          var teamName = inc.assignedTeamId && teamsMap[inc.assignedTeamId]
            ? teamsMap[inc.assignedTeamId].name
            : 'Unassigned';
          var isCrit = inc.severity === 'Critical' && inc.status !== 'Resolved' && inc.status !== 'Merged';
          return (
            '<tr class="' + (isCrit ? 'row-critical' : '') + '">' +
              '<td class="mono"><strong>' + Utils.escapeHtml(inc.id) + '</strong></td>' +
              '<td>' +
                '<div style="font-weight:600;">' + Utils.escapeHtml(inc.title) + '</div>' +
                (inc.potentialDuplicateOf && inc.status !== 'Merged'
                  ? '<span class="text-xs" style="color:#fde047;">Possible duplicate of ' + Utils.escapeHtml(inc.potentialDuplicateOf) + '</span>'
                  : '') +
              '</td>' +
              '<td>' + Utils.escapeHtml(inc.category) + '</td>' +
              '<td>' + Utils.severityBadgeHtml(inc.severity) + '</td>' +
              '<td><span class="priority-pill">' + inc.priorityScore + '</span></td>' +
              '<td><div>' + Utils.escapeHtml(inc.borough) + '</div><div class="text-xs text-muted">' + Utils.escapeHtml(inc.location) + '</div></td>' +
              '<td class="text-xs">' + Utils.escapeHtml(Utils.formatDateTime(inc.reportedAt)) + '</td>' +
              '<td class="mono text-xs">' + Utils.escapeHtml(getWaitLabel(inc)) + '</td>' +
              '<td class="text-xs">' + Utils.escapeHtml(teamName) + '</td>' +
              '<td>' + Utils.statusBadgeHtml(inc.status) + '</td>' +
              '<td>' +
                '<div class="flex gap-1">' +
                  '<button type="button" class="btn btn-primary btn-sm" data-open-detail="' + Utils.escapeHtml(inc.id) + '">Manage</button>' +
                '</div>' +
              '</td>' +
            '</tr>'
          );
        }).join('');

        container.innerHTML =
          '<div class="card" style="padding:0;">' +
            '<div class="table-responsive">' +
              '<table class="data-table">' +
                '<thead>' +
                  '<tr>' +
                    '<th>ID</th>' +
                    '<th>Title</th>' +
                    '<th>Type</th>' +
                    '<th>Severity</th>' +
                    '<th>Score</th>' +
                    '<th>Location</th>' +
                    '<th>Reported</th>' +
                    '<th>Wait</th>' +
                    '<th>Assigned Team</th>' +
                    '<th>Status</th>' +
                    '<th>Action</th>' +
                  '</tr>' +
                '</thead>' +
                '<tbody>' + rowsHtml + '</tbody>' +
              '</table>' +
            '</div>' +
          '</div>';
      } else {
        var cardsHtml = list.map(function (inc) {
          var teamName = inc.assignedTeamId && teamsMap[inc.assignedTeamId]
            ? teamsMap[inc.assignedTeamId].name
            : 'Unassigned';
          var isCrit = inc.severity === 'Critical' && inc.status !== 'Resolved' && inc.status !== 'Merged';
          return (
            '<article class="incident-card' + (isCrit ? ' is-critical' : '') + '">' +
              '<div class="flex justify-between items-center gap-1">' +
                '<span class="mono text-xs text-muted">' + Utils.escapeHtml(inc.id) + ' · ' + Utils.escapeHtml(inc.category) + '</span>' +
                '<span class="priority-pill">Score ' + inc.priorityScore + '</span>' +
              '</div>' +
              '<h3 style="font-size:1rem;font-weight:700;">' + Utils.escapeHtml(inc.title) + '</h3>' +
              '<div class="flex gap-1 flex-wrap">' +
                Utils.severityBadgeHtml(inc.severity) +
                Utils.statusBadgeHtml(inc.status) +
              '</div>' +
              '<div class="text-xs text-muted">' +
                '<div><strong>Location:</strong> ' + Utils.escapeHtml(inc.borough) + ' — ' + Utils.escapeHtml(inc.location) + '</div>' +
                '<div><strong>Reported:</strong> ' + Utils.escapeHtml(Utils.formatDateTime(inc.reportedAt)) + ' (Wait: ' + Utils.escapeHtml(getWaitLabel(inc)) + ')</div>' +
                '<div><strong>Team:</strong> ' + Utils.escapeHtml(teamName) + ' · <strong>Affected:</strong> ' + inc.peopleAffected + '</div>' +
              '</div>' +
              '<div class="flex gap-1 mt-1">' +
                '<button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-open-detail="' + Utils.escapeHtml(inc.id) + '">Inspect &amp; Triage</button>' +
                '<a class="btn btn-secondary btn-sm" href="tracking.html?id=' + encodeURIComponent(inc.id) + '">Track</a>' +
              '</div>' +
            '</article>'
          );
        }).join('');
        container.innerHTML = '<div class="incident-cards-grid">' + cardsHtml + '</div>';
      }

      var btns = container.querySelectorAll('[data-open-detail]');
      for (var i = 0; i < btns.length; i++) {
        btns[i].addEventListener('click', function () {
          openIncidentModal(this.getAttribute('data-open-detail'));
        });
      }
      Utils.renderIcons();
    }

    function openIncidentModal(incidentId) {
      var inc = Storage.getById('incidents', incidentId);
      if (!inc) return;

      var modal = document.getElementById('incidentDetailModal');
      var body = document.getElementById('incidentDetailBody');
      if (!modal || !body) return;

      var teams = Storage.getAll('teams');
      var teamsMap = getTeamsMap();
      var teamName = inc.assignedTeamId && teamsMap[inc.assignedTeamId]
        ? teamsMap[inc.assignedTeamId].name
        : 'Unassigned';

      var scored = Priority.calculatePriorityScore(inc);
      var allIncidents = Storage.getAll('incidents');
      var dupes = inc.status !== 'Resolved' && inc.status !== 'Merged'
        ? Priority.findPotentialDuplicates(inc, allIncidents)
        : [];

      var recommendedSpecs = Utils.CATEGORY_SPECIALIZATION_MAP[inc.category] || [];
      var availableTeams = teams.filter(function (t) { return t.availability === 'Available'; });
      availableTeams.sort(function (a, b) {
        var aMatch = recommendedSpecs.indexOf(a.specialisation) !== -1 ? 1 : 0;
        var bMatch = recommendedSpecs.indexOf(b.specialisation) !== -1 ? 1 : 0;
        return bMatch - aMatch;
      });

      var assignSectionHtml = '';
      if (inc.status === 'Reported') {
        if (availableTeams.length > 0) {
          var teamOpts = availableTeams.map(function (t) {
            var isRec = recommendedSpecs.indexOf(t.specialisation) !== -1;
            return '<option value="' + Utils.escapeHtml(t.id) + '">' +
              Utils.escapeHtml(t.name) + ' (' + Utils.escapeHtml(t.specialisation) + ')' + (isRec ? ' ★ Recommended' : '') +
            '</option>';
          }).join('');
          assignSectionHtml =
            '<div class="card mt-2" style="padding:1rem;">' +
              '<h4 style="font-size:0.9rem;margin-bottom:0.5rem;">Dispatch Response Team</h4>' +
              '<div class="flex gap-1 flex-wrap">' +
                '<select id="modalAssignTeamSelect" class="form-select" style="flex:1;min-width:220px;">' + teamOpts + '</select>' +
                '<button type="button" class="btn btn-primary btn-sm" id="modalAssignTeamBtn">Assign &amp; Dispatch</button>' +
              '</div>' +
            '</div>';
        } else {
          assignSectionHtml =
            '<div class="alert-box alert-warning mt-2">' +
              '<i data-lucide="alert-triangle"></i>' +
              '<span>All response teams are currently Busy. Resolve an ongoing incident to free a team.</span>' +
            '</div>';
        }
      }

      var dupesHtml = '';
      if (dupes.length > 0) {
        dupesHtml =
          '<div class="card mt-2" style="padding:1rem;border-color:var(--color-medium-border);">' +
            '<h4 style="font-size:0.9rem;margin-bottom:0.5rem;">Potential Duplicate Reports (' + dupes.length + ')</h4>' +
            dupes.map(function (d) {
              return (
                '<div class="flex justify-between items-center gap-1 flex-wrap" style="padding:0.45rem 0;border-bottom:1px solid var(--border-subtle);">' +
                  '<div class="text-xs">' +
                    '<strong>' + Utils.escapeHtml(d.incident.id) + '</strong>: ' + Utils.escapeHtml(d.incident.title) +
                    '<div class="text-muted">' + d.confidence + '% match — ' + Utils.escapeHtml(d.reasons.join(', ')) + '</div>' +
                  '</div>' +
                  '<button type="button" class="btn btn-secondary btn-sm" data-merge-source="' + Utils.escapeHtml(d.incident.id) + '">Merge Into ' + Utils.escapeHtml(inc.id) + '</button>' +
                '</div>'
              );
            }).join('') +
          '</div>';
      }

      body.innerHTML =
        '<div class="flex justify-between items-center gap-1 flex-wrap mb-1">' +
          '<span class="mono text-sm">' + Utils.escapeHtml(inc.id) + '</span>' +
          '<div class="flex gap-1">' + Utils.severityBadgeHtml(inc.severity) + Utils.statusBadgeHtml(inc.status) + '</div>' +
        '</div>' +
        '<h3 style="font-size:1.15rem;margin-bottom:0.4rem;">' + Utils.escapeHtml(inc.title) + '</h3>' +
        '<p class="text-sm text-muted mb-2">' + Utils.escapeHtml(inc.description) + '</p>' +

        '<div class="form-grid text-sm" style="background:var(--bg-input);padding:0.85rem;border-radius:var(--radius-md);">' +
          '<div><strong>Category:</strong> ' + Utils.escapeHtml(inc.category) + '</div>' +
          '<div><strong>Borough:</strong> ' + Utils.escapeHtml(inc.borough) + '</div>' +
          '<div><strong>Location:</strong> ' + Utils.escapeHtml(inc.location) + '</div>' +
          '<div><strong>Coordinates:</strong> <span class="mono">' + inc.lat + ', ' + inc.lng + '</span></div>' +
          '<div><strong>People Affected:</strong> ' + inc.peopleAffected + '</div>' +
          '<div><strong>Assigned Team:</strong> ' + Utils.escapeHtml(teamName) + '</div>' +
          '<div><strong>Reporter:</strong> ' + Utils.escapeHtml(inc.reporterName || 'Anonymous') + (inc.isGuestReport ? ' <span class="badge badge-low">Guest</span>' : '') + '</div>' +
          '<div><strong>Reported At:</strong> ' + Utils.escapeHtml(Utils.formatDateTime(inc.reportedAt)) + '</div>' +
        '</div>' +

        '<div class="alert-box alert-info mt-2">' +
          '<i data-lucide="calculator"></i>' +
          '<div class="text-xs">' +
            '<strong>Smart Priority Score: ' + scored.score + '/100</strong><br>' +
            Utils.escapeHtml(scored.explanation) + '<br>' +
            '<span class="text-muted">Rule-based simulation formula (non-clinical, non-AI).</span>' +
          '</div>' +
        '</div>' +

        (inc.status !== 'Resolved' && inc.status !== 'Merged'
          ? '<div class="card mt-2" style="padding:1rem;">' +
              '<h4 style="font-size:0.9rem;margin-bottom:0.5rem;">Coordinator Severity Adjustment</h4>' +
              '<div class="form-grid">' +
                '<div class="form-group">' +
                  '<label class="form-label" for="modalSeveritySelect">New Severity</label>' +
                  '<select id="modalSeveritySelect" class="form-select">' +
                    Utils.SEVERITIES.map(function (s) {
                      return '<option value="' + s + '"' + (s === inc.severity ? ' selected' : '') + '>' + s + '</option>';
                    }).join('') +
                  '</select>' +
                '</div>' +
                '<div class="form-group">' +
                  '<label class="form-label" for="modalOverrideReason">Reason for Change <span class="req">*</span></label>' +
                  '<input id="modalOverrideReason" class="form-control" type="text" placeholder="e.g., Field report confirms structural hazard" />' +
                '</div>' +
              '</div>' +
              '<button type="button" class="btn btn-secondary btn-sm mt-1" id="modalSaveSeverityBtn">Update Severity &amp; Score</button>' +
            '</div>'
          : '') +

        assignSectionHtml +
        dupesHtml +

        '<div class="flex justify-between items-center mt-2 pt-1">' +
          '<a class="btn btn-primary btn-sm" href="tracking.html?id=' + encodeURIComponent(inc.id) + '">Open Full Lifecycle Tracker →</a>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="modalCloseFooterBtn">Close</button>' +
        '</div>';

      modal.classList.add('open');
      Utils.renderIcons();

      var closeModal = function () { modal.classList.remove('open'); };
      var closeTop = document.getElementById('closeIncidentDetailModal');
      var closeFoot = document.getElementById('modalCloseFooterBtn');
      if (closeTop) closeTop.onclick = closeModal;
      if (closeFoot) closeFoot.onclick = closeModal;

      var saveSevBtn = document.getElementById('modalSaveSeverityBtn');
      if (saveSevBtn) {
        saveSevBtn.addEventListener('click', function () {
          var newSev = document.getElementById('modalSeveritySelect').value;
          var reason = Utils.sanitizeText(document.getElementById('modalOverrideReason').value, 200);
          if (!reason) {
            Utils.showToast('Reason Required', 'Please record a reason for adjusting incident severity.', 'warning');
            return;
          }
          Storage.updateItem('incidents', inc.id, function (cur) {
            var oldSev = cur.severity;
            cur.severity = newSev;
            var res = Priority.calculatePriorityScore(cur);
            cur.priorityScore = res.score;
            cur.priorityBreakdown = res.breakdown;
            cur.notes = cur.notes || [];
            cur.notes.push({
              timestamp: new Date().toISOString(),
              author: user.name + ' (coordinator)',
              text: 'Severity adjusted from ' + oldSev + ' to ' + newSev + '. Reason: ' + reason
            });
            return cur;
          });
          Storage.addAuditLog({
            action: 'PRIORITY_CHANGE',
            entityType: 'incident',
            entityId: inc.id,
            summary: 'Adjusted severity to ' + newSev + ' (' + reason + ')',
            actorName: user.name,
            actorRole: user.role,
            actorEmail: user.email
          });
          Notifications.createNotification({
            type: newSev === 'Critical' ? 'critical' : 'status',
            title: 'Severity Updated: ' + inc.id,
            message: 'Coordinator set severity to ' + newSev + '. Reason: ' + reason,
            incidentId: inc.id
          });
          closeModal();
          renderBoard();
        });
      }

      var assignBtn = document.getElementById('modalAssignTeamBtn');
      if (assignBtn) {
        assignBtn.addEventListener('click', function () {
          var sel = document.getElementById('modalAssignTeamSelect');
          if (!sel || !sel.value) return;
          if (global.ResqTeamsPage && typeof global.ResqTeamsPage.assignTeamToIncident === 'function') {
            var result = global.ResqTeamsPage.assignTeamToIncident(sel.value, inc.id, user);
            if (result.ok) {
              closeModal();
              renderBoard();
            } else {
              Utils.showToast('Assignment Blocked', result.error, 'warning');
            }
          }
        });
      }

      var mergeBtns = body.querySelectorAll('[data-merge-source]');
      for (var m = 0; m < mergeBtns.length; m++) {
        mergeBtns[m].addEventListener('click', function () {
          var sourceId = this.getAttribute('data-merge-source');
          mergeDuplicateIncident(sourceId, inc.id, user);
          closeModal();
          renderBoard();
        });
      }
    }

    function mergeDuplicateIncident(sourceId, targetId, currentUser) {
      var source = Storage.getById('incidents', sourceId);
      var target = Storage.getById('incidents', targetId);
      if (!source || !target || source.id === target.id) return;
      if (source.status === 'Merged' || source.status === 'Resolved') return;

      var nowIso = new Date().toISOString();
      Storage.updateItem('incidents', source.id, function (cur) {
        cur.status = 'Merged';
        cur.mergedIntoId = target.id;
        cur.notes = cur.notes || [];
        cur.notes.push({
          timestamp: nowIso,
          author: currentUser.name + ' (coordinator)',
          text: 'Merged as duplicate into ' + target.id + ' (original report preserved).'
        });
        return cur;
      });

      Storage.updateItem('incidents', target.id, function (cur) {
        cur.mergedReportIds = cur.mergedReportIds || [];
        if (cur.mergedReportIds.indexOf(source.id) === -1) {
          cur.mergedReportIds.push(source.id);
        }
        cur.notes = cur.notes || [];
        cur.notes.push({
          timestamp: nowIso,
          author: currentUser.name + ' (coordinator)',
          text: 'Merged duplicate report ' + source.id + ' ("' + source.title + '", reporter: ' + (source.reporterName || 'Anonymous') + ').'
        });
        return cur;
      });

      Storage.addAuditLog({
        action: 'MERGE_DUPLICATE',
        entityType: 'incident',
        entityId: target.id,
        summary: 'Merged duplicate report ' + source.id + ' into ' + target.id + ' (records preserved).',
        actorName: currentUser.name,
        actorRole: currentUser.role,
        actorEmail: currentUser.email
      });

      Notifications.createNotification({
        type: 'status',
        title: 'Duplicate Merged: ' + source.id + ' → ' + target.id,
        message: 'Original report data preserved in audit trail.',
        incidentId: target.id
      });
    }

    if (searchInput) searchInput.addEventListener('input', renderBoard);
    if (typeFilter) typeFilter.addEventListener('change', renderBoard);
    if (severityFilter) severityFilter.addEventListener('change', renderBoard);
    if (boroughFilter) boroughFilter.addEventListener('change', renderBoard);
    if (statusFilter) statusFilter.addEventListener('change', renderBoard);
    if (sortSelect) sortSelect.addEventListener('change', renderBoard);
    if (showMergedCheck) showMergedCheck.addEventListener('change', renderBoard);
    if (viewTableBtn) viewTableBtn.addEventListener('click', function () { setViewMode('table'); });
    if (viewCardBtn) viewCardBtn.addEventListener('click', function () { setViewMode('card'); });

    if (exportCsvBtn) {
      exportCsvBtn.addEventListener('click', function () {
        var filtered = getFilteredSortedIncidents();
        Utils.exportIncidentsCsv(filtered, getTeamsMap());
        Utils.showToast('CSV Exported', filtered.length + ' incident summary rows downloaded.', 'success');
      });
    }

    global.addEventListener('resqnet:data-changed', renderBoard);
    setViewMode(currentView);
  }

  global.ResqIncidentsPage = { init: initIncidentsPage };
})(typeof window !== 'undefined' ? window : global);
