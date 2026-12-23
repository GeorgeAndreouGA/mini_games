// What travels between the server's match and the players' browsers. Kept
// small: actors go as rows of numbers, in the order of their ids.

export const INPUT = { crouch: 1, ground: 2, use: 4, walk: 8 };
const ACTOR = { alive: 1, crouch: 2, bomb: 4, helmet: 8, kit: 16, ground: 32, raider: 64 };
const REFS = ['actor', 'victim', 'attacker'];

export const round2 = (v) => Math.round(v * 100) / 100;
export const round3 = (v) => Math.round(v * 1000) / 1000;
const point = (p) => ({ x: round2(p.x), y: round2(p.y), z: round2(p.z) });

/** Events name actors by object; on the wire they go by id. */
export function encodeEvent(event) {
  const out = { ...event };
  for (const key of REFS) if (out[key]) out[key] = out[key].id;
  if (typeof out.grenade === 'object') delete out.grenade;
  for (const key of ['point', 'origin', 'end', 'dir']) if (out[key]) out[key] = point(out[key]);
  delete out.aim;
  return out;
}

export function decodeEvent(event, actors) {
  const out = { ...event };
  for (const key of REFS) if (typeof out[key] === 'number') out[key] = actors[out[key]];
  return out;
}

function row(a, epoch) {
  const flags = (a.alive ? ACTOR.alive : 0) | (a.crouching ? ACTOR.crouch : 0) | (a.hasBomb ? ACTOR.bomb : 0) |
    (a.helmet ? ACTOR.helmet : 0) | (a.kit ? ACTOR.kit : 0) | (a.onGround ? ACTOR.ground : 0) | (a.team === 'raider' ? ACTOR.raider : 0);
  const { primary, secondary, he, flash, smoke } = a.inventory;
  const held = a.inventory[a.active];
  return [
    round2(a.pos.x), round2(a.pos.y), round2(a.pos.z), round3(a.yaw), round3(a.pitch), flags,
    Math.max(0, a.hp), Math.round(a.armor), a.active, primary?.id || '', secondary?.id || '', he, flash, smoke,
    a.money, a.kills, a.deaths, epoch, a.action === 'plant' ? 1 : a.action === 'defuse' ? 2 : 0, round2(a.progress || 0),
    held?.mag ?? 0, held?.reserve ?? 0, round2(Math.max(0, a.reloadTimer || 0)), round2(a.vel.x), round2(a.vel.z),
    round2(Math.min(9, a.sinceShot ?? 9)), a.scoped || 0
  ];
}

export function readRow(r) {
  const flags = r[5];
  return {
    x: r[0], y: r[1], z: r[2], yaw: r[3], pitch: r[4],
    alive: !!(flags & ACTOR.alive), crouching: !!(flags & ACTOR.crouch), hasBomb: !!(flags & ACTOR.bomb),
    helmet: !!(flags & ACTOR.helmet), kit: !!(flags & ACTOR.kit), onGround: !!(flags & ACTOR.ground),
    team: flags & ACTOR.raider ? 'raider' : 'sentinel',
    hp: r[6], armor: r[7], active: r[8], primary: r[9], secondary: r[10], he: r[11], flash: r[12], smoke: r[13],
    money: r[14], kills: r[15], deaths: r[16], epoch: r[17], action: [null, 'plant', 'defuse'][r[18]], progress: r[19],
    mag: r[20], reserve: r[21], reloadTimer: r[22], vx: r[23], vz: r[24], sinceShot: r[25], scoped: r[26]
  };
}

export const roster = (match) => match.actors.map((a) => [a.name, a.isBot ? 1 : 0]);

/** Everything a browser needs to draw this instant. `epochs` is by actor id. */
export function snapshot(match, epochs, events = []) {
  const b = match.bomb;
  let serial = match.serial || 0;
  for (const thing of [...match.grenades, ...match.smokes]) thing.nid = thing.nid || ++serial;
  match.serial = serial;
  return {
    c: round3(match.clock), ph: match.phase, tm: round2(match.time), lf: round2(match.liveFor), rd: match.round,
    sc: match.score, sd: match.sides,
    b: [b.state, round2(b.pos.x), round2(b.pos.y), round2(b.pos.z), round2(b.timer), b.site, b.carrier ? b.carrier.id : -1],
    a: match.actors.map((a) => row(a, epochs[a.id] || 0)),
    g: match.grenades.map((g) => [g.nid, g.type, round2(g.pos.x), round2(g.pos.y), round2(g.pos.z)]),
    sm: match.smokes.map((s) => [s.nid, round2(s.x), round2(s.y), round2(s.z), s.radius, round2(s.time)]),
    sp: match.strategy.spotted.filter((s) => match.clock - s.time < 1.5)
      .map((s) => [s.team, s.id, round2(s.pos.x), round2(s.pos.z), round2(match.clock - s.time)]),
    e: events
  };
}
