'use strict';

// A shooter: small rooms and fast updates, and the server runs the match.
// The rules and bots are the game's own code, shared with the browser:
// games/bazaar-breach/js, copied to ../breach in the container (see Dockerfile).
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const GAME = [path.join(__dirname, '../breach'), path.join(__dirname, '../../games/bazaar-breach')]
  .find((dir) => fs.existsSync(path.join(dir, 'js/net/host.js')));

let createHost = null;
const ready = import(pathToFileURL(path.join(GAME || '.', 'js/net/host.js')).href)
  .then((module) => { createHost = module.createHost; })
  .catch((err) => console.error('bazaar-breach rules unavailable: ' + err.message));

module.exports = {
  cap: 10,
  tickMs: 50,
  stateBytes: 768,
  rates: { all: [100, 200], state: [30, 45], input: [60, 90], msg: [25, 50] },
  ready,
  create(room) {
    let host = null;
    const sync = () => {
      if (!createHost) return;
      host = host || createHost(room);
      host.sync(room.players());
    };
    return {
      join: sync,
      leave: sync,
      input(player, data) { if (host) host.input(player.id, data); },
      tick(ms) {
        sync();
        if (host) host.tick(ms);
      },
      // Everything players see comes from the match; nothing passes between them.
      state() { return false; },
      message() { return true; }
    };
  }
};
