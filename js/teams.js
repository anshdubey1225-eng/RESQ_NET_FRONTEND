/**
 * RESQNET — Response Team Management & Dispatch Controller (teams.html)
 * Handles specialization-based team recommendations, double-assignment prevention,
 * automatic Busy/Available state synchronization, and coordinator dispatch.
 */
(function (global) {
  'use strict';

  /**
   * Core dispatch logic shared between Teams page and Priority Board modal.
   * Prevents assigning a Busy team or dispatching an already-dispatched/resolved incident.
   */
  function assignTeamToIncident(teamId, incidentId, actorUser) {
    var Api = global.ResqApi;
    if (Api) {
      return Api.patch('/incidents/' + encodeURIComponent(incidentId) + '/assign', {
        teamId: teamId
      });
    }

    var Storage = global.ResqStorage;
    var Utils = global.ResqUtils;
    var Notifications = global.ResqNotifications;

    var team = Storage.getById('teams', teamId);
    var incident = Storage.getById('incidents', incidentId);

    if (!team || !incident) {
      return { ok: false, error: 'Selected team or incident could not be found.' };
    }
    if (team.availability !== 'Available' || team.currentIncidentId) {
      return { ok: false, error: team.name + ' is currently Busy and cannot be assigned to another active incident.' };
    }
    if (incident.status !== 'Reported') {
      return { ok: false, error: 'Incident ' + incident.id + ' is already ' + incident.status + '.' };
    }

    var nowIso = new Date().toISOString();
    var actorName = actorUser ? actorUser.name : 'Coordinator';
    var actorRole = actorUser ? actorUser.role : 'coordinator';
    var actorEmail = actorUser ? actorUser.email : '';

    Storage.updateItem('teams', team.id, {
      availability: 'Busy',
      currentIncidentId: incident.id
    });

    Storage.updateItem('incidents', incident.id, function (cur) {
      cur.status = 'Dispatched';
      cur.assignedTeamId = team.id;
      cur.dispatchedAt = nowIso;
      cur.notes = cur.notes || [];
      cur.notes.push({
        timestamp: nowIso,
        author: actorName + ' (' + actorRole + ')',
        text: 'Dispatched ' + team.name + ' (' + team.specialisation + ') to incident.'
      });
      return cur;
    });

    Storage.addAuditLog({
      action: 'ASSIGN_TEAM',
      entityType: 'incident',
      entityId: incident.id,
      summary: 'Assigned ' + team.name + ' (' + team.id + ') and moved status to Dispatched.',
      actorName: actorName,
      actorRole: actorRole,
      actorEmail: actorEmail
    });

    if (Notifications) {
      Notifications.createNotification({
        type: 'assignment',
        title: 'Team Dispatched: ' + incident.id,
        message: team.name + ' assigned to ' + incident.title + '.',
        incidentId: incident.id
      });
    }

    return { ok: true, team: team, incident: incident };
  }

  function initTeamsPage() {
    var Auth = global.ResqAuth;
    var Api = global.ResqApi;
    var Utils = global.ResqUtils;
    var cachedTeams = [];
    var cachedIncidents = [];

    var user = Auth.initAppShell({
      pageName: 'teams.html',
      title: 'Response Team Management',
      subtitle: 'Monitor team readiness and dispatch specialized NYC units'
    });
    if (!user) return;

    var isCoordinator = user.role === 'coordinator';
    var dispatchPanel = document.getElementById('coordinatorDispatchPanel');
    var incidentSelect = document.getElementById('dispatchIncidentSelect');
    var specFilter = document.getElementById('teamSpecFilter');
    var availFilter = document.getElementById('teamAvailFilter');

    if (dispatchPanel) {
      dispatchPanel.classList.toggle('hidden', !isCoordinator);
    }

    function populatePendingIncidentsDropdown() {
      if (!incidentSelect) return;
      var currentVal = incidentSelect.value;
      var pending = cachedIncidents
        .filter(function (i) { return i.status === 'Reported'; })
        .sort(function (a, b) { return (b.priorityScore || 0) - (a.priorityScore || 0); });

      if (pending.length === 0) {
        incidentSelect.innerHTML = '<option value="">No unassigned Reported incidents</option>';
        return;
      }

      incidentSelect.innerHTML = pending.map(function (inc) {
        return '<option value="' + Utils.escapeHtml(inc.id) + '">' +
          Utils.escapeHtml(inc.id) + ' [' + Utils.escapeHtml(inc.severity) + ' · Score ' + inc.priorityScore + '] — ' +
          Utils.escapeHtml(inc.title) + ' (' + Utils.escapeHtml(inc.category) + ')' +
        '</option>';
      }).join('');

      if (currentVal && pending.some(function (i) { return i.id === currentVal; })) {
        incidentSelect.value = currentVal;
      }
    }

    function renderTeamsGrid() {
      var teams = cachedTeams;
      var incidents = cachedIncidents;
      var incMap = {};
      incidents.forEach(function (i) { incMap[i.id] = i; });

      var selectedIncId = incidentSelect ? incidentSelect.value : '';
      var selectedInc = selectedIncId ? incMap[selectedIncId] : null;
      var recommendedSpecs = selectedInc ? (Utils.CATEGORY_SPECIALIZATION_MAP[selectedInc.category] || []) : [];

      var specVal = specFilter ? specFilter.value : 'all';
      var availVal = availFilter ? availFilter.value : 'all';

      var filtered = teams.filter(function (t) {
        if (specVal !== 'all' && t.specialisation !== specVal) return false;
        if (availVal !== 'all' && t.availability !== availVal) return false;
        return true;
      });

      // Rank recommended available teams first when an incident is selected
      filtered.sort(function (a, b) {
        var aRec = (a.availability === 'Available' && recommendedSpecs.indexOf(a.specialisation) !== -1) ? 2 : (a.availability === 'Available' ? 1 : 0);
        var bRec = (b.availability === 'Available' && recommendedSpecs.indexOf(b.specialisation) !== -1) ? 2 : (b.availability === 'Available' ? 1 : 0);
        return bRec - aRec;
      });

      var grid = document.getElementById('teamsGridContainer');
      if (!grid) return;

      if (filtered.length === 0) {
        grid.innerHTML =
          '<div class="card empty-state">' +
            '<i data-lucide="users"></i>' +
            '<p>No response teams match the selected filters.</p>' +
          '</div>';
        Utils.renderIcons();
        return;
      }

      grid.innerHTML = filtered.map(function (t) {
        var isAvailable = t.availability === 'Available';
        var isRecommended = isCoordinator && selectedInc && isAvailable && recommendedSpecs.indexOf(t.specialisation) !== -1;
        var assignedInc = t.currentIncidentId ? incMap[t.currentIncidentId] : null;

        var assignBtnHtml = '';
        if (isCoordinator) {
          if (!selectedInc) {
            assignBtnHtml = '<button type="button" class="btn btn-secondary btn-sm" disabled>No Pending Incident</button>';
          } else if (!isAvailable) {
            assignBtnHtml = '<button type="button" class="btn btn-secondary btn-sm" disabled title="Busy teams cannot take another incident">Busy on ' + Utils.escapeHtml(t.currentIncidentId || 'mission') + '</button>';
          } else {
            assignBtnHtml = '<button type="button" class="btn btn-primary btn-sm" data-assign-team="' + Utils.escapeHtml(t.id) + '">Assign to ' + Utils.escapeHtml(selectedInc.id) + '</button>';
          }
        }

        return (
          '<article class="team-card' + (isRecommended ? ' team-recommended' : '') + '">' +
            '<div class="flex justify-between items-center gap-1">' +
              '<span class="mono text-xs text-muted">' + Utils.escapeHtml(t.id) + ' · ' + Utils.escapeHtml(t.baseBorough) + '</span>' +
              Utils.availabilityBadgeHtml(t.availability) +
            '</div>' +
            '<div class="flex justify-between items-center gap-1 flex-wrap">' +
              '<h3 style="font-size:1.05rem;">' + Utils.escapeHtml(t.name) + '</h3>' +
              (isRecommended ? '<span class="badge badge-resolved">Recommended Match</span>' : '') +
            '</div>' +
            '<div class="text-sm text-muted">' +
              '<div><strong>Specialisation:</strong> ' + Utils.escapeHtml(t.specialisation) + '</div>' +
              '<div><strong>Personnel:</strong> ' + t.membersCount + ' responders · <strong>Completed:</strong> ' + t.completedMissions + ' missions</div>' +
              '<div class="mt-1"><strong>Current Assignment:</strong> ' +
                (assignedInc
                  ? '<a href="tracking.html?id=' + encodeURIComponent(assignedInc.id) + '">' + Utils.escapeHtml(assignedInc.id) + ' — ' + Utils.escapeHtml(assignedInc.title) + '</a>'
                  : 'Standing by (Ready for dispatch)') +
              '</div>' +
            '</div>' +
            (assignBtnHtml ? '<div class="mt-1">' + assignBtnHtml + '</div>' : '') +
          '</article>'
        );
      }).join('');

      var assignBtns = grid.querySelectorAll('[data-assign-team]');
      for (var i = 0; i < assignBtns.length; i++) {
        assignBtns[i].addEventListener('click', async function () {
          var teamId = this.getAttribute('data-assign-team');
          var incId = incidentSelect ? incidentSelect.value : '';
          var res = await assignTeamToIncident(teamId, incId, user);
          if (!res || !res.ok) {
            Utils.showToast('Dispatch Blocked', (res && res.error) || 'Could not assign team.', 'warning');
          } else {
            Utils.showToast('Team Dispatched', teamId + ' assigned to ' + incId + '.', 'success');
            await loadAndRenderTeams();
          }
        });
      }

      Utils.renderIcons();
    }

    async function loadAndRenderTeams() {
      try {
        var results = await Promise.all([Api.get('/teams'), Api.get('/incidents')]);
        var teamsRes = results[0];
        var incRes = results[1];
        cachedTeams = teamsRes && teamsRes.ok && Array.isArray(teamsRes.teams) ? teamsRes.teams : [];
        cachedIncidents = incRes && incRes.ok && Array.isArray(incRes.incidents) ? incRes.incidents : [];
        populatePendingIncidentsDropdown();
        renderTeamsGrid();
      } catch (err) {
        Utils.showToast('Server Error', 'Could not load teams from backend.', 'warning');
      }
    }

    if (incidentSelect) incidentSelect.addEventListener('change', renderTeamsGrid);
    if (specFilter) specFilter.addEventListener('change', renderTeamsGrid);
    if (availFilter) availFilter.addEventListener('change', renderTeamsGrid);

    loadAndRenderTeams();
  }

  global.ResqTeamsPage = {
    init: initTeamsPage,
    assignTeamToIncident: assignTeamToIncident
  };
})(typeof window !== 'undefined' ? window : global);
