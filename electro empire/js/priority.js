/**
 * RESQNET — Smart Priority Scoring, Lifecycle Validation & Duplicate Detection
 * Rule-based scoring simulation (0–100) — NOT an AI or medically validated triage system.
 */
(function (global) {
  'use strict';

  var SEVERITY_WEIGHTS = {
    'Critical': 60,
    'High': 42,
    'Medium': 24,
    'Low': 10
  };

  var VALID_TRANSITIONS = {
    'Reported': ['Dispatched'],
    'Dispatched': ['In Progress', 'Resolved'],
    'In Progress': ['Resolved'],
    'Resolved': []
  };

  function getUtils() {
    return global.ResqUtils || {};
  }

  /**
   * Calculates transparent rule-based priority score between 0 and 100.
   * Formula:
   *   1. Severity (dominant factor, max 60): Critical=60, High=42, Medium=24, Low=10
   *   2. People Affected (max 25): min(25, round(sqrt(people) * 3.5))
   *   3. Waiting Duration (max 15): min(15, floor(waitingMinutes / 8)) while active
   */
  function calculatePriorityScore(incident, nowMs) {
    var Utils = getUtils();
    var severity = incident && incident.severity ? incident.severity : 'Low';
    var severityScore = SEVERITY_WEIGHTS[severity] || 10;

    var people = Math.max(1, parseInt(incident && incident.peopleAffected, 10) || 1);
    var affectedScore = Math.min(25, Math.round(Math.sqrt(people) * 3.5));

    var waitMinutes = 0;
    if (incident && incident.reportedAt && incident.status !== 'Resolved' && incident.status !== 'Merged') {
      var start = new Date(incident.reportedAt).getTime();
      var current = typeof nowMs === 'number' ? nowMs : Date.now();
      if (!isNaN(start)) {
        waitMinutes = Math.max(0, Math.round((current - start) / 60000));
      }
    }
    var waitScore = Math.min(15, Math.floor(waitMinutes / 8));

    var total = Math.min(100, Math.max(0, severityScore + affectedScore + waitScore));
    var waitLabel = typeof Utils.formatDurationMinutes === 'function'
      ? Utils.formatDurationMinutes(waitMinutes)
      : waitMinutes + 'm';

    return {
      score: total,
      breakdown: {
        severityScore: severityScore,
        affectedScore: affectedScore,
        waitScore: waitScore,
        waitingMinutes: waitMinutes
      },
      explanation:
        'Severity (' + severity + ': +' + severityScore + ') + ' +
        'Affected (' + people + ': +' + affectedScore + ') + ' +
        'Wait (' + waitLabel + ': +' + waitScore + ') = ' + total + '/100'
    };
  }

  /**
   * Recalculates priority scores for all stored incidents based on current waiting duration.
   */
  function recalculateAllScores() {
    var Storage = global.ResqStorage;
    if (!Storage) return [];
    var incidents = Storage.getAll('incidents');
    var nowMs = Date.now();
    var changed = false;

    var updated = incidents.map(function (inc) {
      var res = calculatePriorityScore(inc, nowMs);
      if (inc.priorityScore !== res.score) {
        changed = true;
      }
      return Object.assign({}, inc, {
        priorityScore: res.score,
        priorityBreakdown: res.breakdown
      });
    });

    if (changed) {
      Storage.saveAll('incidents', updated);
    }
    return updated;
  }

  /**
   * Validates incident lifecycle state transitions:
   * Reported -> Dispatched -> In Progress -> Resolved
   */
  function isValidTransition(fromStatus, toStatus) {
    var allowed = VALID_TRANSITIONS[fromStatus] || [];
    return allowed.indexOf(toStatus) !== -1;
  }

  function getValidNextStatuses(currentStatus) {
    return (VALID_TRANSITIONS[currentStatus] || []).slice();
  }

  /**
   * Tokenizes text into normalized keywords for similarity comparison.
   */
  function tokenize(text) {
    var stop = {
      the: 1, and: 1, near: 1, at: 1, in: 1, on: 1, of: 1, a: 1, an: 1, to: 1, for: 1, with: 1, reported: 1
    };
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(function (w) { return w.length > 2 && !stop[w]; });
  }

  function keywordSimilarity(textA, textB) {
    var tokensA = tokenize(textA);
    var tokensB = tokenize(textB);
    if (!tokensA.length || !tokensB.length) return 0;

    var setA = {};
    tokensA.forEach(function (t) { setA[t] = true; });
    var setB = {};
    tokensB.forEach(function (t) { setB[t] = true; });

    var intersection = 0;
    Object.keys(setA).forEach(function (k) {
      if (setB[k]) intersection++;
    });
    var union = Object.keys(Object.assign({}, setA, setB)).length;
    return union > 0 ? intersection / union : 0;
  }

  /**
   * Finds potential duplicate reports among active (non-resolved, non-merged) incidents.
   */
  function findPotentialDuplicates(candidate, existingIncidents) {
    var Utils = getUtils();
    var matches = [];
    var candTime = candidate.reportedAt ? new Date(candidate.reportedAt).getTime() : Date.now();
    var candText = (candidate.title || '') + ' ' + (candidate.location || '') + ' ' + (candidate.description || '');

    (existingIncidents || []).forEach(function (inc) {
      if (!inc || inc.id === candidate.id) return;
      if (inc.status === 'Resolved' || inc.status === 'Merged') return;

      var confidence = 0;
      var reasons = [];

      if (inc.category === candidate.category) {
        confidence += 35;
        reasons.push('Same category (' + inc.category + ')');
      }

      var distKm = typeof Utils.haversineKm === 'function'
        ? Utils.haversineKm(candidate.lat, candidate.lng, inc.lat, inc.lng)
        : Infinity;

      if (distKm <= 1.2) {
        confidence += 30;
        reasons.push('Within ' + distKm.toFixed(2) + ' km');
      } else if (inc.borough && candidate.borough && inc.borough === candidate.borough) {
        confidence += 12;
        reasons.push('Same borough (' + inc.borough + ')');
      }

      var incTime = inc.reportedAt ? new Date(inc.reportedAt).getTime() : 0;
      var diffMinutes = Math.abs(candTime - incTime) / 60000;
      if (!isNaN(diffMinutes) && diffMinutes <= 180) {
        confidence += 15;
        reasons.push('Reported within ' + Math.round(diffMinutes) + 'm');
      }

      var incText = (inc.title || '') + ' ' + (inc.location || '') + ' ' + (inc.description || '');
      var sim = keywordSimilarity(candText, incText);
      if (sim >= 0.2) {
        confidence += 25;
        reasons.push('Similar wording (' + Math.round(sim * 100) + '%)');
      }

      if (confidence >= 55) {
        matches.push({
          incident: inc,
          confidence: Math.min(99, confidence),
          reasons: reasons
        });
      }
    });

    matches.sort(function (a, b) { return b.confidence - a.confidence; });
    return matches;
  }

  var api = {
    SEVERITY_WEIGHTS: SEVERITY_WEIGHTS,
    VALID_TRANSITIONS: VALID_TRANSITIONS,
    calculatePriorityScore: calculatePriorityScore,
    recalculateAllScores: recalculateAllScores,
    isValidTransition: isValidTransition,
    getValidNextStatuses: getValidNextStatuses,
    findPotentialDuplicates: findPotentialDuplicates
  };

  global.ResqPriority = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : global);
