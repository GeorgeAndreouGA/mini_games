// Rollback netcode. Each side runs the fight at once, guessing that the other
// player is still holding what they held last. When the real buttons arrive and
// differ, it rewinds to the last frame both agree on and replays.
import { step, cloneState, hashState } from '../sim/match.js';

export function createRollback({ match, side, send, delay = 3, maxRoll = 14 }) {
  const local = [], remote = [], used = [];
  for (let i = 0; i < delay; i++) { local[i] = 0; remote[i] = 0; }
  let state = match, confirmed = cloneState(match);
  let frame = 0, done = 0, out = [], outFrom = delay;
  const played = new Map();
  const myHash = new Map(), theirHash = new Map();
  let desync = false, rollbacks = 0, pendingHash = null;

  const pair = (mine, theirs) => (side === 0 ? [mine, theirs] : [theirs, mine]);

  function fresh(events, at, into) {
    for (const e of events) {
      const key = e.type + ':' + (e.side === undefined ? '' : e.side) + ':' + (e.k || e.id || '');
      const last = played.get(key);
      // The same thing within a few frames is the same event, seen again.
      if (last !== undefined && Math.abs(last - at) < 8) continue;
      played.set(key, at);
      into.push(e);
    }
  }

  function compare(at) {
    if (myHash.has(at) && theirHash.has(at) && myHash.get(at) !== theirHash.get(at)) desync = true;
  }

  function flush() {
    if (!out.length && !pendingHash) return;
    const msg = { f: outFrom, k: out };
    if (pendingHash) { msg.h = pendingHash; pendingHash = null; }
    send(msg);
    outFrom += out.length;
    out = [];
  }

  function settle(events) {
    let wrong = false;
    const limit = Math.min(frame, remote.length);
    while (done < limit) {
      step(confirmed, pair(local[done], remote[done]));
      if (used[done] !== remote[done]) wrong = true;
      done++;
      if (done % 60 === 0) {
        const h = hashState(confirmed);
        myHash.set(done, h);
        pendingHash = [done, h];
        compare(done);
        myHash.delete(done - 600);
        theirHash.delete(done - 600);
      }
    }
    if (!wrong) return;
    rollbacks++;
    state = cloneState(confirmed);
    for (let i = done; i < frame; i++) {
      used[i] = i < remote.length ? remote[i] : remote[remote.length - 1];
      fresh(step(state, pair(local[i], used[i])), i, events);
    }
  }

  return {
    get state() { return state; },
    get confirmed() { return confirmed; },
    get frame() { return frame; },
    get desync() { return desync; },
    get rollbacks() { return rollbacks; },
    get behind() { return frame - remote.length; },
    // True while we are too far ahead of the other side to keep guessing.
    stalled() { return frame - remote.length >= maxRoll; },
    receive(msg) {
      if (!msg || !Array.isArray(msg.k)) return;
      if (Array.isArray(msg.h)) { theirHash.set(msg.h[0], msg.h[1]); compare(msg.h[0]); }
      for (let i = 0; i < msg.k.length; i++) {
        // Messages arrive in order; anything else is ignored.
        if (msg.f + i === remote.length) remote.push(msg.k[i] & 0x7ff);
      }
    },
    // Run one frame with the local buttons. Returns the events to show, or null
    // when waiting for the other side.
    tick(bits) {
      const events = [];
      settle(events);
      if (frame - remote.length >= maxRoll) { flush(); return null; }
      local[frame + delay] = bits;
      out.push(bits);
      if (out.length >= 2) flush();
      used[frame] = frame < remote.length ? remote[frame] : remote[remote.length - 1];
      fresh(step(state, pair(local[frame], used[frame])), frame, events);
      frame++;
      return events;
    },
    // Catch up the agreed state without advancing (after the fight is over).
    idle() {
      const events = [];
      flush();
      settle(events);
      return events;
    }
  };
}
