/**
 * RESQNET — Analytics Dashboard Controller (analytics.html)
 * Computes all metrics dynamically from LocalStorage with date-range & borough filters,
 * Chart.js visualizations, empty-data state handling, and CSV export.
 */
(function (global) {
  'use strict';

  var charts = {};

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      delete charts[key];
    }
  }

  function initAnalyticsPage() {
    var Auth = global.ResqAuth;
    var Api = global.ResqApi;
    var Utils = global.ResqUtils;
    var cachedIncidents = [];
    var cachedTeams = [];

    var user = Auth.initAppShell({
      pageName: 'analytics.html',
      title: 'Operational Analytics',
      subtitle: 'Response times, severity distribution, borough hotspots, and team workload'
    });
    if (!user) return;

    var rangeFilter = document.getElementById('analyticsRangeFilter');
    var boroughFilter = document.getElementById('analyticsBoroughFilter');
    var exportBtn = document.getElementById('analyticsExportCsvBtn');

    function getFilteredIncidents() {
      var incidents = cachedIncidents.filter(function (i) { return i.status !== 'Merged'; });
      var range = rangeFilter ? rangeFilter.value : 'all';
      var borough = boroughFilter ? boroughFilter.value : 'all';
      var now = Date.now();
      var cutoffMs = 0;
      if (range === '24h') cutoffMs = now - 24 * 3600000;
      else if (range === '7d') cutoffMs = now - 7 * 24 * 3600000;
      else if (range === '30d') cutoffMs = now - 30 * 24 * 3600000;

      return incidents.filter(function (inc) {
        if (borough !== 'all' && inc.borough !== borough) return false;
        if (cutoffMs > 0) {
          var t = new Date(inc.reportedAt).getTime();
          if (isNaN(t) || t < cutoffMs) return false;
        }
        return true;
      });
    }

    function renderAnalytics() {
      var incidents = getFilteredIncidents();
      var teams = cachedTeams;
      var emptyBanner = document.getElementById('analyticsEmptyState');
      var chartsGrid = document.getElementById('analyticsChartsContainer');

      // Calculate KPI metrics safely (handling empty sets without misleading numbers)
      var total = incidents.length;
      var resolved = incidents.filter(function (i) { return i.status === 'Resolved'; });
      var resolutionRate = total > 0 ? Math.round((resolved.length / total) * 100) + '%' : 'N/A';

      var dispatchDurations = [];
      var resolveDurations = [];
      incidents.forEach(function (i) {
        if (i.reportedAt && i.dispatchedAt) {
          dispatchDurations.push(Utils.minutesBetween(i.reportedAt, i.dispatchedAt));
        }
        if (i.reportedAt && i.resolvedAt) {
          resolveDurations.push(Utils.minutesBetween(i.reportedAt, i.resolvedAt));
        }
      });

      var avgDispatch = dispatchDurations.length > 0
        ? Utils.formatDurationMinutes(dispatchDurations.reduce(function (a, b) { return a + b; }, 0) / dispatchDurations.length)
        : 'N/A';
      var avgResolution = resolveDurations.length > 0
        ? Utils.formatDurationMinutes(resolveDurations.reduce(function (a, b) { return a + b; }, 0) / resolveDurations.length)
        : 'N/A';

      document.getElementById('anaTotalCount').textContent = String(total);
      document.getElementById('anaResolutionRate').textContent = resolutionRate;
      document.getElementById('anaAvgDispatch').textContent = avgDispatch;
      document.getElementById('anaAvgResolution').textContent = avgResolution;

      if (total === 0) {
        if (emptyBanner) emptyBanner.classList.remove('hidden');
        if (chartsGrid) chartsGrid.classList.add('hidden');
        Object.keys(charts).forEach(destroyChart);
        Utils.renderIcons();
        return;
      }

      if (emptyBanner) emptyBanner.classList.add('hidden');
      if (chartsGrid) chartsGrid.classList.remove('hidden');

      if (typeof global.Chart === 'undefined') {
        if (chartsGrid) {
          chartsGrid.innerHTML = '<div class="card empty-state"><p>Chart.js library unavailable offline.</p></div>';
        }
        return;
      }

      renderCategoryChart(incidents);
      renderSeverityChart(incidents);
      renderBoroughChart(incidents);
      renderActiveVsResolvedChart(incidents);
      renderTrendChart(incidents);
      renderWorkloadChart(teams);
    }

    function commonOptions() {
      return {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#cbd5e1', boxWidth: 12 } }
        },
        scales: {
          x: { ticks: { color: '#94a3b8' }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color: '#94a3b8', stepSize: 1 }, grid: { color: 'rgba(148,163,184,0.1)' } }
        }
      };
    }

    function renderCategoryChart(incidents) {
      destroyChart('category');
      var counts = {};
      Utils.CATEGORIES.forEach(function (c) { counts[c] = 0; });
      incidents.forEach(function (i) {
        if (Object.prototype.hasOwnProperty.call(counts, i.category)) counts[i.category]++;
      });
      charts.category = new global.Chart(document.getElementById('chartByCategory'), {
        type: 'bar',
        data: {
          labels: Object.keys(counts),
          datasets: [{
            label: 'Incidents',
            data: Object.values(counts),
            backgroundColor: '#3b82f6',
            borderRadius: 6
          }]
        },
        options: commonOptions()
      });
    }

    function renderSeverityChart(incidents) {
      destroyChart('severity');
      var counts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
      incidents.forEach(function (i) {
        if (Object.prototype.hasOwnProperty.call(counts, i.severity)) counts[i.severity]++;
      });
      charts.severity = new global.Chart(document.getElementById('chartBySeverity'), {
        type: 'doughnut',
        data: {
          labels: ['Critical', 'High', 'Medium', 'Low'],
          datasets: [{
            data: [counts.Critical, counts.High, counts.Medium, counts.Low],
            backgroundColor: ['#ef4444', '#f97316', '#eab308', '#38bdf8'],
            borderColor: '#0b1324',
            borderWidth: 2
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { color: '#cbd5e1' } } }
        }
      });
    }

    function renderBoroughChart(incidents) {
      destroyChart('borough');
      var counts = {};
      Object.keys(Utils.BOROUGHS).forEach(function (b) { counts[b] = 0; });
      incidents.forEach(function (i) {
        if (Object.prototype.hasOwnProperty.call(counts, i.borough)) counts[i.borough]++;
      });
      charts.borough = new global.Chart(document.getElementById('chartByBorough'), {
        type: 'bar',
        data: {
          labels: Object.keys(counts),
          datasets: [{
            label: 'Incidents by Borough',
            data: Object.values(counts),
            backgroundColor: '#38bdf8',
            borderRadius: 6
          }]
        },
        options: commonOptions()
      });
    }

    function renderActiveVsResolvedChart(incidents) {
      destroyChart('activeResolved');
      var active = incidents.filter(function (i) { return i.status !== 'Resolved'; }).length;
      var resolved = incidents.filter(function (i) { return i.status === 'Resolved'; }).length;
      charts.activeResolved = new global.Chart(document.getElementById('chartActiveResolved'), {
        type: 'pie',
        data: {
          labels: ['Active', 'Resolved'],
          datasets: [{
            data: [active, resolved],
            backgroundColor: ['#f97316', '#22c55e'],
            borderColor: '#0b1324',
            borderWidth: 2
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { color: '#cbd5e1' } } }
        }
      });
    }

    function renderTrendChart(incidents) {
      destroyChart('trend');
      var dayBuckets = {};
      incidents.forEach(function (i) {
        var dayKey = i.reportedAt ? i.reportedAt.slice(0, 10) : 'Unknown';
        dayBuckets[dayKey] = (dayBuckets[dayKey] || 0) + 1;
      });
      var sortedDays = Object.keys(dayBuckets).sort();
      charts.trend = new global.Chart(document.getElementById('chartDailyTrends'), {
        type: 'line',
        data: {
          labels: sortedDays,
          datasets: [{
            label: 'Incidents Reported',
            data: sortedDays.map(function (d) { return dayBuckets[d]; }),
            borderColor: '#38bdf8',
            backgroundColor: 'rgba(56, 189, 248, 0.16)',
            fill: true,
            tension: 0.3
          }]
        },
        options: commonOptions()
      });
    }

    function renderWorkloadChart(teams) {
      destroyChart('workload');
      charts.workload = new global.Chart(document.getElementById('chartTeamWorkload'), {
        type: 'bar',
        data: {
          labels: teams.map(function (t) { return t.name; }),
          datasets: [
            {
              label: 'Completed Missions',
              data: teams.map(function (t) { return t.completedMissions || 0; }),
              backgroundColor: '#22c55e',
              borderRadius: 4
            },
            {
              label: 'Active Assignment',
              data: teams.map(function (t) { return t.availability === 'Busy' ? 1 : 0; }),
              backgroundColor: '#f97316',
              borderRadius: 4
            }
          ]
        },
        options: commonOptions()
      });
    }

    if (rangeFilter) rangeFilter.addEventListener('change', renderAnalytics);
    if (boroughFilter) boroughFilter.addEventListener('change', renderAnalytics);
    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        var filtered = getFilteredIncidents();
        var teamsMap = {};
        cachedTeams.forEach(function (t) { teamsMap[t.id] = t; });
        Utils.exportIncidentsCsv(filtered, teamsMap);
        Utils.showToast('CSV Exported', filtered.length + ' analytics incident rows exported.', 'success');
      });
    }

    async function loadAnalytics() {
      try {
        var results = await Promise.all([Api.get('/incidents'), Api.get('/teams')]);
        cachedIncidents = results[0] && results[0].ok && Array.isArray(results[0].incidents) ? results[0].incidents : [];
        cachedTeams = results[1] && results[1].ok && Array.isArray(results[1].teams) ? results[1].teams : [];
        renderAnalytics();
      } catch (err) {
        Utils.showToast('Server Error', 'Could not load analytics from backend.', 'warning');
      }
    }

    loadAnalytics();
  }

  global.ResqAnalyticsPage = { init: initAnalyticsPage };
})(typeof window !== 'undefined' ? window : global);
