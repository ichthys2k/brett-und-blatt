// Spotify-Brücke für Plattenjahr (#759). Drei Rollen, je nach Adresse:
//   ?anmelden=1      – Anmeldung bei Spotify starten (OAuth mit PKCE, ohne Geheimnis im Browser)
//   ?code=… / ?error – Rückkehr von Spotify: Schlüssel holen, Spiel benachrichtigen, Fenster schließen
//   sonst            – unsichtbar im Spiel eingebettet: nimmt Befehle per postMessage an
// Client-ID und Schlüssel liegen nur im localStorage dieses Browsers und gehen nie an den Spieleserver.
'use strict';

(function () {
  var CLIENT_KEY = 'bub-spotify:client';
  var TOKEN_KEY = 'bub-spotify:token';
  var VERIFIER_KEY = 'bub-spotify:verifier';
  var API = 'https://api.spotify.com/v1';
  // Das Web Playback SDK verlangt `streaming`, `user-read-email` und `user-read-private`; fehlt eine, meldet es „Invalid token scopes“.
  // Dieselbe Liste steht in packages/games/record-year/src/ui/spotify.ts (SCOPES).
  var SCOPES = ['streaming', 'user-read-email', 'user-read-private', 'user-read-playback-state', 'user-modify-playback-state', 'playlist-read-private', 'playlist-read-collaborative'];
  var redirectUri = new URL('index.html', location.href).href.split('?')[0];
  var params = new URLSearchParams(location.search);

  function say(text) {
    var el = document.getElementById('meldung');
    if (el) el.textContent = text;
  }
  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }
  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) {
      /* privater Modus: dann eben ohne Speicher */
    }
  }
  function clientId() {
    var id = read(CLIENT_KEY) || '';
    return /^[0-9a-f]{32}$/.test(id) ? id : '';
  }
  // Ein Schlüssel ohne alle nötigen Berechtigungen (etwa aus einer älteren Fassung) gilt als abgemeldet.
  function token() {
    try {
      var stored = JSON.parse(read(TOKEN_KEY) || 'null');
      var granted = stored && typeof stored.scope === 'string' ? stored.scope.split(' ') : [];
      return stored && SCOPES.every(function (s) { return granted.indexOf(s) >= 0; }) ? stored : null;
    } catch (e) {
      return null;
    }
  }
  function base64url(bytes) {
    var text = '';
    for (var i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
    return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function storeToken(data) {
    var old = token();
    var scope = typeof data.scope === 'string' ? data.scope : (old && old.scope) || '';
    write(TOKEN_KEY, JSON.stringify({ access: data.access_token, refresh: data.refresh_token || (old && old.refresh) || '', scope: scope, expires: Date.now() + (data.expires_in || 3600) * 1000 }));
  }
  function tokenRequest(body) {
    return fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok) throw new Error(data.error_description || data.error || 'Anmeldung fehlgeschlagen');
        storeToken(data);
      });
    });
  }

  // ---------- Anmeldung ----------
  function startLogin() {
    var id = clientId();
    if (!id) return say('Erst im Spiel die Client-ID der eigenen Spotify-App eintragen.');
    var bytes = crypto.getRandomValues(new Uint8Array(48));
    var verifier = base64url(bytes);
    sessionStorage.setItem(VERIFIER_KEY, verifier);
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)).then(function (hash) {
      var url = new URL('https://accounts.spotify.com/authorize');
      url.search = new URLSearchParams({ response_type: 'code', client_id: id, scope: SCOPES.join(' '), redirect_uri: redirectUri, code_challenge_method: 'S256', code_challenge: base64url(new Uint8Array(hash)) }).toString();
      location.replace(url.href);
    });
  }
  function finishLogin() {
    var done = function (ok, text) {
      say(text);
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage({ bub: 'spotify', event: 'login', ok: ok, error: ok ? null : text }, location.origin);
        if (ok) setTimeout(function () { window.close(); }, 400);
      }
    };
    if (params.get('error')) return done(false, 'Spotify hat die Anmeldung abgelehnt: ' + params.get('error'));
    var verifier = sessionStorage.getItem(VERIFIER_KEY);
    if (!verifier) return done(false, 'Die Anmeldung ist abgelaufen. Bitte im Spiel neu starten.');
    tokenRequest({ grant_type: 'authorization_code', code: params.get('code'), redirect_uri: redirectUri, client_id: clientId(), code_verifier: verifier })
      .then(function () {
        sessionStorage.removeItem(VERIFIER_KEY);
        history.replaceState(null, '', redirectUri);
        done(true, 'Angemeldet. Dieses Fenster schließt sich – sonst einfach zum Spiel zurück.');
      })
      .catch(function (error) { done(false, String(error.message || error)); });
  }

  // ---------- Web API ----------
  function accessToken() {
    var current = token();
    if (!current) return Promise.reject(new Error('Nicht bei Spotify angemeldet.'));
    if (current.expires - Date.now() > 60000) return Promise.resolve(current.access);
    if (!current.refresh) return Promise.reject(new Error('Anmeldung abgelaufen.'));
    return tokenRequest({ grant_type: 'refresh_token', refresh_token: current.refresh, client_id: clientId() }).then(function () { return token().access; });
  }
  function api(path, options, retried) {
    return accessToken().then(function (access) {
      var init = Object.assign({}, options || {}, { headers: Object.assign({ Authorization: 'Bearer ' + access }, (options && options.body) ? { 'Content-Type': 'application/json' } : {}) });
      return fetch(path.indexOf('https://') === 0 ? path : API + path, init).then(function (res) {
        if (res.status === 401 && !retried) {
          var current = token();
          if (current) write(TOKEN_KEY, JSON.stringify(Object.assign({}, current, { expires: 0 })));
          return api(path, options, true);
        }
        if (res.status === 204 || res.status === 202) return null;
        return res.text().then(function (text) {
          var data = text ? JSON.parse(text) : null;
          if (!res.ok) {
            var error = new Error((data && data.error && data.error.message) || 'Spotify meldet Fehler ' + res.status);
            error.status = res.status;
            throw error;
          }
          return data;
        });
      });
    });
  }
  function pages(first, limit) {
    var items = [];
    var next = function (url) {
      return api(url).then(function (page) {
        items = items.concat(page.items || []);
        return page.next && items.length < limit ? next(page.next) : items;
      });
    };
    return next(first);
  }
  function playlists() {
    return pages('/me/playlists?limit=50', 500).then(function (items) {
      return items.filter(Boolean).map(function (p) {
        var box = p.items || p.tracks;
        return { id: p.id, name: p.name, total: box && typeof box.total === 'number' ? box.total : null };
      });
    });
  }
  function songs(id) {
    var safe = encodeURIComponent(String(id));
    // Seit Februar 2026 heißen Einträge `item` statt `track` und der Pfad `/items`; ältere Antworten gehen weiter.
    return pages('/playlists/' + safe + '/items?limit=50', 1000)
      .catch(function (error) {
        if (error.status === 404 || error.status === 403) return pages('/playlists/' + safe + '/tracks?limit=50', 1000);
        throw error;
      })
      .then(function (entries) {
        var seen = {};
        return entries
          .map(function (entry) { return entry && (entry.item || entry.track); })
          .filter(function (track) { return track && track.type === 'track' && !track.is_local && track.uri && /^spotify:track:[A-Za-z0-9]{22}$/.test(track.uri) && !seen[track.uri] && (seen[track.uri] = true); })
          .map(function (track) {
            var year = parseInt(String((track.album && track.album.release_date) || '').slice(0, 4), 10);
            return { u: track.uri, t: String(track.name || '').slice(0, 200), a: (track.artists || []).map(function (a) { return a.name; }).join(', ').slice(0, 200), y: isFinite(year) ? year : 0 };
          });
      });
  }

  // ---------- Wiedergabe im Browser (Web Playback SDK) ----------
  var player = null;
  var deviceId = null;
  var playerReady = null;
  var lastError = null;
  function emit(event, data) {
    parent.postMessage({ bub: 'spotify', event: event, data: data }, location.origin);
  }
  function loadSdk() {
    if (window.Spotify) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      window.onSpotifyWebPlaybackSDKReady = resolve;
      var script = document.createElement('script');
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.onerror = function () { reject(new Error('Spotifys Abspieler ließ sich nicht laden.')); };
      document.head.appendChild(script);
    });
  }
  function ensurePlayer() {
    if (playerReady) return playerReady;
    playerReady = loadSdk().then(function () {
      return new Promise(function (resolve, reject) {
        var fail = function (text) {
          lastError = text;
          emit('error', text);
          playerReady = null;
          reject(new Error(text));
        };
        player = new window.Spotify.Player({ name: 'Brett & Blatt – Plattenjahr', getOAuthToken: function (cb) { accessToken().then(cb, function () { cb(''); }); }, volume: 0.8 });
        player.addListener('ready', function (e) { deviceId = e.device_id; lastError = null; resolve(deviceId); });
        player.addListener('not_ready', function () { deviceId = null; });
        player.addListener('initialization_error', function (e) { fail('Dieser Browser kann Spotify nicht abspielen (' + e.message + '). Chrome, Edge oder Firefox am PC nehmen oder in der Einrichtung ein Spotify-Gerät wählen.'); });
        player.addListener('authentication_error', function (e) {
          // Der Schlüssel taugt nicht für den Abspieler: verwerfen, damit die Einrichtung neu anmelden lässt.
          write(TOKEN_KEY, null);
          fail('Spotify-Anmeldung abgelehnt (' + e.message + '). Bitte in der Einrichtung neu anmelden.');
        });
        player.addListener('account_error', function () { fail('Für die Wiedergabe braucht das Konto Spotify Premium.'); });
        player.addListener('playback_error', function (e) { emit('error', 'Wiedergabe gestört: ' + e.message); });
        player.addListener('player_state_changed', function (state) { emit('state', state ? { paused: state.paused, position: state.position, duration: state.duration } : null); });
        player.connect().then(function (ok) { if (!ok) fail('Spotifys Abspieler hat sich nicht verbunden.'); });
        setTimeout(function () { if (!deviceId) fail('Spotifys Abspieler antwortet nicht.'); }, 20000);
      });
    });
    return playerReady;
  }
  function play(args) {
    var uri = String(args && args.uri || '');
    if (!/^spotify:track:[A-Za-z0-9]{22}$/.test(uri)) return Promise.reject(new Error('Kein Spotify-Lied.'));
    if (player && player.activateElement) player.activateElement();
    var position = Math.max(0, Math.floor(Number(args.positionMs) || 0));
    var chosen = connectDevice(args);
    var target = chosen ? Promise.resolve(chosen) : ensurePlayer();
    return target.then(function (device) {
      return api('/me/player/play?device_id=' + encodeURIComponent(device), { method: 'PUT', body: JSON.stringify({ uris: [uri], position_ms: position }) }).catch(function (error) { throw chosen ? deviceError(error) : error; });
    });
  }
  // ---------- Wiedergabe auf einem Spotify-Gerät (Connect, #1112) ----------
  function connectDevice(args) {
    var id = args && args.device ? String(args.device) : '';
    return id && id !== deviceId ? id : '';
  }
  function deviceError(error) {
    if (error && (error.status === 404 || error.status === 403)) return new Error('Das gewählte Spotify-Gerät ist nicht erreichbar. Spotify dort einmal öffnen oder in der Einrichtung ein anderes Gerät wählen.');
    return error;
  }
  function onDevice(args, path, browser) {
    var chosen = connectDevice(args);
    if (!chosen) return browser();
    return api(path + '?device_id=' + encodeURIComponent(chosen), { method: 'PUT' }).catch(function (error) { throw deviceError(error); });
  }
  var commands = {
    status: function () {
      return Promise.resolve({ client: Boolean(clientId()), loggedIn: Boolean(token()), deviceReady: Boolean(deviceId), error: lastError });
    },
    me: function () {
      return api('/me').then(function (me) { return { name: me.display_name || me.id || '' }; });
    },
    playlists: playlists,
    songs: function (args) { return songs(args && args.id); },
    devices: function () {
      return api('/me/player/devices').then(function (data) {
        return (data.devices || []).filter(function (d) { return d.id && !d.is_restricted; }).map(function (d) { return { id: d.id, name: d.name, type: d.type }; });
      });
    },
    connect: function () { return ensurePlayer().then(function () { return true; }); },
    play: play,
    pause: function (args) { return onDevice(args, '/me/player/pause', function () { return player ? player.pause() : Promise.resolve(); }); },
    resume: function (args) { return onDevice(args, '/me/player/play', function () { return player ? player.resume() : Promise.resolve(); }); },
    volume: function (args) { return player ? player.setVolume(Math.min(1, Math.max(0, Number(args && args.value) || 0))) : Promise.resolve(); },
    logout: function () {
      write(TOKEN_KEY, null);
      if (player) player.disconnect();
      player = null;
      deviceId = null;
      playerReady = null;
      return Promise.resolve(true);
    },
  };
  function bridge() {
    window.addEventListener('message', function (event) {
      var msg = event.data;
      if (event.origin !== location.origin || event.source !== parent || !msg || msg.bub !== 'spotify' || !msg.cmd) return;
      var run = Object.prototype.hasOwnProperty.call(commands, msg.cmd) ? commands[msg.cmd] : null;
      var reply = function (ok, data, error) { parent.postMessage({ bub: 'spotify', id: msg.id, ok: ok, data: data, error: error }, location.origin); };
      if (!run) return reply(false, null, 'Unbekannter Befehl');
      Promise.resolve()
        .then(function () { return run(msg.args || {}); })
        .then(function (data) { reply(true, data === undefined ? null : data, null); }, function (error) { reply(false, null, String((error && error.message) || error)); });
    });
    window.addEventListener('pagehide', function () { if (player) player.disconnect(); });
    emit('loaded', null);
  }

  if (params.get('code') || params.get('error')) finishLogin();
  else if (params.get('anmelden')) startLogin();
  else if (parent !== window) bridge();
  else say('Diese Seite gehört zum Spiel Plattenjahr und tut allein nichts.');
})();
