/**
 * RESQNET — Browser LocalStorage Persistence Layer
 * Manages separate collections for users, incidents, response teams,
 * notifications, audit logs, and preferences with corruption recovery
 * and cross-tab storage synchronization.
 */
(function (global) {
  'use strict';

  var KEYS = {
    users: 'resqnet_users',
    incidents: 'resqnet_incidents',
    teams: 'resqnet_teams',
    notifications: 'resqnet_notifications',
    auditLogs: 'resqnet_audit_logs',
    preferences: 'resqnet_preferences',
    session: 'resqnet_session',
    initialized: 'resqnet_initialized'
  };

  var memoryFallback = {};

  function getStore() {
    try {
      if (typeof global.localStorage !== 'undefined') {
        return global.localStorage;
      }
    } catch (err) {
      // Fallback to in-memory map if storage access is restricted
    }
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(memoryFallback, k) ? memoryFallback[k] : null; },
      setItem: function (k, v) { memoryFallback[k] = String(v); },
      removeItem: function (k) { delete memoryFallback[k]; }
    };
  }

  function resolveKey(collection) {
    return KEYS[collection] || collection;
  }

  /**
   * Reads and parses JSON safely from LocalStorage, recovering cleanly on corruption.
   */
  function readJson(key, defaultValue) {
    var store = getStore();
    try {
      var raw = store.getItem(key);
      if (raw === null || raw === undefined || raw === '') {
        return defaultValue;
      }
      var parsed = JSON.parse(raw);
      return parsed === null ? defaultValue : parsed;
    } catch (err) {
      console.warn('RESQNET Storage recovered corrupted key:', key, err);
      return defaultValue;
    }
  }

  /**
   * Serializes and writes data to LocalStorage, emitting a local change event.
   */
  function writeJson(key, value) {
    var store = getStore();
    try {
      store.setItem(key, JSON.stringify(value));
      emitChange(key);
      return true;
    } catch (err) {
      console.error('RESQNET Storage write error for key:', key, err);
      return false;
    }
  }

  function emitChange(key) {
    if (typeof global.dispatchEvent === 'function' && typeof global.CustomEvent === 'function') {
      global.dispatchEvent(new CustomEvent('resqnet:data-changed', { detail: { key: key } }));
    }
  }

  /**
   * Returns all items in a collection array (users, incidents, teams, notifications, auditLogs).
   */
  function getAll(collection) {
    var data = readJson(resolveKey(collection), []);
    return Array.isArray(data) ? data : [];
  }

  /**
   * Overwrites an entire collection array.
   */
  function saveAll(collection, items) {
    return writeJson(resolveKey(collection), Array.isArray(items) ? items : []);
  }

  /**
   * Finds a single item by its `id` field.
   */
  function getById(collection, id) {
    var list = getAll(collection);
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }

  /**
   * Prepends or appends an item to a collection.
   */
  function insertItem(collection, item, prepend) {
    var list = getAll(collection);
    if (prepend) list.unshift(item);
    else list.push(item);
    saveAll(collection, list);
    return item;
  }

  /**
   * Updates an item matching `id` using an updater function or partial object.
   */
  function updateItem(collection, id, updater) {
    var list = getAll(collection);
    var updated = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) {
        if (typeof updater === 'function') {
          updated = updater(Object.assign({}, list[i]));
        } else {
          updated = Object.assign({}, list[i], updater);
        }
        list[i] = updated;
        break;
      }
    }
    if (updated) {
      saveAll(collection, list);
    }
    return updated;
  }

  /**
   * Filters a collection using a predicate function.
   */
  function filterItems(collection, predicate) {
    return getAll(collection).filter(predicate);
  }

  /**
   * Reads user preferences object.
   */
  function getPreferences() {
    var prefs = readJson(KEYS.preferences, {});
    return prefs && typeof prefs === 'object' ? prefs : {};
  }

  /**
   * Merges and saves user preferences.
   */
  function savePreferences(partial) {
    var next = Object.assign({}, getPreferences(), partial || {});
    writeJson(KEYS.preferences, next);
    return next;
  }

  /**
   * Appends a chronological audit history record.
   */
  function addAuditLog(entry) {
    var Utils = global.ResqUtils || {};
    var id = typeof Utils.generateId === 'function' ? Utils.generateId('AUD') : 'AUD-' + Date.now();
    var record = {
      id: id,
      timestamp: new Date().toISOString(),
      action: entry.action || 'UPDATE',
      entityType: entry.entityType || 'incident',
      entityId: entry.entityId || '',
      summary: entry.summary || '',
      actorName: entry.actorName || 'System',
      actorRole: entry.actorRole || 'system',
      actorEmail: entry.actorEmail || ''
    };
    insertItem('auditLogs', record, true);
    return record;
  }

  /**
   * Clears all RESQNET keys in LocalStorage.
   */
  function clearAll() {
    var store = getStore();
    Object.keys(KEYS).forEach(function (k) {
      store.removeItem(KEYS[k]);
    });
    emitChange('all');
  }

  // Cross-tab synchronization via native browser 'storage' event
  if (typeof global.addEventListener === 'function') {
    global.addEventListener('storage', function (event) {
      if (event && event.key && event.key.indexOf('resqnet_') === 0) {
        emitChange(event.key);
      }
    });
  }

  var api = {
    KEYS: KEYS,
    readJson: readJson,
    writeJson: writeJson,
    getAll: getAll,
    saveAll: saveAll,
    getById: getById,
    insertItem: insertItem,
    updateItem: updateItem,
    filterItems: filterItems,
    getPreferences: getPreferences,
    savePreferences: savePreferences,
    addAuditLog: addAuditLog,
    clearAll: clearAll
  };

  global.ResqStorage = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : global);
