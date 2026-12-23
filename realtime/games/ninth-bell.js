// Ninth Bell: one lobby, one-on-one fights. The server pairs players up and
// passes each side's button presses to the other; both browsers run the same
// fight from them. Nothing is kept once a player leaves.
'use strict';

const FIGHTERS = ['kael', 'nyra', 'brakka', 'vex', 'oru', 'maris', 'serrik', 'morvath'];
const STAGES = ['keep', 'pass', 'forge', 'market', 'bells', 'shrine', 'throne'];
const START_AFTER = 3200; // ms: long enough to show who is fighting

const fighter = (c) => (FIGHTERS.includes(c) ? c : 'kael');
const whole = (n) => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;

function create(room) {
  const people = new Map();   // id -> { name, char, queued, match, asked: Set }
  let nextMatch = 1;

  const person = (id) => people.get(id);
  const partner = (id) => {
    const p = person(id);
    if (!p || !p.match) return 0;
    return p.match.ids[0] === id ? p.match.ids[1] : p.match.ids[0];
  };

  function endMatch(id, tell) {
    const p = person(id);
    if (!p || !p.match) return;
    const match = p.match, other = partner(id);
    p.match = null;
    const q = person(other);
    if (q && q.match === match) {
      q.match = null;
      if (tell) room.send(other, 'left', { m: match.id });
    }
  }

  function pair(a, b) {
    const pa = person(a), pb = person(b);
    endMatch(a, true);
    endMatch(b, true);
    const match = { id: nextMatch++, ids: [a, b], again: new Set() };
    pa.match = pb.match = match;
    pa.queued = pb.queued = false;
    pa.asked.clear();
    pb.asked.clear();
    const info = {
      m: match.id,
      chars: [pa.char, pb.char],
      names: [pa.name, pb.name],
      stage: STAGES[Math.floor(Math.random() * STAGES.length)],
      at: room.now() + START_AFTER
    };
    room.send(a, 'match', { ...info, you: 0 });
    room.send(b, 'match', { ...info, you: 1 });
  }

  return {
    join(player) {
      people.set(player.id, { name: player.name, char: 'kael', queued: false, match: null, asked: new Set() });
    },
    leave(player) {
      endMatch(player.id, true);
      people.delete(player.id);
      for (const p of people.values()) p.asked.delete(player.id);
    },
    message(player, kind, data) {
      const me = person(player.id);
      if (!me) return true;
      const to = data && whole(data.to) ? data.to : 0;
      const them = person(to);
      switch (kind) {
        case 'queue': {
          if (me.match) return true;
          me.char = fighter(data.c);
          me.queued = true;
          for (const [id, p] of people) {
            if (id !== player.id && p.queued && !p.match) { pair(id, player.id); break; }
          }
          return true;
        }
        case 'unqueue':
          me.queued = false;
          return true;
        case 'challenge': {
          if (!them || to === player.id || me.match) return true;
          me.char = fighter(data.c);
          if (them.match) { room.send(player.id, 'declined', { name: them.name, busy: true }); return true; }
          me.asked.add(to);
          room.send(to, 'challenged', { from: player.id, name: me.name, c: me.char });
          return true;
        }
        case 'accept': {
          // Only someone who really asked can be accepted.
          if (!them || !them.asked.has(player.id) || them.match || me.match) {
            room.send(player.id, 'gone', {});
            return true;
          }
          me.char = fighter(data.c);
          pair(to, player.id);
          return true;
        }
        case 'decline':
          if (them && them.asked.delete(player.id)) room.send(to, 'declined', { name: me.name, busy: false });
          return true;
        case 'again': {
          const match = me.match;
          if (!match) { room.send(player.id, 'left', { m: 0 }); return true; }
          match.again.add(player.id);
          if (match.again.size === 2) {
            const [a, b] = match.ids;
            pair(a, b);
          } else room.send(partner(player.id), 'again', { m: match.id });
          return true;
        }
        case 'quit':
          me.queued = false;
          endMatch(player.id, true);
          return true;
        default:
          return true; // nothing else is relayed
      }
    },
    input(player, data) {
      const me = person(player.id);
      if (!me || !me.match || data.m !== me.match.id) return;
      if (!whole(data.f) || !Array.isArray(data.k) || data.k.length > 40 || !data.k.every(whole)) return;
      const out = { m: data.m, f: data.f, k: data.k };
      if (Array.isArray(data.h) && data.h.length === 2 && data.h.every(whole)) out.h = data.h;
      room.send(partner(player.id), 'in', out);
    }
  };
}

module.exports = {
  cap: 64,
  create,
  // Two fighters each send their buttons about thirty times a second.
  rates: { all: [90, 180], input: [70, 140], msg: [6, 14] },
  // Names from the story, so nobody can pose as them.
  reserved: ['kael', 'nyra', 'brakka', 'vex', 'oru', 'maris', 'serrik', 'morvath', 'cpu']
};
