'use strict';

// A live quiz. The room is the game's PIN; whoever opened it hosts and sends
// one question at a time, and this server times it and keeps the score. The
// rules are the game's own code, shared with its solo play:
// games/bright-sparks/js, copied to ../sparks in the container (see Dockerfile).
const fs = require('node:fs');
const path = require('node:path');
const { cleanText } = require('../lib/safety');

const GAME = [path.join(__dirname, '../sparks'), path.join(__dirname, '../../games/bright-sparks')]
  .find((dir) => fs.existsSync(path.join(dir, 'js/match.cjs')));
const { createMatch, MAX_PLAYERS } = require(path.join(GAME, 'js/match.cjs'));
const { PACKS } = require(path.join(GAME, 'js/packs.cjs'));

// Where typing is switched off (CHAT=phrases) only the built-in questions run.
const asKey = (type, q, answers) => JSON.stringify([type, q, ...[...answers].map(String).sort()]);
const BUILT_IN = new Set(PACKS.flatMap((pack) => [
  ...pack.questions.map(([q, ...a]) => asKey('c', q, a)),
  ...pack.numbers.map(([q, value]) => asKey('n', q, [value])),
  ...pack.orders.map(([q, ...a]) => asKey('o', q, a))
]));
const builtIn = (x) => BUILT_IN.has(asKey(x.type, x.q, x.type === 'n' ? [x.c] : x.a));

module.exports = {
  cap: MAX_PLAYERS + 1,          // and the host
  namesPerRoom: true,
  anyLetters: true,
  private: true,
  stateBytes: 2048,              // a question with its four answers
  create(room) {
    // A full game would spill into "PIN~2", which has no host: turn people away.
    if (room.label !== room.base) {
      return { join: (player) => room.send(player.id, 'full', {}), state: () => false };
    }
    const match = createMatch(room, {
      clean: cleanText,
      allowed: room.chat === 'phrases' ? builtIn : null
    });
    return {
      join: (player) => match.join(player),
      leave: (player) => match.leave(player),
      input: (player, data) => match.input(player, data),
      tick: () => match.tick(),
      state: () => false
    };
  }
};
