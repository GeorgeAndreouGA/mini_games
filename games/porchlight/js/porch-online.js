// Talks to the shared town server (the hub's js/hub-net.js) and keeps track of
// the other players. Everything they send is checked here before it is used.
import { ITEMS } from './porch-data.js';
import { EMOTES, PHRASES, cleanName } from './porch-together.js';
import { hasMove } from './porch-anim.js';

const POSES = new Set(['idle', 'walk', 'sit', 'lie', 'work', 'fish', 'talk', 'dance', 'away']);
const FACES = new Set(['se', 'sw', 'ne', 'nw']);
const EMOTE_IDS = new Map(EMOTES.map(e => [e.id, e]));
export const EMOTE_SECS = 4;
export const BUBBLE_SECS = 5;

const int = (v, n) => Number.isInteger(v) && v >= 0 && v < n ? v : 0;
const num = (v, lo, hi, d) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;

const readLook = p => {
  const l = (p && p.look) || {};
  return { skin: int(l.skin, 5), hair: int(l.hair, 6), hairColor: int(l.hairColor, 6), top: int(l.top, 8), bottom: int(l.bottom, 5) };
};

/* The room is called maple, maple~2 and so on; the town is the first part. */
export const roomSeed = room => [...String(room)].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7) >>> 0 || 1;

export class Online {
  /* on: { welcome, refused, closed, joined, left, chat, mine, gift, shared, status } */
  constructor({ name, town, look, on }) {
    this.on = on;
    this.town = town;
    this.profile = { look };
    this.peers = new Map();
    this.shared = {};
    this.muted = new Set();
    this.me = null;
    this.name = name;
    this.room = town;
    this.born = 0;
    this.state = 'connecting';
    this.net = window.HubNet.connect({ game: 'porchlight', room: town, name, profile: this.profile });
    this.listen();
  }

  listen() {
    const net = this.net;
    net.on('welcome', w => {
      this.me = w.id;
      this.name = w.name;
      this.room = w.room;
      this.shared = Object.assign({}, w.shared);
      this.born = net.now() - (+w.age || 0);
      this.peers.clear();
      for (const p of w.players || []) this.add(p);
      this.on.welcome(w);
    });
    net.on('refused', r => this.on.refused(String((r && r.message) || 'That name can’t be used.')));
    net.on('closed', r => this.on.closed(String((r && r.message) || 'The town closed the door.')));
    net.on('join', p => { const q = this.add(p); if (q) this.on.joined(q); });
    net.on('leave', p => {
      const q = p && this.peers.get(p.id);
      if (q) { this.peers.delete(p.id); this.on.left(q); }
    });
    net.on('state', p => { const q = p && this.peers.get(p.id); if (q) this.apply(q, p.state); });
    net.on('profile', p => { const q = p && this.peers.get(p.id); if (q) q.look = readLook(p.profile); });
    net.on('shared', s => {
      if (!s || typeof s.key !== 'string') return;
      this.shared[s.key] = +s.value || 0;
      this.on.shared();
    });
    net.on('status', s => { this.state = s; this.on.status(s); });
    net.on('msg', m => this.message(m));
  }

  add(p) {
    if (!p || p.id === undefined || p.id === this.me) return null;
    const q = { id: p.id, name: cleanName(p.name) || 'Neighbour', look: readLook(p.profile), x: null, y: null, tx: 0, ty: 0, z: 0, pose: 'idle', move: '', face: 'se', use: null, say: null, sayUntil: 0, emote: null, emoteUntil: 0 };
    this.peers.set(p.id, q);
    this.apply(q, p.state);
    return q;
  }

  apply(q, s) {
    if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.y)) return;
    q.tx = num(s.x, 0, 63, 0);
    q.ty = num(s.y, 0, 63, 0);
    if (q.x === null || Math.abs(q.x - q.tx) + Math.abs(q.y - q.ty) > 4) { q.x = q.tx; q.y = q.ty; }
    q.z = num(s.z, 0, 40, 0);
    q.pose = POSES.has(s.p) ? s.p : 'idle';
    q.move = typeof s.m === 'string' && hasMove(s.m) ? s.m : '';
    q.face = FACES.has(s.f) ? s.f : 'se';
    q.use = typeof s.u === 'string' ? s.u.slice(0, 40) : null;
  }

  message(m) {
    // My own chat comes back as everyone else sees it, after the server's filter.
    if (m && m.self) {
      const text = m.kind === 'chat' && m.data && (typeof m.data.text === 'string' ? m.data.text.slice(0, 80) : PHRASES[m.data.p]);
      if (text) this.on.mine(text);
      return;
    }
    const q = m && this.peers.get(m.from);
    if (!q || this.muted.has(q.name.toLowerCase())) return;
    const d = m.data || {};
    if (m.kind === 'chat') {
      const text = typeof d.text === 'string' ? d.text.slice(0, 80).trim() : PHRASES[d.p];
      if (!text) return;
      q.say = text;
      q.sayUntil = performance.now() / 1000 + BUBBLE_SECS;
      this.on.chat(q.name, text);
    } else if (m.kind === 'emote' && EMOTE_IDS.has(d.e)) {
      q.emote = EMOTE_IDS.get(d.e);
      q.emoteUntil = performance.now() / 1000 + EMOTE_SECS;
    } else if (m.kind === 'gift' && m.direct && Object.prototype.hasOwnProperty.call(ITEMS, d.item)) {
      this.on.gift(q, d.item);
    }
  }

  /* Seconds since the room opened: the town's shared clock. */
  age() { return Math.max(0, (this.net.now() - this.born) / 1000); }

  /* Glide the others toward where they last said they were. */
  glide(dt) {
    const k = Math.min(1, dt * 9);
    for (const q of this.peers.values()) {
      if (q.x === null) continue;
      q.x += (q.tx - q.x) * k;
      q.y += (q.ty - q.y) * k;
    }
  }

  here() { return [...this.peers.values()].filter(q => q.x !== null); }

  near(x, y, range = 3) { return this.here().filter(q => Math.abs(q.x - x) + Math.abs(q.y - y) <= range).length; }

  tell(state) { this.net.setState(state); }
  say(text) { this.net.send('chat', { text }); }
  phrase(i) { this.net.send('chat', { p: i }); }
  emote(e) { this.net.send('emote', { e }); }
  gift(id, item) { this.net.send('gift', { item }, id); }
  pitch(key, n) {
    // Counted here straight away; the server's answer replaces it.
    this.shared[key] = (+this.shared[key] || 0) + n;
    this.net.add(key, n);
  }

  toggleMute(q) {
    const k = q.name.toLowerCase();
    if (this.muted.has(k)) this.muted.delete(k);
    else { this.muted.add(k); q.say = null; q.emote = null; }
    return this.muted.has(k);
  }

  isMuted(q) { return this.muted.has(q.name.toLowerCase()); }

  leave() { this.net.leave(); }
}
