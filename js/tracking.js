/**
 * RESQNET — Incident Lifecycle Tracking Controller (tracking.html)
 * Implements strict lifecycle: Reported -> Dispatched -> In Progress -> Resolved.
 * Handles responder progress updates, automatic team release upon resolution,
 * citizen incident lookup, visual stepper, and chronological timeline notes.
 */
(function (global) {
  'use strict';

  function updateIncidentStatus(incidentId, targetStatus, noteText, actorUser) {
    var Api = global.ResqApi;
    if (Api) {
      return Api.patch('/incidents/' + encodeURIComponent(incidentId) + '/status', {
        status: targetStatus,
        note: noteText
      });
    }

    var Storage = global.ResqStorage;
    var Utils = global.ResqUtils;
    var Priority = global.ResqPriority;
    var Notifications = global.ResqNotifications;

    var incident = Storage.getById('incidents', incidentId);
    if (!incident) {
      return { ok: false, error: 'Incident not found.' };
    }

    if (!Priority.isValidTransition(incident.status, targetStatus)) {
      return {
        ok: false,
        error: 'Invalid status transition: Cannot move directly from "' + incident.status + '" to "' + targetStatus + '".'
      };
    }

    // Responders can only update incidents assigned to their own team
    if (actorUser && actorUser.role === 'responder') {
      if (!incident.assignedTeamId || (actorUser.teamId && incident.assignedTeamId !== actorUser.teamId)) {
        return {
          ok: false,
          error: 'Only the assigned response team (' + (incident.assignedTeamId || 'Unassigned') + ') can update this incident.'
        };
      }
    }

    var nowIso = new Date().toISOString();
    var cleanNote = Utils.sanitizeText(noteText, 300) || ('Status updated to ' + targetStatus + '.');
    var actorName = actorUser ? actorUser.name : 'System';
    var actorRole = actorUser ? actorUser.role : 'system';
    var actorEmail = actorUser ? actorUser.email : '';

    var updatedInc = Storage.updateItem('incidents', incident.id, function (cur) {
      cur.status = targetStatus;
      if (targetStatus === 'In Progress') cur.inProgressAt = nowIso;
      if (targetStatus === 'Resolved') cur.resolvedAt = nowIso;

      var rescored = Priority.calculatePriorityScore(cur);
      cur.priorityScore = rescored.score;
      cur.priorityBreakdown = rescored.breakdown;

      cur.notes = cur.notes || [];
      cur.notes.push({
        timestamp: nowIso,
        author: actorName + ' (' + actorRole + ')',
        text: '[' + targetStatus + '] ' + cleanNote
      });
      return cur;
    });

    // Automatically free the assigned response team when resolved
    if (targetStatus === 'Resolved' && incident.assignedTeamId) {
      Storage.updateItem('teams', incident.assignedTeamId, function (team) {
        team.availability = 'Available';
        team.currentIncidentId = null;
        team.completedMissions = (team.completedMissions || 0) + 1;
        return team;
      });
    }

    Storage.addAuditLog({
      action: targetStatus === 'Resolved' ? 'RESOLVE' : 'STATUS_UPDATE',
      entityType: 'incident',
      entityId: incident.id,
      summary: 'Transitioned ' + incident.id + ' from ' + incident.status + ' to ' + targetStatus + '.',
      actorName: actorName,
      actorRole: actorRole,
      actorEmail: actorEmail
    });

    if (Notifications) {
      Notifications.createNotification({
        type: targetStatus === 'Resolved' ? 'resolved' : 'status',
        title: (targetStatus === 'Resolved' ? 'Incident Resolved: ' : 'Status Updated: ') + incident.id,
        message: incident.title + ' is now ' + targetStatus + '.',
        incidentId: incident.id
      });
    }

    return { ok: true, incident: updatedInc };
  }

  /**
   * Returns a sanitized public view of an incident without personal reporter info
   * or internal operational details (scores, team IDs, internal notes).
   */
  function getPublicIncidentSummary(inc) {
    if (!inc) return null;
    var milestones = [];
    if (inc.reportedAt) {
      milestones.push({ label: 'Emergency report logged in RESQNET.', timestamp: inc.reportedAt });
    }
    if (inc.dispatchedAt) {
      milestones.push({ label: 'Response unit dispatched to incident area.', timestamp: inc.dispatchedAt });
    }
    if (inc.inProgressAt) {
      milestones.push({ label: 'Response unit on scene — work in progress.', timestamp: inc.inProgressAt });
    }
    if (inc.resolvedAt) {
      milestones.push({ label: 'Incident marked resolved.', timestamp: inc.resolvedAt });
    }

    return {
      id: inc.id,
      title: inc.title,
      category: inc.category,
      severity: inc.severity,
      status: inc.status,
      borough: inc.borough,
      reportedAt: inc.reportedAt,
      dispatchedAt: inc.dispatchedAt,
      inProgressAt: inc.inProgressAt,
      resolvedAt: inc.resolvedAt,
      mergedIntoId: inc.mergedIntoId || null,
      dispatchState: inc.assignedTeamId ? 'Response Unit Assigned' : 'Awaiting Dispatch',
      milestones: milestones
    };
  }

  function initTrackingPage() {
    var Auth = global.ResqAuth;
    var Api = global.ResqApi;
    var Utils = global.ResqUtils;

    var user = Auth.initAppShell({
      pageName: 'tracking.html',
      allowGuest: true,
      title: 'Incident Lifecycle Tracking',
      subtitle: 'Monitor Reported → Dispatched → In Progress → Resolved milestones'
    });
    if (!user) return;

    var lookupInput = document.getElementById('trackSearchInput');
    var lookupForm = document.getElementById('trackLookupForm');
    var quickListEl = document.getElementById('trackQuickList');
    var detailContainer = document.getElementById('trackDetailContainer');

    var params = new URLSearchParams(global.location.search || '');
    var selectedId = params.get('id') || '';

    async function renderQuickSelector() {
      if (!quickListEl) return;
      if (user.isGuest) {
        quickListEl.innerHTML =
          '<div class="card">' +
            '<div class="card-header" style="margin-bottom:0.4rem;">' +
              '<h3 class="card-title">Public Incident Tracking</h3>' +
              '<a class="btn btn-danger btn-sm" href="report.html">Report Emergency</a>' +
            '</div>' +
            '<p class="text-sm text-muted">Enter your unique Incident ID above (for example <span class="mono">INC-1001</span>) to view public status and response progress. Sensitive personal and internal operational details are hidden.</p>' +
          '</div>';
        return;
      }

      var res = await Api.get('/incidents');
      var items = res && res.ok && Array.isArray(res.incidents) ? res.incidents : [];

      var heading = user.role === 'citizen'
        ? 'My Submitted Reports'
        : user.role === 'responder'
          ? 'Assigned to My Response Team (' + (user.teamId || 'All') + ')'
          : 'All System Incidents';

      if (!selectedId && items.length > 0) {
        selectedId = items[0].id;
      }

      if (items.length === 0) {
        quickListEl.innerHTML =
          '<div class="card">' +
            '<h3 class="card-title mb-1">' + Utils.escapeHtml(heading) + '</h3>' +
            '<p class="text-sm text-muted">No incidents currently listed under this view. Use the Incident ID lookup above to inspect any report.</p>' +
          '</div>';
        return;
      }

      quickListEl.innerHTML =
        '<div class="card">' +
          '<div class="card-header" style="margin-bottom:0.65rem;">' +
            '<h3 class="card-title">' + Utils.escapeHtml(heading) + '</h3>' +
            '<span class="text-xs text-muted">' + items.length + ' record(s)</span>' +
          '</div>' +
          '<div class="flex gap-1 flex-wrap">' +
            items.slice(0, 12).map(function (inc) {
              var activeBtn = inc.id === selectedId ? 'btn-primary' : 'btn-secondary';
              return '<button type="button" class="btn btn-sm ' + activeBtn + '" data-pick-inc="' + Utils.escapeHtml(inc.id) + '">' +
                Utils.escapeHtml(inc.id) + ' · ' + Utils.escapeHtml(inc.status) +
              '</button>';
            }).join('') +
          '</div>' +
        '</div>';

      var btns = quickListEl.querySelectorAll('[data-pick-inc]');
      for (var i = 0; i < btns.length; i++) {
        btns[i].addEventListener('click', function () {
          selectedId = this.getAttribute('data-pick-inc');
          if (lookupInput) lookupInput.value = selectedId;
          renderQuickSelector();
          renderSelectedIncident();
        });
      }
    }

    async function renderSelectedIncident() {
      if (!detailContainer) return;
      if (!selectedId) {
        detailContainer.innerHTML =
          '<div class="card empty-state">' +
            '<i data-lucide="radar"></i>' +
            '<p>Enter an Incident ID (for example <span class="mono">INC-1001</span>) to view real-time tracking.</p>' +
          '</div>';
        Utils.renderIcons();
        return;
      }

      var res;
      try {
        res = await Api.get('/incidents/' + encodeURIComponent(selectedId));
      } catch (err) {
        detailContainer.innerHTML =
          '<div class="card"><div class="alert-box alert-danger"><span>Could not connect to backend server (http://localhost:5000).</span></div></div>';
        return;
      }

      if (!res || !res.ok || !res.incident) {
        detailContainer.innerHTML =
          '<div class="card">' +
            '<div class="alert-box alert-warning">' +
              '<i data-lucide="search-x"></i>' +
              '<span>No incident found with ID <strong class="mono">' + Utils.escapeHtml(selectedId) + '</strong>. Check the ID and try again.</span>' +
            '</div>' +
          '</div>';
        Utils.renderIcons();
        return;
      }

      var inc = res.incident;
      var stages = [
        { key: 'Reported', time: inc.reportedAt },
        { key: 'Dispatched', time: inc.dispatchedAt },
        { key: 'In Progress', time: inc.inProgressAt },
        { key: 'Resolved', time: inc.resolvedAt }
      ];
      var currentIdx = Utils.STATUSES.indexOf(inc.status);

      var stepperHtml = stages.map(function (st, idx) {
        var cls = '';
        if (inc.status === 'Resolved' || idx < currentIdx) cls = 'completed';
        else if (idx === currentIdx) cls = 'current';
        return (
          '<div class="step-node ' + cls + '">' +
            '<div class="step-node-label">' + (idx + 1) + '. ' + Utils.escapeHtml(st.key) + '</div>' +
            '<div class="step-node-time">' + (st.time ? Utils.escapeHtml(Utils.formatDateTime(st.time)) : 'Pending') + '</div>' +
          '</div>'
        );
      }).join('');

      var showPublicOnly = Boolean(res.isPublicView) || Boolean(user.isGuest);

      if (showPublicOnly) {
        var pub = inc.milestones ? inc : getPublicIncidentSummary(inc);
        var pubMilestones = (pub.milestones || []).slice().reverse();
        var pubTimelineHtml = pubMilestones.length > 0
          ? '<div class="timeline">' + pubMilestones.map(function (m) {
              return (
                '<div class="timeline-item">' +
                  '<div class="text-sm">' + Utils.escapeHtml(m.label) + '</div>' +
                  '<div class="text-xs text-muted">' + Utils.escapeHtml(Utils.formatDateTime(m.timestamp)) + '</div>' +
                '</div>'
              );
            }).join('') + '</div>'
          : '<p class="text-sm text-muted">No status milestones recorded yet.</p>';

        detailContainer.innerHTML =
          '<div class="card">' +
            '<div class="flex justify-between items-center gap-1 flex-wrap mb-1">' +
              '<span class="mono text-sm">' + Utils.escapeHtml(pub.id) + ' · ' + Utils.escapeHtml(pub.category) + '</span>' +
              '<div class="flex gap-1">' +
                Utils.severityBadgeHtml(pub.severity) +
                Utils.statusBadgeHtml(pub.status) +
              '</div>' +
            '</div>' +
            '<h2 style="font-size:1.35rem;margin-bottom:0.4rem;">' + Utils.escapeHtml(pub.title) + '</h2>' +

            '<div class="form-grid text-sm mt-2" style="background:var(--bg-input);padding:0.9rem;border-radius:var(--radius-md);">' +
              '<div><strong>Borough:</strong> ' + Utils.escapeHtml(pub.borough) + '</div>' +
              '<div><strong>Dispatch Status:</strong> ' + Utils.escapeHtml(pub.dispatchState || 'Awaiting Dispatch') + '</div>' +
              '<div><strong>Reported At:</strong> ' + Utils.escapeHtml(Utils.formatDateTime(pub.reportedAt)) + '</div>' +
              '<div><strong>Privacy Mode:</strong> Public View (Personal &amp; internal details hidden)</div>' +
            '</div>' +

            (pub.status === 'Merged'
              ? '<div class="alert-box alert-warning mt-2"><i data-lucide="git-merge"></i><span>This report was merged into primary incident <a href="tracking.html?id=' + encodeURIComponent(pub.mergedIntoId || '') + '"><strong>' + Utils.escapeHtml(pub.mergedIntoId || '') + '</strong></a>.</span></div>'
              : '<div class="lifecycle-stepper">' + stepperHtml + '</div>') +

            '<div class="mt-3">' +
              '<h3 class="card-title mb-1"><i data-lucide="history"></i> Public Status Progress</h3>' +
              pubTimelineHtml +
            '</div>' +
          '</div>';

        Utils.renderIcons();
        return;
      }

      var team = null;
      if (inc.assignedTeamId && (user.role === 'coordinator' || user.role === 'responder')) {
        var teamsRes = await Api.get('/teams');
        var teamsList = teamsRes && teamsRes.ok && Array.isArray(teamsRes.teams) ? teamsRes.teams : [];
        teamsList.forEach(function (t) { if (t.id === inc.assignedTeamId) team = t; });
      }

      // Determine permitted action buttons based on role & valid transitions
      var actionControlsHtml = '';
      var isAssignedResponder = user.role === 'responder' && inc.assignedTeamId && (!user.teamId || inc.assignedTeamId === user.teamId);
      var canOperate = isAssignedResponder || user.role === 'coordinator';

      if (canOperate && inc.status !== 'Resolved' && inc.status !== 'Merged') {
        var nextButtons = '';
        if (inc.status === 'Reported' && user.role === 'coordinator') {
          nextButtons = '<a class="btn btn-primary btn-sm" href="teams.html">Assign Response Team to Dispatch →</a>';
        } else if (inc.status === 'Dispatched' && isAssignedResponder) {
          nextButtons = '<button type="button" class="btn btn-primary btn-sm" data-next-status="In Progress">Mark In Progress</button>';
        } else if (inc.status === 'Dispatched' && user.role === 'coordinator') {
          nextButtons = '<span class="text-xs text-muted">Awaiting assigned responder to mark <strong>In Progress</strong> before resolution.</span>';
        } else if (inc.status === 'In Progress') {
          nextButtons = '<button type="button" class="btn btn-success btn-sm" data-next-status="Resolved">Mark Incident Resolved</button>';
        }

        actionControlsHtml =
          '<div class="card mt-2" style="padding:1rem;border-color:var(--border-accent);">' +
            '<h4 style="font-size:0.92rem;margin-bottom:0.5rem;">Responder / Coordinator Status Update</h4>' +
            '<div class="form-group mb-1">' +
              '<label class="form-label" for="trackNoteInput">Progress Note</label>' +
              '<input id="trackNoteInput" class="form-control" type="text" placeholder="e.g., Team on site, hazard isolated, scene cleared..." />' +
            '</div>' +
            '<div class="flex gap-1 flex-wrap items-center">' + nextButtons + '</div>' +
          '</div>';
      }

      var notes = (inc.notes || []).slice().reverse();
      var timelineHtml = notes.length > 0
        ? '<div class="timeline">' + notes.map(function (n) {
            return (
              '<div class="timeline-item">' +
                '<div class="text-sm">' + Utils.escapeHtml(n.text) + '</div>' +
                '<div class="text-xs text-muted">' + Utils.escapeHtml(n.author) + ' · ' + Utils.escapeHtml(Utils.formatDateTime(n.timestamp)) + '</div>' +
              '</div>'
            );
          }).join('') + '</div>'
        : '<p class="text-sm text-muted">No timeline notes recorded yet.</p>';

      detailContainer.innerHTML =
        '<div class="card">' +
          '<div class="flex justify-between items-center gap-1 flex-wrap mb-1">' +
            '<span class="mono text-sm">' + Utils.escapeHtml(inc.id) + ' · ' + Utils.escapeHtml(inc.category) + '</span>' +
            '<div class="flex gap-1">' +
              Utils.severityBadgeHtml(inc.severity) +
              Utils.statusBadgeHtml(inc.status) +
              '<span class="priority-pill">Score ' + inc.priorityScore + '</span>' +
            '</div>' +
          '</div>' +
          '<h2 style="font-size:1.35rem;margin-bottom:0.4rem;">' + Utils.escapeHtml(inc.title) + '</h2>' +
          '<p class="text-sm text-muted">' + Utils.escapeHtml(inc.description) + '</p>' +

          '<div class="form-grid text-sm mt-2" style="background:var(--bg-input);padding:0.9rem;border-radius:var(--radius-md);">' +
            '<div><strong>Location:</strong> ' + Utils.escapeHtml(inc.borough) + ' — ' + Utils.escapeHtml(inc.location) + '</div>' +
            '<div><strong>Assigned Team:</strong> ' + (team ? Utils.escapeHtml(team.name + ' (' + team.specialisation + ')') : 'Unassigned') + '</div>' +
            '<div><strong>People Affected:</strong> ' + inc.peopleAffected + '</div>' +
            '<div><strong>Reporter:</strong> ' + Utils.escapeHtml(inc.reporterName || 'Anonymous') + '</div>' +
          '</div>' +

          (inc.status === 'Merged'
            ? '<div class="alert-box alert-warning mt-2"><i data-lucide="git-merge"></i><span>This report was merged into primary incident <a href="tracking.html?id=' + encodeURIComponent(inc.mergedIntoId || '') + '"><strong>' + Utils.escapeHtml(inc.mergedIntoId || '') + '</strong></a>.</span></div>'
            : '<div class="lifecycle-stepper">' + stepperHtml + '</div>') +

          actionControlsHtml +

          '<div class="mt-3">' +
            '<h3 class="card-title mb-1"><i data-lucide="history"></i> Incident Activity Timeline</h3>' +
            timelineHtml +
          '</div>' +
        '</div>';

      var statusBtns = detailContainer.querySelectorAll('[data-next-status]');
      for (var i = 0; i < statusBtns.length; i++) {
        statusBtns[i].addEventListener('click', async function () {
          var nextSt = this.getAttribute('data-next-status');
          var noteInp = document.getElementById('trackNoteInput');
          var noteVal = noteInp ? noteInp.value : '';
          var res = await updateIncidentStatus(inc.id, nextSt, noteVal, user);
          if (!res || !res.ok) {
            Utils.showToast('Transition Rejected', (res && res.error) || 'Could not update status.', 'warning');
          } else {
            Utils.showToast('Status Updated', inc.id + ' is now ' + nextSt + '.', nextSt === 'Resolved' ? 'success' : 'info');
            await renderQuickSelector();
            await renderSelectedIncident();
          }
        });
      }

      Utils.renderIcons();
    }

    if (lookupForm) {
      lookupForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var val = lookupInput ? lookupInput.value.trim().toUpperCase() : '';
        if (!val) return;
        selectedId = val;
        renderQuickSelector();
        renderSelectedIncident();
      });
    }

    if (lookupInput && selectedId) lookupInput.value = selectedId;

    global.addEventListener('resqnet:data-changed', function () {
      renderQuickSelector();
      renderSelectedIncident();
    });

    renderQuickSelector();
    renderSelectedIncident();
  }

  var api = {
    init: initTrackingPage,
    updateIncidentStatus: updateIncidentStatus,
    getPublicIncidentSummary: getPublicIncidentSummary
  };
  global.ResqTrackingPage = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : global);
