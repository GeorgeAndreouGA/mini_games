// The browser's half of online play: the lobby connection, and for each fight a
// rollback session fed by the other player's button presses.
import { newMatch } from '../sim/match.js';
import { createRollback } from './rollback.js';

export function createOnline({ name, on }) {
  if (!window.HubNet) return null;
  const hub = window.HubNet.connect({ game: 'ninth-bell', room: 'arena', name });
  let session = null;
  let early = [];

  const online = {
    hub,
    get name() { return hub.name; },
    get players() { return Array.from(hub.players.values()); },
    get session() { return session; },
    status() { return hub.status; },
    rename(next) { hub.join(next); },
    presence(char, status) { hub.setState({ c: char, s: status }); },
    queue(char) { hub.send('queue', { c: char }); },
    unqueue() { hub.send('unqueue'); },
    challenge(to, char) { hub.send('challenge', { to, c: char }); },
    accept(to, char) { hub.send('accept', { to, c: char }); },
    decline(to) { hub.send('decline', { to }); },
    again() { hub.send('again'); },
    quit() { hub.send('quit'); session = null; },
    leave() { session = null; hub.leave(); }
  };

  function begin(d) {
    const match = newMatch({ chars: d.chars });
    let gone = false;
    const rollback = createRollback({ match, side: d.you, send: (msg) => hub.input({ m: d.m, ...msg }) });
    session = {
      id: d.m,
      side: d.you,
      chars: d.chars,
      names: d.names,
      stage: d.stage,
      startAt: d.at,
      rollback,
      now: () => hub.now(),
      gone: () => gone || hub.status !== 'online',
      markGone: () => { gone = true; }
    };
    // Buttons that beat the pairing message here.
    early.filter((m) => m.m === d.m).forEach((m) => rollback.receive(m));
    early = [];
    return session;
  }

  hub.on('welcome', (w) => on('welcome', w));
  hub.on('refused', (r) => on('refused', r));
  hub.on('closed', (c) => on('closed', c));
  hub.on('status', (s) => {
    if (s !== 'online' && session) session.markGone();
    on('status', s);
  });
  hub.on('join', () => on('players'));
  hub.on('leave', () => on('players'));
  hub.on('game', ({ kind, data }) => {
    if (!data) return;
    if (kind === 'in') {
      if (session && data.m === session.id) session.rollback.receive(data);
      else if (early.length < 60) early.push(data);
      return;
    }
    if (kind === 'match') { on('match', begin(data)); return; }
    if (kind === 'left') { if (session) session.markGone(); on('left', data); return; }
    on(kind, data);
  });
  return online;
}
