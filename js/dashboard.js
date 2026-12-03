/**
 * RESQNET — Main Command Dashboard Controller (dashboard.html)
 * Dynamically computes all KPIs, charts, priority queue, team availability,
 * map markers, and recent notifications from LocalStorage.
 */
(function (global) {
  'use strict';

  var severityChartInstance = null;
  var statusChartInstance = null;

  function initDashboardPage() {
    var Auth = global.ResqAuth;
    var Api = global.ResqApi;
    var Utils = global.ResqUtils;
    var MapMod = global.ResqMap;
    var cachedIncidents = [];

    var user = Auth.initAppShell({
      pageName: 'dashboard.html',
      title: 'Command Dashboard',
      subtitle: 'Centralized NYC emergency operations overview (Simulation)'
    });
    if (!user) return;

    var mapFilterSev = document.getElementById('dashMapSeverityFilter');
    var mapFilterStatus = document.getElementById('dashMapStatusFilter');
    var tabAlertsBtn = document.getElementById('dashTabAlerts');
    var tabActivityBtn = document.getElementById('dashTabActivity');
    var chartsDetails = document.getElementById('dashChartsDetails');

    var dashMap = MapMod ? MapMod.createIncidentMap({
      containerId: 'dashboardMap',
      onSelectBorough: function (borough) {
        Utils.showToast('Borough Selected', 'Viewing incidents in ' + borough, 'info');
      }
    }) : null;

    function buildTeamsMap(teams) {
      var map = {};
      teams.forEach(function (t) { map[t.id] = t; });
      return map;
    }

    async function renderAll() {
      renderQuickActions(user);
      var res;
      try {
        res = await Api.get('/dashboard');
      } catch (err) {
        Utils.showToast('Server Error', 'Could not reach backend API (http://localhost:5000).', 'warning');
        return;
      }

      if (!res || !res.ok) {
        Utils.showToast('Dashboard Error', (res && res.error) || 'Failed to load dashboard.', 'warning');
        return;
      }

      var incidents = (res.incidents || []).filter(function (i) { return i.status !== 'Merged'; });
      cachedIncidents = incidents;
      var teams = res.teams || [];
      var notifications = res.notifications || [];
      var auditLogs = res.auditLogs || [];
      var teamsMap = buildTeamsMap(teams);

      renderKpis(incidents, teams);
      renderPriorityList(incidents, teamsMap);
      renderTeamOverview(teams, incidents);
      renderRecentActivity(auditLogs, notifications);
      renderCharts(incidents);
      renderFilteredMap(incidents, teamsMap);
      Utils.renderIcons();
    }

    function renderQuickActions(currentUser) {
      var welcomeEl = document.getElementById('dashWelcomeText');
      if (welcomeEl && currentUser) {
        var roleLabel = currentUser.role === 'coordinator' ? 'Emergency Coordinator' : 'Response Team';
        welcomeEl.textContent = 'Welcome, ' + currentUser.name + ' · ' + roleLabel;
      }

      var viewAllBtn = document.getElementById('dashViewAllIncBtn');
      if (viewAllBtn && currentUser && currentUser.role !== 'coordinator') {
        viewAllBtn.href = 'tracking.html';
        viewAllBtn.textContent = 'My Incidents';
      }

      var wrap = document.getElementById('dashQuickActions');
      if (!wrap) return;
      if (currentUser.role === 'coordinator') {
        wrap.innerHTML =
          '<a class="btn btn-danger btn-sm" href="report.html"><i data-lucide="siren"></i> Report Emergency</a>' +
          '<a class="btn btn-primary btn-sm" href="incidents.html"><i data-lucide="list-ordered"></i> Priority Board</a>' +
          '<a class="btn btn-secondary btn-sm" href="teams.html"><i data-lucide="users"></i> Dispatch Teams</a>' +
          '<a class="btn btn-secondary btn-sm" href="analytics.html"><i data-lucide="bar-chart-3"></i> Analytics</a>';
      } else {
        wrap.innerHTML =
          '<a class="btn btn-primary btn-sm" href="tracking.html"><i data-lucide="activity"></i> My Assigned Incidents</a>' +
          '<a class="btn btn-secondary btn-sm" href="teams.html"><i data-lucide="users"></i> Team Status</a>' +
          '<a class="btn btn-secondary btn-sm" href="notifications.html"><i data-lucide="bell"></i> View Alerts</a>';
      }
    }

    function renderKpis(incidents, teams) {
      var total = incidents.length;
      var active = incidents.filter(function (i) { return i.status !== 'Resolved'; });
      var criticalActive = active.filter(function (i) { return i.severity === 'Critical'; });
      var resolved = incidents.filter(function (i) { return i.status === 'Resolved'; });
      var availableTeams = teams.filter(function (t) { return t.availability === 'Available'; });
      var busyTeams = teams.filter(function (t) { return t.availability === 'Busy'; });

      var dispatchMins = [];
      incidents.forEach(function (inc) {
        if (inc.reportedAt && inc.dispatchedAt) {
          dispatchMins.push(Utils.minutesBetween(inc.reportedAt, inc.dispatchedAt));
        }
      });
      var avgResponse = dispatchMins.length
        ? Utils.formatDurationMinutes(dispatchMins.reduce(function (a, b) { return a + b; }, 0) / dispatchMins.length)
        : '—';

      setText('kpiActiveEmergencies', active.length);
      setText('kpiTotalMeta', 'Out of ' + total + ' total reported');
      setText('kpiCriticalIncidents', criticalActive.length);
      setText('kpiAvailableTeams', availableTeams.length + '/' + teams.length);
      setText('kpiTeamsMeta', busyTeams.length + ' busy on active missions');
      setText('kpiResolvedIncidents', resolved.length);
      setText('kpiAvgResponseMeta', 'Avg dispatch: ' + avgResponse);
    }

    function setText(id, val) {
      var el = document.getElementById(id);
      if (el) el.textContent = String(val);
    }

    function renderPriorityList(incidents, teamsMap) {
      var container = document.getElementById('dashPriorityList');
      if (!container) return;

      var active = incidents
        .filter(function (i) { return i.status !== 'Resolved'; })
        .sort(function (a, b) { return (b.priorityScore || 0) - (a.priorityScore || 0); })
        .slice(0, 5);

      if (active.length === 0) {
        container.innerHTML =
          '<div class="empty-state">' +
            '<i data-lucide="shield-check"></i>' +
            '<p>No active emergencies in the queue.</p>' +
          '</div>';
        return;
      }

      container.innerHTML = active.map(function (inc) {
        var teamName = inc.assignedTeamId && teamsMap[inc.assignedTeamId]
          ? teamsMap[inc.assignedTeamId].name
          : 'Unassigned';
        return (
          '<div class="demo-cred-card" style="' + (inc.severity === 'Critical' ? 'border-color:var(--color-critical-border);' : '') + '">' +
            '<div style="min-width:0;">' +
              '<div class="flex items-center gap-1 flex-wrap">' +
                '<span class="mono text-xs text-muted">' + Utils.escapeHtml(inc.id) + '</span>' +
                Utils.severityBadgeHtml(inc.severity) +
                Utils.statusBadgeHtml(inc.status) +
              '</div>' +
              '<div style="font-weight:700;margin-top:4px;">' + Utils.escapeHtml(inc.title) + '</div>' +
              '<div class="text-xs text-muted">' + Utils.escapeHtml(inc.borough) + ' · ' + Utils.escapeHtml(inc.location) + ' · Team: ' + Utils.escapeHtml(teamName) + '</div>' +
            '</div>' +
            '<div style="text-align:right;flex-shrink:0;">' +
              '<div class="priority-pill">Score ' + inc.priorityScore + '</div>' +
              '<div class="mt-1"><a class="btn btn-secondary btn-sm" href="tracking.html?id=' + encodeURIComponent(inc.id) + '">Inspect</a></div>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }

    function renderTeamOverview(teams, incidents) {
      var container = document.getElementById('dashTeamOverview');
      if (!container) return;
      var incMap = {};
      incidents.forEach(function (i) { incMap[i.id] = i; });

      container.innerHTML = teams.map(function (t) {
        var assignmentText = t.currentIncidentId && incMap[t.currentIncidentId]
          ? t.currentIncidentId + ' — ' + incMap[t.currentIncidentId].title
          : 'Standing by in ' + t.baseBorough;
        return (
          '<div class="flex justify-between items-center gap-1" style="padding:0.65rem 0;border-bottom:1px solid var(--border-subtle);">' +
            '<div style="min-width:0;">' +
              '<div style="font-weight:600;font-size:0.88rem;">' + Utils.escapeHtml(t.name) + '</div>' +
              '<div class="text-xs text-muted">' + Utils.escapeHtml(t.specialisation) + ' · ' + Utils.escapeHtml(assignmentText) + '</div>' +
            '</div>' +
            Utils.availabilityBadgeHtml(t.availability) +
          '</div>'
        );
      }).join('');
    }

    function renderRecentActivity(auditLogs, notifications) {
      var actEl = document.getElementById('dashRecentActivity');
      if (actEl) {
        if (auditLogs.length === 0) {
          actEl.innerHTML = '<div class="empty-state"><p>No recent activity recorded.</p></div>';
        } else {
          actEl.innerHTML = '<div class="timeline">' + auditLogs.slice(0, 5).map(function (log) {
            return (
              '<div class="timeline-item">' +
                '<div class="text-sm"><strong>' + Utils.escapeHtml(log.entityId) + '</strong> — ' + Utils.escapeHtml(log.summary) + '</div>' +
                '<div class="text-xs text-muted">' + Utils.escapeHtml(log.actorName) + ' · ' + Utils.escapeHtml(Utils.formatTimeAgo(log.timestamp)) + '</div>' +
              '</div>'
            );
          }).join('') + '</div>';
        }
      }

      var ntfEl = document.getElementById('dashRecentNotifications');
      if (ntfEl) {
        if (notifications.length === 0) {
          ntfEl.innerHTML = '<div class="empty-state"><p>No recent alerts.</p></div>';
        } else {
          ntfEl.innerHTML = notifications.slice(0, 4).map(function (n) {
            return (
              '<div class="notif-item' + (n.read ? '' : ' unread') + '" style="border-radius:var(--radius-sm);margin-bottom:0.4rem;">' +
                '<div class="flex justify-between items-center gap-1">' +
                  '<strong>' + Utils.escapeHtml(n.title) + '</strong>' +
                  '<span class="text-xs text-muted">' + Utils.escapeHtml(Utils.formatTimeAgo(n.timestamp)) + '</span>' +
                '</div>' +
                '<div class="text-xs text-muted">' + Utils.escapeHtml(n.message) + '</div>' +
              '</div>'
            );
          }).join('');
        }
      }
    }

    function renderCharts(incidents) {
      if (typeof global.Chart === 'undefined') {
        var sevFb = document.getElementById('dashSeverityChartWrap');
        var stFb = document.getElementById('dashStatusChartWrap');
        if (sevFb) sevFb.innerHTML = '<div class="empty-state"><p>Chart.js library unavailable offline.</p></div>';
        if (stFb) stFb.innerHTML = '<div class="empty-state"><p>Chart.js library unavailable offline.</p></div>';
        return;
      }

      var sevCounts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
      var statusCounts = { Reported: 0, Dispatched: 0, 'In Progress': 0, Resolved: 0 };

      incidents.forEach(function (i) {
        if (Object.prototype.hasOwnProperty.call(sevCounts, i.severity)) sevCounts[i.severity]++;
        if (Object.prototype.hasOwnProperty.call(statusCounts, i.status)) statusCounts[i.status]++;
      });

      var sevCanvas = document.getElementById('dashSeverityChart');
      if (sevCanvas) {
        if (severityChartInstance) severityChartInstance.destroy();
        severityChartInstance = new global.Chart(sevCanvas, {
          type: 'doughnut',
          data: {
            labels: ['Critical', 'High', 'Medium', 'Low'],
            datasets: [{
              data: [sevCounts.Critical, sevCounts.High, sevCounts.Medium, sevCounts.Low],
              backgroundColor: ['#ef4444', '#f97316', '#eab308', '#38bdf8'],
              borderColor: '#0b1324',
              borderWidth: 2
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'bottom', labels: { color: '#cbd5e1', boxWidth: 12 } }
            }
          }
        });
      }

      var stCanvas = document.getElementById('dashStatusChart');
      if (stCanvas) {
        if (statusChartInstance) statusChartInstance.destroy();
        statusChartInstance = new global.Chart(stCanvas, {
          type: 'bar',
          data: {
            labels: ['Reported', 'Dispatched', 'In Progress', 'Resolved'],
            datasets: [{
              label: 'Incidents',
              data: [statusCounts.Reported, statusCounts.Dispatched, statusCounts['In Progress'], statusCounts.Resolved],
              backgroundColor: ['#64748b', '#3b82f6', '#f97316', '#22c55e'],
              borderRadius: 6
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { ticks: { color: '#94a3b8' }, grid: { display: false } },
              y: { beginAtZero: true, ticks: { color: '#94a3b8', stepSize: 1 }, grid: { color: 'rgba(148,163,184,0.1)' } }
            }
          }
        });
      }
    }

    function renderFilteredMap(incidents, teamsMap) {
      if (!dashMap) return;
      var sevVal = mapFilterSev ? mapFilterSev.value : 'all';
      var stVal = mapFilterStatus ? mapFilterStatus.value : 'all';
      var filtered = incidents.filter(function (i) {
        if (sevVal !== 'all' && i.severity !== sevVal) return false;
        if (stVal !== 'all' && i.status !== stVal) return false;
        return true;
      });
      dashMap.renderMarkers(filtered, teamsMap);
    }

    if (mapFilterSev) mapFilterSev.addEventListener('change', renderAll);
    if (mapFilterStatus) mapFilterStatus.addEventListener('change', renderAll);

    if (tabAlertsBtn && tabActivityBtn) {
      var ntfBox = document.getElementById('dashRecentNotifications');
      var actBox = document.getElementById('dashRecentActivity');
      tabAlertsBtn.addEventListener('click', function () {
        tabAlertsBtn.className = 'btn btn-primary btn-sm';
        tabActivityBtn.className = 'btn btn-secondary btn-sm';
        if (ntfBox) ntfBox.classList.remove('hidden');
        if (actBox) actBox.classList.add('hidden');
      });
      tabActivityBtn.addEventListener('click', function () {
        tabActivityBtn.className = 'btn btn-primary btn-sm';
        tabAlertsBtn.className = 'btn btn-secondary btn-sm';
        if (actBox) actBox.classList.remove('hidden');
        if (ntfBox) ntfBox.classList.add('hidden');
      });
    }

    if (chartsDetails) {
      chartsDetails.addEventListener('toggle', function () {
        if (chartsDetails.open) {
          renderCharts(cachedIncidents);
        }
      });
    }

    global.addEventListener('resqnet:data-changed', renderAll);
    renderAll();
  }

  global.ResqDashboardPage = { init: initDashboardPage };
})(typeof window !== 'undefined' ? window : global);
