/* ===== Mini Games Hub — hub-net.js =====
   The browser side of the shared multiplayer server (realtime/). No accounts and
   nothing saved on the server: a player types a name, it is theirs while they are
   online, and it is free again when they leave.

       <script src="../../js/hub-net.js"></script>   (before the game bundle)

       var net = HubNet.connect({ game: 'porchlight', room: 'maple', name: 'Ada', profile: {} });

   Options: rate (state updates a second, default 8, the game's server file must
   allow more). A game whose server rules run the match (realtime/games/) gets
   'game' events {kind, data} from the server and sends controls with input().

   net.on(event, fn):
     'welcome' {id, name, room, players, shared, age}  after joining and after every move()
     'refused' {code: 'name_taken' | 'name_bad', message}  then call net.join(otherName)
     'join' / 'leave' / 'state' / 'profile'  (player)   player = {id, name, profile, state}
     'msg'     {from, name, kind, data, direct, self}
     'game'    {kind, data}                             from this game's server rules
     'shared'  {key, value, by}
     'status'  'connecting' | 'online' | 'offline'      reconnects by itself
     'closed'  {code, message}                          the server ended the session

   net.setState(obj)        where you are and what you are doing (sent at `rate`)
   net.setProfile(obj)      how you look
   net.send(kind, data, to) say or do something in the room, or to one player
   net.input(data)          controls for server rules, sent at once, never relayed
   net.move(room)           change room, keeping your name
   net.add(key, n)          add to a counter the whole room shares
   net.who(fn)              fn([{id, name, room}]) for everyone online in this game
   net.now()                the server's clock in ms (the local clock while offline)
   net.players              Map id -> player, everyone else in your room
   net.leave()

   Chat: send('chat', {text}) is filtered by the server; send('chat', {p: n}) sends
   your preset phrase number n and works even when the operator allows phrases only.
   Treat every name, profile, state and message as untrusted: draw it with
   textContent or fillText, never as HTML, and check ids against your own tables. */
(function (root) {
  'use strict';
  if (root.HubNet) return;

  var SEND_EVERY = 125;       // default; a fast game passes rate: 20 to connect()
  var LOCAL = { localhost: 1, '127.0.0.1': 1, '[::1]': 1 };

  function serverUrl() {
    var loc = root.location;
    // Tests and local development may point somewhere else, on this machine only.
    if (root.HUB_RT_URL && LOCAL[loc.hostname]) return root.HUB_RT_URL;
    if (loc.protocol !== 'http:' && loc.protocol !== 'https:') return '';
    var at = loc.pathname.indexOf('/games/');
    var base = at >= 0 ? loc.pathname.slice(0, at) : loc.pathname.replace(/\/[^\/]*$/, '');
    return (loc.protocol === 'https:' ? 'wss://' : 'ws://') + loc.host + base + '/rt';
  }

  function tokenFor(game) {
    var key = 'hubnet:' + game + ':token';
    var token = '';
    try { token = sessionStorage.getItem(key) || ''; } catch (_) {}
    if (!/^[a-f0-9]{32}$/.test(token)) {
      var bytes = new Uint8Array(16);
      if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(bytes);
      else for (var i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
      token = Array.prototype.map.call(bytes, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
      try { sessionStorage.setItem(key, token); } catch (_) {}
    }
    return token;
  }

  function connect(options) {
    var game = String(options.game);
    var room = String(options.room);
    var name = String(options.name);
    var profile = options.profile || {};
    var sendEvery = options.rate ? Math.max(33, Math.round(1000 / options.rate)) : SEND_EVERY;
    var state = options.state || {};
    var sentState = '';
    var token = tokenFor(game);
    var listeners = {};
    var players = new Map();
    var socket = null;
    var status = '';
    var joined = false;
    var over = false;
    var retry = 0;
    var retryTimer = 0;
    var pumpTimer = 0;
    var pingTimer = 0;
    var offset = 0;
    var whoId = 0;
    var whoWaiting = {};

    var net = {
      players: players,
      id: 0,
      name: name,
      room: room,
      chat: 'open',
      shared: {},
      get status() { return status; },
      get online() { return joined; },

      on: function (event, fn) {
        (listeners[event] || (listeners[event] = [])).push(fn);
        return net;
      },
      // Try (again) with this name.
      join: function (newName) {
        if (newName !== undefined) name = net.name = String(newName);
        if (over) { over = false; }
        if (socket && socket.readyState === 1) hello();
        else open();
      },
      setState: function (next) { state = next || {}; },
      setProfile: function (next) {
        profile = next || {};
        if (joined) push({ t: 'profile', p: profile });
      },
      send: function (kind, data, to) {
        if (!joined) return false;
        var m = { t: 'msg', k: kind, d: data || {} };
        if (to !== undefined && to !== null) m.to = to;
        return push(m);
      },
      input: function (data) { return joined && push({ t: 'input', d: data || {} }); },
      move: function (nextRoom) {
        // The server ignores a move to the room you are in, so keep its player list.
        if (String(nextRoom) === room) return;
        room = net.room = String(nextRoom);
        sentState = JSON.stringify(state);
        players.clear();
        if (joined) push({ t: 'move', room: room, state: state });
      },
      add: function (key, n) { return joined && push({ t: 'add', k: key, n: n }); },
      who: function (fn) {
        if (!joined) { fn([]); return; }
        whoId += 1;
        whoWaiting[whoId] = fn;
        push({ t: 'who', rid: whoId });
      },
      now: function () { return Date.now() + offset; },
      leave: function () {
        over = true;
        clearTimeout(retryTimer);
        stopTimers();
        joined = false;
        players.clear();
        if (socket) { var s = socket; socket = null; try { s.close(1000); } catch (_) {} }
        setStatus('offline');
      }
    };

    function emit(event, payload) {
      (listeners[event] || []).forEach(function (fn) {
        try { fn(payload); } catch (err) { if (root.console) root.console.error(err); }
      });
    }
    function setStatus(next) {
      if (status === next) return;
      status = next;
      emit('status', next);
    }
    function push(obj) {
      if (!socket || socket.readyState !== 1) return false;
      socket.send(JSON.stringify(obj));
      return true;
    }
    function hello() {
      sentState = JSON.stringify(state);
      push({ t: 'hello', v: 1, game: game, room: room, name: name, token: token, profile: profile, state: state });
    }
    function stopTimers() {
      clearInterval(pumpTimer);
      clearInterval(pingTimer);
    }
    function pump() {
      if (!joined) return;
      var text = JSON.stringify(state);
      if (text === sentState) return;
      sentState = text;
      push({ t: 'state', s: state });
    }

    function handle(m) {
      var p;
      switch (m.t) {
        case 'welcome':
          joined = true;
          retry = 0;
          offset = m.now - Date.now();
          net.id = m.id;
          net.name = name = m.name;
          net.chat = m.chat;
          net.shared = m.shared || {};
          players.clear();
          (m.players || []).forEach(function (q) { players.set(q.id, q); });
          setStatus('online');
          emit('welcome', { id: m.id, name: m.name, room: m.room, players: m.players, shared: net.shared, age: m.age });
          break;
        case 'refused':
          emit('refused', { code: m.code, message: m.message });
          break;
        case 'join':
          players.set(m.player.id, m.player);
          emit('join', m.player);
          break;
        case 'leave':
          p = players.get(m.id);
          players.delete(m.id);
          if (p) emit('leave', p);
          break;
        case 'states':
          m.list.forEach(function (entry) {
            var q = players.get(entry[0]);
            if (!q) return;
            q.state = entry[1];
            q.at = m.at;
            emit('state', q);
          });
          break;
        case 'profile':
          p = players.get(m.id);
          if (p) { p.profile = m.p; emit('profile', p); }
          break;
        case 'msg':
          emit('msg', { from: m.from, name: m.name, kind: m.k, data: m.d, direct: !!m.direct, self: !!m.self });
          break;
        case 'game':
          emit('game', { kind: m.k, data: m.d });
          break;
        case 'shared':
          net.shared[m.key] = m.value;
          emit('shared', { key: m.key, value: m.value, by: m.by });
          break;
        case 'who':
          if (whoWaiting[m.rid]) { whoWaiting[m.rid](m.list); delete whoWaiting[m.rid]; }
          break;
        case 'pong':
          offset = m.now + Math.max(0, Date.now() - m.c) / 2 - Date.now();
          break;
        case 'error':
          // Retrying would only repeat these.
          if (m.code !== 'full') over = true;
          emit('closed', { code: m.code, message: m.message });
          break;
      }
    }

    function open() {
      clearTimeout(retryTimer);
      if (over) return;
      var url = serverUrl();
      if (!url || !root.WebSocket) { setStatus('offline'); return; }
      if (socket && (socket.readyState === 0 || socket.readyState === 1)) return;
      if (status !== 'offline') setStatus('connecting');
      var ws;
      try { ws = new root.WebSocket(url); } catch (_) { later(); return; }
      socket = ws;
      ws.onopen = function () {
        if (socket !== ws) return;
        hello();
        stopTimers();
        pumpTimer = setInterval(pump, sendEvery);
        pingTimer = setInterval(function () { push({ t: 'ping', c: Date.now() }); }, 20000);
      };
      ws.onmessage = function (event) {
        if (socket !== ws) return;
        var m;
        try { m = JSON.parse(event.data); } catch (_) { return; }
        handle(m);
      };
      ws.onclose = function () {
        if (socket !== ws) return;
        socket = null;
        joined = false;
        players.clear();
        stopTimers();
        setStatus('offline');
        later();
      };
    }

    function later() {
      if (over) return;
      setStatus('offline');
      var wait = Math.min(15000, 1000 * Math.pow(2, retry));
      retry += 1;
      clearTimeout(retryTimer);
      retryTimer = setTimeout(open, wait);
    }

    root.addEventListener('pagehide', function () {
      if (socket) try { socket.close(1000); } catch (_) {}
    });
    root.addEventListener('pageshow', function (e) { if (e.persisted && !over) open(); });

    // Let the caller attach its listeners first.
    setTimeout(open, 0);
    return net;
  }

  root.HubNet = { connect: connect };
})(window);
