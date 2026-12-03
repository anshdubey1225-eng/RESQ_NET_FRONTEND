/**
 * RESQNET — Emergency Reporting Form Controller (report.html)
 * Handles validation, interactive map coordinate picking, duplicate detection preview,
 * LocalStorage persistence, critical incident alerts, and audit logging.
 */
(function (global) {
  'use strict';

  function initReportPage() {
    var Auth = global.ResqAuth;
    var Api = global.ResqApi;
    var Utils = global.ResqUtils;
    var MapMod = global.ResqMap;

    var user = Auth.initAppShell({
      pageName: 'report.html',
      allowGuest: true,
      title: 'Report Emergency',
      subtitle: 'Public & citizen emergency reporting portal — no login required'
    });
    if (!user) return;

    var modeBanner = document.getElementById('reporterModeBanner');
    if (modeBanner) {
      if (user.isGuest) {
        modeBanner.innerHTML =
          '<div class="alert-box alert-info">' +
            '<i data-lucide="zap"></i>' +
            '<div class="text-xs" style="flex:1;">' +
              '<strong>Guest Emergency Reporting Active (No Login Required):</strong> Submit immediately. Save the generated Incident ID after submission to track progress. ' +
              '<a href="login.html?next=report.html" style="text-decoration:underline;margin-left:4px;">Optional Citizen Sign In</a>' +
            '</div>' +
          '</div>';
      } else {
        modeBanner.innerHTML =
          '<div class="alert-box alert-info">' +
            '<i data-lucide="user-check"></i>' +
            '<div class="text-xs">' +
              'Signed in as <strong>' + Utils.escapeHtml(user.name) + '</strong> (' + Utils.escapeHtml(user.role) + '). Reports submitted here are linked to your account.' +
            '</div>' +
          '</div>';
      }
      Utils.renderIcons();
    }

    var form = document.getElementById('reportEmergencyForm');
    var boroughSelect = document.getElementById('incBorough');
    var latInput = document.getElementById('incLat');
    var lngInput = document.getElementById('incLng');
    var dateTimeInput = document.getElementById('incDateTime');
    var reporterNameInput = document.getElementById('incReporterName');
    var duplicateBanner = document.getElementById('duplicatePreviewBox');

    // Pre-fill current local datetime and optional reporter name
    if (dateTimeInput) {
      var now = new Date();
      now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
      dateTimeInput.value = now.toISOString().slice(0, 16);
    }
    if (reporterNameInput && !user.isGuest && user.name) {
      reporterNameInput.value = user.name;
    }

    // Initialize NYC coordinate picker map
    var pickerMap = null;
    if (MapMod) {
      pickerMap = MapMod.createIncidentMap({
        containerId: 'reportPickerMap',
        pickerMode: true,
        onPickLocation: function (lat, lng, boroughName) {
          if (latInput) latInput.value = lat.toFixed(4);
          if (lngInput) lngInput.value = lng.toFixed(4);
          if (boroughName && boroughSelect) {
            boroughSelect.value = boroughName;
          }
          checkDuplicatePreview();
        }
      });
    }

    function syncBoroughCoords() {
      var b = boroughSelect ? boroughSelect.value : '';
      var coords = Utils.BOROUGHS[b];
      if (coords) {
        if (latInput && !latInput.dataset.manual) latInput.value = coords.lat.toFixed(4);
        if (lngInput && !lngInput.dataset.manual) lngInput.value = coords.lng.toFixed(4);
        if (pickerMap) pickerMap.setPickerPoint(coords.lat, coords.lng);
      }
      checkDuplicatePreview();
    }

    if (boroughSelect) {
      boroughSelect.addEventListener('change', function () {
        if (latInput) delete latInput.dataset.manual;
        if (lngInput) delete lngInput.dataset.manual;
        syncBoroughCoords();
      });
      syncBoroughCoords();
    }

    if (latInput) latInput.addEventListener('input', function () { latInput.dataset.manual = '1'; });
    if (lngInput) lngInput.addEventListener('input', function () { lngInput.dataset.manual = '1'; });

    function getCandidateFromForm() {
      var borough = boroughSelect ? boroughSelect.value : 'Manhattan';
      var bCoords = Utils.BOROUGHS[borough] || Utils.BOROUGHS['Manhattan'];
      var lat = parseFloat(latInput && latInput.value);
      var lng = parseFloat(lngInput && lngInput.value);
      return {
        title: Utils.sanitizeText(document.getElementById('incTitle').value, 140),
        category: document.getElementById('incCategory').value,
        severity: document.getElementById('incSeverity').value,
        location: Utils.sanitizeText(document.getElementById('incLocation').value, 180),
        borough: borough,
        lat: !isNaN(lat) ? lat : bCoords.lat,
        lng: !isNaN(lng) ? lng : bCoords.lng,
        description: Utils.sanitizeText(document.getElementById('incDescription').value, 800),
        reportedAt: dateTimeInput && dateTimeInput.value ? new Date(dateTimeInput.value).toISOString() : new Date().toISOString()
      };
    }

    function checkDuplicatePreview() {
      // Duplicate detection now runs on the backend during POST /api/incidents
      if (duplicateBanner) duplicateBanner.classList.add('hidden');
    }

    ['incTitle', 'incCategory', 'incLocation', 'incDescription'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('blur', checkDuplicatePreview);
    });

    function clearErrors() {
      var errEls = form.querySelectorAll('.form-error');
      for (var i = 0; i < errEls.length; i++) errEls[i].textContent = '';
      var inputs = form.querySelectorAll('.input-error');
      for (var j = 0; j < inputs.length; j++) inputs[j].classList.remove('input-error');
    }

    function setFieldError(inputId, errorId, msg) {
      var inp = document.getElementById(inputId);
      var err = document.getElementById(errorId);
      if (inp) inp.classList.add('input-error');
      if (err) err.textContent = msg;
    }

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      clearErrors();

      var title = Utils.sanitizeText(document.getElementById('incTitle').value, 140);
      var category = document.getElementById('incCategory').value;
      var severity = document.getElementById('incSeverity').value;
      var location = Utils.sanitizeText(document.getElementById('incLocation').value, 180);
      var borough = boroughSelect.value;
      var description = Utils.sanitizeText(document.getElementById('incDescription').value, 800);
      var peopleRaw = document.getElementById('incPeople').value;
      var peopleAffected = parseInt(peopleRaw, 10);
      var dtVal = dateTimeInput.value;
      var reporterName = Utils.sanitizeText(reporterNameInput.value, 80) || (!user.isGuest && user.name ? user.name : 'Anonymous Citizen');
      var reporterContact = Utils.sanitizeText(document.getElementById('incContact').value, 60);

      var valid = true;
      if (title.length < 4) {
        setFieldError('incTitle', 'errTitle', 'Please enter a descriptive incident title (at least 4 characters).');
        valid = false;
      }
      if (!category) {
        setFieldError('incCategory', 'errCategory', 'Select an emergency category.');
        valid = false;
      }
      if (!severity) {
        setFieldError('incSeverity', 'errSeverity', 'Select a severity level.');
        valid = false;
      }
      if (location.length < 3) {
        setFieldError('incLocation', 'errLocation', 'Enter a street address or landmark.');
        valid = false;
      }
      if (!borough || !Utils.BOROUGHS[borough]) {
        setFieldError('incBorough', 'errBorough', 'Select a New York City borough.');
        valid = false;
      }
      if (description.length < 10) {
        setFieldError('incDescription', 'errDescription', 'Provide at least 10 characters describing the emergency.');
        valid = false;
      }
      if (isNaN(peopleAffected) || peopleAffected < 1 || peopleAffected > 100000) {
        setFieldError('incPeople', 'errPeople', 'Enter a valid number of affected people (1 or more).');
        valid = false;
      }
      if (!dtVal) {
        setFieldError('incDateTime', 'errDateTime', 'Provide incident date and time.');
        valid = false;
      }

      var bCoords = Utils.BOROUGHS[borough] || Utils.BOROUGHS['Manhattan'];
      var lat = parseFloat(latInput.value);
      var lng = parseFloat(lngInput.value);
      if (latInput.value.trim() !== '' && (isNaN(lat) || lat < 40.4 || lat > 41.0)) {
        setFieldError('incLat', 'errCoords', 'Latitude must be within NYC bounds (40.40 to 41.00).');
        valid = false;
      }
      if (lngInput.value.trim() !== '' && (isNaN(lng) || lng < -74.3 || lng > -73.6)) {
        setFieldError('incLng', 'errCoords', 'Longitude must be within NYC bounds (-74.30 to -73.60).');
        valid = false;
      }

      if (!valid) {
        Utils.showToast('Validation Error', 'Please fix the highlighted fields before submitting.', 'warning');
        return;
      }

      var finalLat = !isNaN(lat) ? lat : bCoords.lat;
      var finalLng = !isNaN(lng) ? lng : bCoords.lng;
      var reportedIso = new Date(dtVal).toISOString();
      var isGuest = Boolean(user.isGuest);

      var payload = {
        title: title,
        category: category,
        severity: severity,
        location: location,
        borough: borough,
        lat: finalLat,
        lng: finalLng,
        description: description,
        peopleAffected: peopleAffected,
        reportedAt: reportedIso,
        reporterName: reporterName,
        reporterContact: reporterContact
      };

      var res;
      try {
        res = await Api.post('/incidents', payload);
      } catch (err) {
        Utils.showToast('Server Error', 'Could not connect to backend server (http://localhost:5000).', 'critical');
        return;
      }

      if (!res || !res.ok || !res.incident) {
        Utils.showToast('Submission Failed', (res && res.error) || 'Could not save emergency report.', 'warning');
        return;
      }

      var created = res.incident;
      var incidentId = created.id;

      if (res.duplicateMatch && duplicateBanner) {
        duplicateBanner.classList.remove('hidden');
        duplicateBanner.innerHTML =
          '<i data-lucide="copy-check"></i>' +
          '<div>' +
            '<strong>Possible Similar Incident Flagged (' + res.duplicateMatch.confidence + '% match)</strong><br>' +
            '<span class="text-xs">Matches <strong>' + Utils.escapeHtml(res.duplicateMatch.incidentId) + '</strong>: ' +
            Utils.escapeHtml(res.duplicateMatch.title) + ' (' + Utils.escapeHtml(res.duplicateMatch.reasons.join(', ')) + '). Coordinators can review and merge if needed.</span>' +
          '</div>';
      } else if (duplicateBanner) {
        duplicateBanner.classList.add('hidden');
      }

      Utils.showToast('Report Submitted', 'Incident ' + incidentId + ' saved to RESQNET.', severity === 'Critical' ? 'critical' : 'success');

      // Show confirmation banner with tracking link
      var confirmBox = document.getElementById('reportSuccessBox');
      if (confirmBox) {
        confirmBox.classList.remove('hidden');
        confirmBox.innerHTML =
          '<div class="alert-box alert-success">' +
            '<i data-lucide="check-circle-2"></i>' +
            '<div style="flex:1;">' +
              '<strong>Emergency Report Logged — Incident ID: <span class="mono">' + Utils.escapeHtml(incidentId) + '</span></strong>' +
              '<p class="text-xs mt-1">Status set to <strong>Reported</strong> · Priority Score: <strong>' + created.priorityScore + '/100</strong>' +
              (isGuest ? ' · Save this Incident ID to track status anytime.' : '') + '</p>' +
              '<div class="flex gap-1 mt-1 flex-wrap">' +
                '<a class="btn btn-primary btn-sm" href="tracking.html?id=' + encodeURIComponent(incidentId) + '">Track Incident Status</a>' +
                (user.role === 'coordinator' ? '<a class="btn btn-secondary btn-sm" href="incidents.html">Open Priority Board</a>' : '') +
              '</div>' +
            '</div>' +
          '</div>';
        Utils.renderIcons();
      }

      form.reset();
      if (reporterNameInput && !user.isGuest && user.name) reporterNameInput.value = user.name;
      if (dateTimeInput) {
        var resetNow = new Date();
        resetNow.setMinutes(resetNow.getMinutes() - resetNow.getTimezoneOffset());
        dateTimeInput.value = resetNow.toISOString().slice(0, 16);
      }
      syncBoroughCoords();
    });
  }

  global.ResqReportPage = { init: initReportPage };
})(typeof window !== 'undefined' ? window : global);
