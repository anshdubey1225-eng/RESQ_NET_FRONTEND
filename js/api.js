/**
 * RESQNET — REST API Client (Fetch API + JSON)
 * Connects the existing HTML/CSS/Vanilla JS frontend to the Node.js + Express + MongoDB backend.
 */
(function (global) {
  'use strict';

  var TOKEN_KEY = 'resqnet_token';

  function getApiBase() {
    if (typeof global.location !== 'undefined' && global.location.port === '5000') {
      return '/api';
    }
    return 'https://resqnet-backend-nbma.onrender.com/api';
  }

  function getToken() {
    try {
      return global.localStorage ? global.localStorage.getItem(TOKEN_KEY) : null;
    } catch (err) {
      return null;
    }
  }

  function setToken(token) {
    try {
      if (!global.localStorage) return;
      if (token) global.localStorage.setItem(TOKEN_KEY, token);
      else global.localStorage.removeItem(TOKEN_KEY);
    } catch (err) {
      // ignore storage restrictions
    }
  }

  async function request(method, endpoint, body) {
    var headers = { 'Content-Type': 'application/json' };
    var token = getToken();
    if (token) {
      headers['Authorization'] = 'Bearer ' + token;
    }

    var options = {
      method: method,
      headers: headers
    };
    if (body !== undefined && body !== null) {
      options.body = JSON.stringify(body);
    }

    var response = await fetch(getApiBase() + endpoint, options);
    var data = {};
    try {
      data = await response.json();
    } catch (err) {
      data = { ok: false, error: 'Invalid JSON response from server.' };
    }

    if (!response.ok && data.ok === undefined) {
      data.ok = false;
    }
    data.status = response.status;
    return data;
  }

  function get(endpoint) {
    return request('GET', endpoint);
  }

  function post(endpoint, body) {
    return request('POST', endpoint, body);
  }

  function patch(endpoint, body) {
    return request('PATCH', endpoint, body);
  }

  global.ResqApi = {
    getApiBase: getApiBase,
    getToken: getToken,
    setToken: setToken,
    get: get,
    post: post,
    patch: patch
  };
})(typeof window !== 'undefined' ? window : global);
