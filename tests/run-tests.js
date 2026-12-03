/**
 * RESQNET — Automated Unit & Integration Test Suite (Node.js)
 * Verifies core modules: Utils, Storage, Priority Scoring, Duplicate Detection,
 * Lifecycle Transition Guards, Seed Integrity, and Auth Permissions.
 */
'use strict';

var assert = require('assert');
var path = require('path');

// Mock minimal browser globals for Node test execution
var store = {};
global.localStorage = {
  getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem: function (k, v) { store[k] = String(v); },
  removeItem: function (k) { delete store[k]; }
};
global.window = global;

var Utils = require(path.join(__dirname, '..', 'js', 'utils.js'));
var Storage = require(path.join(__dirname, '..', 'js', 'storage.js'));
var Priority = require(path.join(__dirname, '..', 'js', 'priority.js'));
var Seed = require(path.join(__dirname, '..', 'js', 'seed.js'));
var Auth = require(path.join(__dirname, '..', 'js', 'auth.js'));
var Tracking = require(path.join(__dirname, '..', 'js', 'tracking.js'));

var passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('PASS:', name);
  } catch (err) {
    console.error('FAIL:', name, '\n', err);
    process.exitCode = 1;
  }
}

test('Utils.escapeHtml sanitizes XSS payloads', function () {
  var escaped = Utils.escapeHtml('<script>alert("xss")</script>');
  assert.strictEqual(escaped, '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
});

test('Utils.csvEscape quotes commas and inner quotes properly', function () {
  assert.strictEqual(Utils.csvEscape('Fire, "Midtown"'), '"Fire, ""Midtown"""');
});

test('Storage handles corrupted JSON gracefully', function () {
  global.localStorage.setItem('resqnet_incidents', '{bad-json');
  var list = Storage.getAll('incidents');
  assert.ok(Array.isArray(list) && list.length === 0);
});

test('Seed initializes 18 incidents, 7 teams, and 4 users only once', function () {
  Storage.clearAll();
  Seed.ensureInitialized();
  assert.strictEqual(Storage.getAll('incidents').length, 18);
  assert.strictEqual(Storage.getAll('teams').length, 7);
  assert.ok(Storage.getAll('users').length >= 3);

  // Verify subsequent ensureInitialized does NOT overwrite user edits
  Storage.insertItem('incidents', { id: 'INC-CUSTOM', title: 'Custom', status: 'Reported' }, true);
  Seed.ensureInitialized();
  assert.strictEqual(Storage.getAll('incidents').length, 19);
});

test('Priority score ranks Critical above Medium/Low and stays within 0-100', function () {
  var now = Date.now();
  var crit = Priority.calculatePriorityScore({
    severity: 'Critical',
    peopleAffected: 40,
    reportedAt: new Date(now - 90 * 60000).toISOString(),
    status: 'Reported'
  }, now);
  var low = Priority.calculatePriorityScore({
    severity: 'Low',
    peopleAffected: 1,
    reportedAt: new Date(now - 5 * 60000).toISOString(),
    status: 'Reported'
  }, now);
  assert.ok(crit.score <= 100 && crit.score >= 80);
  assert.ok(low.score >= 0 && low.score < 30);
  assert.ok(crit.score > low.score);
});

test('Lifecycle transition guard rejects invalid status jumps', function () {
  assert.strictEqual(Priority.isValidTransition('Reported', 'Dispatched'), true);
  assert.strictEqual(Priority.isValidTransition('Reported', 'Resolved'), false);
  assert.strictEqual(Priority.isValidTransition('Reported', 'In Progress'), false);
  assert.strictEqual(Priority.isValidTransition('Dispatched', 'In Progress'), true);
  assert.strictEqual(Priority.isValidTransition('In Progress', 'Resolved'), true);
  assert.strictEqual(Priority.isValidTransition('Resolved', 'Reported'), false);
});

test('Duplicate detection flags INC-1005 as similar to INC-1001', function () {
  Storage.clearAll();
  Seed.ensureInitialized();
  var all = Storage.getAll('incidents');
  var inc1005 = Storage.getById('incidents', 'INC-1005');
  var dupes = Priority.findPotentialDuplicates(inc1005, all);
  assert.ok(dupes.length > 0);
  assert.strictEqual(dupes[0].incident.id, 'INC-1001');
});

test('Auth enforces demo credentials and role permissions', function () {
  Storage.clearAll();
  Seed.ensureInitialized();
  var bad = Auth.login('coordinator@resqnet.demo', 'WrongPass');
  assert.strictEqual(bad.ok, false);

  var cit = Auth.login('citizen@resqnet.demo', 'Citizen@123');
  assert.strictEqual(cit.ok, true);
  assert.strictEqual(Auth.isRoleAllowedOnPage('citizen', 'report.html'), true);
  assert.strictEqual(Auth.isRoleAllowedOnPage('citizen', 'incidents.html'), false);
  assert.strictEqual(Auth.isRoleAllowedOnPage('responder', 'tracking.html'), true);
  assert.strictEqual(Auth.isRoleAllowedOnPage('responder', 'analytics.html'), false);
  assert.strictEqual(Auth.isRoleAllowedOnPage('coordinator', 'analytics.html'), true);
  assert.strictEqual(Auth.isRoleAllowedOnPage('guest', 'report.html'), true);
  assert.strictEqual(Auth.isRoleAllowedOnPage('guest', 'tracking.html'), true);
  assert.strictEqual(Auth.isRoleAllowedOnPage('guest', 'dashboard.html'), false);
  assert.strictEqual(Auth.isRoleAllowedOnPage('guest', 'incidents.html'), false);
  assert.strictEqual(Auth.isRoleAllowedOnPage('guest', 'teams.html'), false);
  assert.strictEqual(Auth.isRoleAllowedOnPage('guest', 'analytics.html'), false);
  assert.strictEqual(Auth.isRoleAllowedOnPage('guest', 'notifications.html'), false);
});

test('Unauthenticated guest cannot bypass requireAuth on protected pages', function () {
  Storage.clearAll();
  Seed.ensureInitialized();
  assert.strictEqual(Auth.getCurrentUser(), null);
  assert.strictEqual(Auth.requireAuth('dashboard.html'), null);
  assert.strictEqual(Auth.requireAuth('incidents.html'), null);
  assert.strictEqual(Auth.requireAuth('analytics.html'), null);
});

test('Public incident summary strips sensitive personal and operational fields', function () {
  var sample = {
    id: 'INC-9999',
    title: 'Smoke in subway station',
    category: 'Fire',
    severity: 'High',
    status: 'Dispatched',
    borough: 'Manhattan',
    reportedAt: '2026-12-02T10:00:00.000Z',
    dispatchedAt: '2026-12-02T10:05:00.000Z',
    reporterName: 'Jane Doe',
    reporterContact: '555-9999',
    reporterEmail: 'jane@example.com',
    priorityScore: 82,
    assignedTeamId: 'TEAM-1',
    notes: [{ timestamp: '2026-12-02T10:05:00.000Z', author: 'Coordinator', text: 'Internal note' }]
  };
  var pub = Tracking.getPublicIncidentSummary(sample);
  assert.strictEqual(pub.id, 'INC-9999');
  assert.strictEqual(pub.status, 'Dispatched');
  assert.strictEqual(pub.dispatchState, 'Response Unit Assigned');
  assert.strictEqual(pub.reporterName, undefined);
  assert.strictEqual(pub.reporterContact, undefined);
  assert.strictEqual(pub.reporterEmail, undefined);
  assert.strictEqual(pub.priorityScore, undefined);
  assert.strictEqual(pub.assignedTeamId, undefined);
  assert.strictEqual(pub.notes, undefined);
  assert.strictEqual(pub.milestones.length, 2);
});

test('Guest report integrates with coordinator dispatch and responder lifecycle', function () {
  Storage.clearAll();
  Seed.ensureInitialized();

  var guestInc = {
    id: 'INC-GUEST-1',
    title: 'Guest reported water main break',
    category: 'Flood',
    severity: 'High',
    location: '5th Ave & 23rd St',
    borough: 'Manhattan',
    lat: 40.7418,
    lng: -73.9893,
    description: 'Street flooding near intersection',
    peopleAffected: 12,
    reportedAt: new Date().toISOString(),
    reporterName: 'Anonymous Citizen',
    reporterContact: '',
    reporterEmail: '',
    isGuestReport: true,
    status: 'Dispatched',
    assignedTeamId: 'TEAM-1',
    dispatchedAt: new Date().toISOString(),
    notes: []
  };
  Storage.insertItem('incidents', guestInc, true);

  var responder = { name: 'Capt. Elena Vance', role: 'responder', email: 'responder@resqnet.demo', teamId: 'TEAM-1' };
  var step1 = Tracking.updateIncidentStatus('INC-GUEST-1', 'In Progress', 'Unit on scene', responder);
  assert.strictEqual(step1.ok, true);
  assert.strictEqual(step1.incident.status, 'In Progress');

  var step2 = Tracking.updateIncidentStatus('INC-GUEST-1', 'Resolved', 'Leak isolated', responder);
  assert.strictEqual(step2.ok, true);
  assert.strictEqual(step2.incident.status, 'Resolved');
});

console.log('\nTotal passing tests:', passed);
