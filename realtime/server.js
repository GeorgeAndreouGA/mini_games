// The hub's multiplayer server: WebSocket on /ws, health check on /healthz.
// Everything lives in memory; a restart simply empties the rooms.
//
//   PORT=8787 node server.js
'use strict';

const http = require('node:http');
const { WebSocketServer } = require('ws');
const { Rooms } = require('./lib/rooms');

const LOCAL = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

// Only pages served from the same host may connect (plus any in ALLOWED_ORIGINS).
function originAllowed(origin, host, allowed) {
  if (!origin) return true; // not a browser
  let from;
  try { from = new URL(origin).hostname; } catch (_) { return false; }
  let to = '';
  try { to = new URL('http://' + host).hostname; } catch (_) {}
  if (from === to || (LOCAL.has(from) && LOCAL.has(to))) return true;
  return allowed.includes(from);
}

function createServer(options = {}) {
  const env = options.env || process.env;
  const chat = env.CHAT === 'phrases' ? 'phrases' : 'open';
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const perAddress = Number(env.MAX_PER_ADDRESS) || 120;
  const rooms = new Rooms({ chat, ...options.rooms });
  const addresses = new Map();

  const server = http.createServer((req, res) => {
    if (req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true, players: rooms.playerCount, rooms: rooms.roomCount }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false });

  server.on('upgrade', (req, socket, head) => {
    const path = String(req.url || '').split('?')[0];
    const address = String(req.headers['x-real-ip'] || req.socket.remoteAddress || '');
    const count = addresses.get(address) || 0;
    if (path !== '/ws' || !originAllowed(req.headers.origin, req.headers.host, allowed) ||
        wss.clients.size >= rooms.limits.players + 50 || count >= perAddress) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      addresses.set(address, (addresses.get(address) || 0) + 1);
      const session = rooms.attach({
        send: (text) => {
          // A client that cannot keep up is cut loose rather than buffered for.
          if (ws.bufferedAmount > 256 * 1024) ws.terminate();
          else ws.send(text);
        },
        close: (code) => ws.close(code)
      });
      const hello = setTimeout(() => { if (!session.player.joined) ws.close(4001); }, 60000);
      ws.alive = true;
      ws.on('pong', () => { ws.alive = true; });
      ws.on('message', (raw, isBinary) => { if (!isBinary) session.message(raw.toString()); });
      ws.on('error', () => ws.terminate());
      ws.on('close', () => {
        clearTimeout(hello);
        session.closed();
        const left = (addresses.get(address) || 1) - 1;
        if (left > 0) addresses.set(address, left); else addresses.delete(address);
      });
    });
  });

  const tick = setInterval(() => rooms.tick(), 110);
  // Phones that fall asleep stop answering; free their name soon after.
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, Number(env.HEARTBEAT_MS) || 12000);

  server.on('close', () => { clearInterval(tick); clearInterval(beat); });

  const stop = () => new Promise((done) => {
    for (const ws of wss.clients) ws.terminate();
    server.close(() => done());
  });

  return { server, rooms, stop };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 8080;
  const { server, stop } = createServer();
  server.listen(port, '0.0.0.0', () => console.log('hub-realtime listening on :' + port));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop().then(() => process.exit(0)));
}

module.exports = { createServer, originAllowed };
