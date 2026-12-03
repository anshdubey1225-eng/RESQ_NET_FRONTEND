/**
 * RESQNET — Interactive NYC Emergency Map (Leaflet.js + OpenStreetMap)
 * Includes severity color-coded markers, incident popups, marker filtering,
 * borough concentration overview, location picker, and offline tile fallback.
 */
(function (global) {
  'use strict';

  function createIncidentMap(options) {
    var opts = options || {};
    var Utils = global.ResqUtils;
    var container = document.getElementById(opts.containerId);
    if (!container) return null;

    var map = null;
    var markersLayer = null;
    var pickerMarker = null;
    var tileErrorCount = 0;
    var fallbackActive = false;
    var lastIncidents = [];
    var lastTeamsMap = {};

    var fallbackEl = document.createElement('div');
    fallbackEl.className = 'map-fallback hidden';
    container.appendChild(fallbackEl);

    function showFallback(reason) {
      fallbackActive = true;
      fallbackEl.classList.remove('hidden');
      renderFallbackContent(reason);
    }

    function hideFallback() {
      if (typeof global.L === 'undefined') return;
      fallbackActive = false;
      fallbackEl.classList.add('hidden');
    }

    function renderFallbackContent(reason) {
      var counts = {};
      Object.keys(Utils.BOROUGHS).forEach(function (b) {
        counts[b] = { total: 0, critical: 0, active: 0 };
      });
      lastIncidents.forEach(function (inc) {
        if (!counts[inc.borough]) return;
        counts[inc.borough].total++;
        if (inc.status !== 'Resolved' && inc.status !== 'Merged') counts[inc.borough].active++;
        if (inc.severity === 'Critical' && inc.status !== 'Resolved') counts[inc.borough].critical++;
      });

      var headerNote = reason || 'OpenStreetMap tiles unavailable — using interactive NYC Borough Tactical Grid fallback.';
      var tilesHtml = Object.keys(Utils.BOROUGHS).map(function (b) {
        var info = counts[b];
        var coords = Utils.BOROUGHS[b];
        return (
          '<button type="button" class="borough-tile" data-fallback-borough="' + Utils.escapeHtml(b) + '">' +
            '<div class="flex justify-between items-center">' +
              '<strong>' + Utils.escapeHtml(b) + '</strong>' +
              '<span class="mono text-xs text-muted">' + coords.code + '</span>' +
            '</div>' +
            '<div class="text-xs text-muted mt-1">' +
              info.active + ' active · ' +
              '<span style="color:#fca5a5;">' + info.critical + ' critical</span>' +
            '</div>' +
          '</button>'
        );
      }).join('');

      fallbackEl.innerHTML =
        '<div class="flex justify-between items-center gap-1 flex-wrap">' +
          '<span class="text-xs" style="color:#fde68a;">' + Utils.escapeHtml(headerNote) + '</span>' +
          (typeof global.L !== 'undefined'
            ? '<button type="button" class="btn btn-secondary btn-sm" data-retry-osm>Retry Map Tiles</button>'
            : '') +
        '</div>' +
        '<div class="borough-grid-map">' + tilesHtml + '</div>' +
        '<p class="text-xs text-muted mt-1">' +
          (opts.pickerMode
            ? 'Click a borough tile above to set simulated NYC coordinates.'
            : 'Click a borough tile to filter incidents or view active counts.') +
        '</p>';

      var retryBtn = fallbackEl.querySelector('[data-retry-osm]');
      if (retryBtn) {
        retryBtn.addEventListener('click', function () {
          tileErrorCount = 0;
          hideFallback();
        });
      }

      var bBtns = fallbackEl.querySelectorAll('[data-fallback-borough]');
      for (var i = 0; i < bBtns.length; i++) {
        bBtns[i].addEventListener('click', function () {
          var bName = this.getAttribute('data-fallback-borough');
          var coords = Utils.BOROUGHS[bName];
          if (opts.pickerMode && typeof opts.onPickLocation === 'function' && coords) {
            opts.onPickLocation(coords.lat, coords.lng, bName);
          } else if (typeof opts.onSelectBorough === 'function') {
            opts.onSelectBorough(bName);
          }
        });
      }
    }

    // Initialize Leaflet map if library is available
    if (typeof global.L !== 'undefined') {
      try {
        map = global.L.map(container, {
          center: [40.7282, -73.9442],
          zoom: 11,
          zoomControl: true
        });

        var tileLayer = global.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 18,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
        });

        tileLayer.on('tileerror', function () {
          tileErrorCount++;
          if (tileErrorCount >= 4 && !fallbackActive) {
            showFallback('Map tiles could not be loaded (offline or blocked). Showing NYC Borough Grid fallback.');
          }
        });

        tileLayer.addTo(map);
        markersLayer = global.L.layerGroup().addTo(map);

        if (opts.pickerMode) {
          map.on('click', function (e) {
            setPickerPoint(e.latlng.lat, e.latlng.lng);
            if (typeof opts.onPickLocation === 'function') {
              opts.onPickLocation(e.latlng.lat, e.latlng.lng);
            }
          });
        }
      } catch (err) {
        console.warn('Leaflet initialization failed, switching to fallback:', err);
        showFallback('Interactive map engine unavailable. Showing NYC Borough Grid fallback.');
      }
    } else {
      showFallback('Leaflet library not loaded. Showing NYC Borough Grid fallback.');
    }

    function setPickerPoint(lat, lng) {
      if (!map || typeof global.L === 'undefined') return;
      if (pickerMarker) {
        pickerMarker.setLatLng([lat, lng]);
      } else {
        pickerMarker = global.L.marker([lat, lng]).addTo(map);
      }
      map.setView([lat, lng], Math.max(map.getZoom(), 12));
    }

    function renderMarkers(incidents, teamsMap) {
      lastIncidents = incidents || [];
      lastTeamsMap = teamsMap || {};

      if (fallbackActive) {
        renderFallbackContent();
      }

      if (opts.boroughOverviewId) {
        renderBoroughOverview(opts.boroughOverviewId, lastIncidents);
      }

      if (!map || !markersLayer || typeof global.L === 'undefined') return;
      markersLayer.clearLayers();

      lastIncidents.forEach(function (inc) {
        if (typeof inc.lat !== 'number' || typeof inc.lng !== 'number' || isNaN(inc.lat) || isNaN(inc.lng)) {
          return;
        }
        var isResolved = inc.status === 'Resolved';
        var color = isResolved ? '#22c55e' : (Utils.SEVERITY_COLORS[inc.severity] || '#38bdf8');
        var radius = inc.severity === 'Critical' && !isResolved ? 10 : 7;

        var marker = global.L.circleMarker([inc.lat, inc.lng], {
          radius: radius,
          color: '#060b16',
          weight: 2,
          fillColor: color,
          fillOpacity: isResolved ? 0.55 : 0.9
        });

        var teamName = 'Unassigned';
        if (inc.assignedTeamId && lastTeamsMap[inc.assignedTeamId]) {
          teamName = lastTeamsMap[inc.assignedTeamId].name;
        }

        var popupHtml =
          '<div style="min-width:210px;">' +
            '<div style="font-weight:700;margin-bottom:4px;">' + Utils.escapeHtml(inc.title) + '</div>' +
            '<div style="font-size:12px;color:#94a3b8;margin-bottom:6px;">' + Utils.escapeHtml(inc.id) + ' · ' + Utils.escapeHtml(inc.borough) + '</div>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">' +
              Utils.severityBadgeHtml(inc.severity) + ' ' + Utils.statusBadgeHtml(inc.status) +
            '</div>' +
            '<div style="font-size:12px;margin-bottom:8px;"><strong>Team:</strong> ' + Utils.escapeHtml(teamName) + '</div>' +
            '<a href="tracking.html?id=' + encodeURIComponent(inc.id) + '" style="color:#38bdf8;font-weight:600;">View Details &amp; Track →</a>' +
          '</div>';

        marker.bindPopup(popupHtml);
        marker.addTo(markersLayer);
      });
    }

    function renderBoroughOverview(containerId, incidents) {
      var el = document.getElementById(containerId);
      if (!el) return;
      var total = incidents.length || 1;
      var counts = {};
      Object.keys(Utils.BOROUGHS).forEach(function (b) { counts[b] = 0; });
      incidents.forEach(function (inc) {
        if (Object.prototype.hasOwnProperty.call(counts, inc.borough)) {
          counts[inc.borough]++;
        }
      });

      el.innerHTML = Object.keys(counts).map(function (b) {
        var c = counts[b];
        var pct = Math.round((c / total) * 100);
        return (
          '<div class="borough-bar-row">' +
            '<span>' + Utils.escapeHtml(b) + '</span>' +
            '<div class="borough-bar-track"><div class="borough-bar-fill" style="width:' + pct + '%;"></div></div>' +
            '<span class="mono" style="text-align:right;">' + c + '</span>' +
          '</div>'
        );
      }).join('');
    }

    return {
      renderMarkers: renderMarkers,
      setPickerPoint: setPickerPoint,
      showFallback: showFallback,
      hideFallback: hideFallback,
      invalidateSize: function () { if (map) map.invalidateSize(); }
    };
  }

  var api = {
    createIncidentMap: createIncidentMap
  };

  global.ResqMap = api;
})(typeof window !== 'undefined' ? window : global);
