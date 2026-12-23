'use strict';

// A shooter: small rooms and fast updates. Add `create(room)` here for the
// server's own match (input, hits, rounds); see README.md in this folder.
module.exports = {
  cap: 10,
  tickMs: 50,
  stateBytes: 768,
  rates: { all: [100, 200], state: [30, 45], input: [40, 60], msg: [25, 50] }
};
