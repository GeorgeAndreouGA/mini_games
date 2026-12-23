// Bot players. Each one produces the same command object a person does.
import { wx, wz } from '../map/layout.js';
import { eyeOf, forwardOf, inSite, siteCentre } from './match.js';
import { WEAPONS } from './weapons.js';

export const SKILL = {
  easy: { reaction: 0.62, error: 0.085, turn: 5, head: 0.05, recoil: 0.2, hearing: 0.6 },
  normal: { reaction: 0.4, error: 0.048, turn: 7.5, head: 0.16, recoil: 0.5, hearing: 1 },
  hard: { reaction: 0.24, error: 0.024, turn: 11, head: 0.34, recoil: 0.8, hearing: 1.2 }
};

const point = ([col, row]) => ({ x: wx(col), z: wz(row) });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const yawTo = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createBrain(match, me) {
  const { def } = match.map;
  const { points: POINTS, routes: ROUTES, spawns: SPAWNS } = def;
  const rng = () => match.rng();
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const skill = () => SKILL[match.difficulty] || SKILL.normal;

  let plan;
  let path = null;
  let goal = null;
  let repath = 0;
  let target = null;
  let seen = 0;
  let lost = 99;
  let lastKnown = null;
  let look = 0;
  let noise = { yaw: 0, pitch: 0, t: 0 };
  let burst = 0;
  let pause = 0;
  let strafe = 1;
  let strafeT = 0;
  let aimHead = false;
  let perceive = 0;
  let stuck = { t: 0, x: 0, z: 0, hop: false };
  let heardAt = null;
  let heardT = 99;
  let throwing = 0;
  let throwAt = null;
  let lookT = 0;
  let holding = false;

  function newRound() {
    path = null;
    goal = null;
    target = null;
    lastKnown = null;
    heardAt = null;
    seen = 0;
    lost = 99;
    heardT = 99;
    burst = 0;
    throwing = 0;
    holding = false;
    look = me.yaw;
    buy();
    const mates = match.actors.filter((a) => a.team === me.team);
    const index = mates.indexOf(me);
    if (me.team === 'raider') {
      const site = match.strategy.site;
      const route = rng() < 0.15 ? def.lurk : pick(ROUTES[site]);
      const holds = POINTS[site === 'A' ? 'holdA' : 'holdB'];
      plan = {
        site,
        steps: [...POINTS[route].map(point), point(pick(holds))],
        step: 0,
        // Not everyone runs off at the same moment.
        delay: rng() * 2.5
      };
    } else {
      const post = ['holdA', 'holdB', 'holdA', 'holdB', 'holdMid'][index % 5];
      const spot = POINTS[post][(index * 3 + Math.floor(rng() * 2)) % POINTS[post].length];
      plan = { site: post === 'holdB' ? 'B' : 'A', steps: [point(spot)], step: 0, delay: rng() * 0.6 };
    }
  }

  function buy() {
    const rifle = me.team === 'raider' ? 'ak' : 'm4';
    const want = (id) => match.buy(me, id);
    if (match.round === 1 || match.round === 7) {
      if (rng() < 0.6) want('armor');
      else {
        if (rng() < 0.5) want('flash');
        if (me.team === 'sentinel') want('kit');
      }
      return;
    }
    if (!me.inventory.primary) {
      if (me.money >= 5750 && rng() < 0.14) want('awp');
      else if (me.money >= WEAPONS[rifle].price + 650) want(rifle);
      else if (me.money >= 1900 && me.money < 2700 && rng() < 0.65) want('smg');
    }
    if (me.inventory.primary && me.money >= 1000) want('helmet');
    else if (me.money >= 1400 && rng() < 0.5) want('armor');
    if (me.inventory.primary) {
      if (me.team === 'sentinel' && rng() < 0.6) want('kit');
      if (rng() < 0.45) want('he');
      if (rng() < 0.3) want('flash');
      if (rng() < 0.2) want('smoke');
    }
  }

  function visibleEnemy() {
    const eye = eyeOf(me);
    const forward = forwardOf(me.yaw);
    let best = null;
    let bestScore = Infinity;
    for (const a of match.actors) {
      if (!a.alive || a.team === me.team) continue;
      const dx = a.pos.x - me.pos.x;
      const dz = a.pos.z - me.pos.z;
      const dist = Math.hypot(dx, dz);
      const facing = (dx * forward.x + dz * forward.z) / (dist || 1);
      if (dist > match.sight) continue;
      // A 115 degree view, a little more for someone close by.
      if (dist > 4 && facing < (a === target ? 0.1 : 0.54)) continue;
      const head = eyeOf(a);
      const chest = { x: a.pos.x, y: a.pos.y + (a.crouching ? 0.8 : 1.2), z: a.pos.z };
      if (!match.grid.clear(eye, head) && !match.grid.clear(eye, chest)) continue;
      if (match.smokeBetween(eye, head)) continue;
      const score = dist * (a === target ? 0.6 : 1);
      if (score < bestScore) {
        best = a;
        bestScore = score;
      }
    }
    return best;
  }

  function goTo(to, dt) {
    repath -= dt;
    if (!path || !goal || flat(goal, to) > 1 || repath <= 0) {
      goal = { x: to.x, z: to.z };
      path = match.nav.findPath(me.pos.x, me.pos.z, to.x, to.z) || [];
      repath = 2.5 + rng();
    }
    while (path.length && flat(me.pos, path[0]) < 0.45) path.shift();
    return path[0] || null;
  }

  /** Turn a world direction into strafe/forward amounts for the current yaw. */
  function walk(cmd, toward) {
    const dx = toward.x - me.pos.x;
    const dz = toward.z - me.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const f = forwardOf(cmd.yaw);
    cmd.moveZ = (dx * f.x + dz * f.z) / d;
    cmd.moveX = (dx * -f.z + dz * f.x) / d;
  }

  function turn(cmd, yaw, pitch, dt, rate) {
    const k = 1 - Math.exp(-rate * dt);
    cmd.yaw = me.yaw + wrap(yaw - me.yaw) * k;
    cmd.pitch = me.pitch + (pitch - me.pitch) * k;
  }

  /** Which way trouble is likely to come from while holding a spot. */
  function watchDirection() {
    const [col, row] = SPAWNS[me.team === 'raider' ? 'sentinel' : 'raider'][0];
    const route = match.nav.findPath(me.pos.x, me.pos.z, wx(col), wz(row));
    const ahead = route && route.find((p) => flat(me.pos, p) > 2);
    return ahead ? yawTo(me.pos, ahead) : me.yaw;
  }

  function fight(cmd, dt) {
    const s = skill();
    const dist = flat(me.pos, target.pos);
    const eye = eyeOf(me);
    const aimY = target.pos.y + (aimHead ? (target.crouching ? 1.15 : 1.62) : target.crouching ? 0.8 : 1.22);
    noise.t -= dt;
    if (noise.t <= 0) {
      const spread = s.error * (1 + 2.2 * Math.exp(-(seen - s.reaction) * 2.5)) * Math.min(1.6, 0.6 + dist / 30);
      noise = { yaw: (rng() - 0.5) * 2 * spread, pitch: (rng() - 0.5) * spread, t: 0.18 + rng() * 0.2 };
    }
    const yaw = yawTo(me.pos, target.pos) + noise.yaw - me.punch.yaw * s.recoil;
    const pitch = Math.atan2(aimY - eye.y, dist) + noise.pitch - me.punch.pitch * s.recoil;
    turn(cmd, yaw, pitch, dt, seen < s.reaction ? s.turn * 0.35 : s.turn);
    if (seen < s.reaction) return;

    const w = match.weaponOf(me);
    if (!w || me.active === 'knife') {
      walk(cmd, target.pos);
      cmd.fire = dist < 1.9;
      return;
    }
    const def = WEAPONS[w.id];
    const off = Math.abs(wrap(yaw - cmd.yaw)) + Math.abs(pitch - cmd.pitch);
    const lined = off < Math.atan2(0.45, dist) + s.error;
    if (def.scope) {
      if (!me.scoped) cmd.alt = !me.alted;
      else if (lined && seen > s.reaction + 0.45) cmd.fire = !me.fired;
      return;
    }
    pause -= dt;
    if (pause <= 0 && lined) {
      if (burst <= 0) burst = def.auto ? (dist > 25 ? 2 + Math.floor(rng() * 2) : dist > 11 ? 4 + Math.floor(rng() * 4) : 12) : 1;
      cmd.fire = def.auto ? true : !me.fired;
      // Count this shot once the weapon is ready to fire it.
      if (me.fireTimer <= dt && cmd.fire) burst--;
      if (burst <= 0) pause = def.auto ? 0.16 + rng() * 0.3 + dist * 0.006 : 0.14 + rng() * 0.22 * (1 + s.error * 8);
    }
    // Stand still to shoot straight; sidestep between bursts and up close.
    strafeT -= dt;
    if (strafeT <= 0) {
      strafe = rng() < 0.5 ? -1 : 1;
      strafeT = 0.35 + rng() * 0.6;
    }
    if (pause > 0 || dist < 7) cmd.moveX = strafe;
    else if (dist > 14 && dist < 30 && match.difficulty !== 'easy') cmd.crouch = (me.id + Math.floor(match.clock / 3)) % 3 === 0;
  }

  /** Throw a grenade at a remembered spot; returns true while busy with it. */
  function lob(cmd, dt) {
    if (throwing <= 0) return false;
    throwing -= dt;
    if (!me.inventory.he || !throwAt) {
      throwing = 0;
      return false;
    }
    cmd.weapon = 'he';
    const dist = flat(me.pos, throwAt);
    turn(cmd, yawTo(me.pos, throwAt), Math.min(0.6, dist * 0.018), dt, 12);
    if (me.active === 'he' && me.drawTimer <= 0 && Math.abs(wrap(yawTo(me.pos, throwAt) - cmd.yaw)) < 0.1) {
      cmd.fire = true;
      throwing = 0;
    }
    return true;
  }

  function objective(cmd, dt) {
    const bomb = match.bomb;
    let to = null;
    let arrive = 0.9;
    let run = true;

    if (me.team === 'raider') {
      if (bomb.state === 'planted') {
        if (!plan.guard) {
          const holds = POINTS[bomb.site === 'A' ? 'holdA' : 'holdB'];
          plan.guard = point(pick(holds));
        }
        to = plan.guard;
      } else if (bomb.state === 'dropped') {
        const nearest = match.alive('raider').filter((a) => a.isBot).sort((a, b) => flat(a.pos, bomb.pos) - flat(b.pos, bomb.pos))[0];
        if (nearest === me) {
          to = bomb.pos;
          arrive = 0.3;
        }
      }
      if (me.hasBomb && bomb.state === 'carried') {
        const centre = siteCentre(def, plan.site);
        const here = inSite(def, me.pos);
        if (here && (flat(me.pos, centre) < 3.5 || me.action === 'plant' || match.time < 25)) {
          cmd.use = true;
          cmd.pitch = -0.5;
          return;
        }
        // Follow the route first, then head for the middle of the site.
        to = plan.step < plan.steps.length - 1 ? plan.steps[plan.step] : centre;
        arrive = 1.6;
        if (match.time < 45) to = centre;
      }
    } else if (bomb.state === 'planted') {
      const d = flat(me.pos, bomb.pos);
      if (d < 1.2 && (!bomb.defuser || bomb.defuser === me)) {
        cmd.use = true;
        turn(cmd, yawTo(me.pos, bomb.pos), -0.6, dt, 6);
        return;
      }
      to = bomb.pos;
      arrive = bomb.defuser && bomb.defuser !== me ? 4 : 0.8;
    } else {
      // Rotate when team mates report attackers piling up somewhere else.
      const fresh = match.strategy.spotted.filter((s) => s.team === me.team && match.clock - s.time < 5);
      for (const name of ['A', 'B']) {
        const c = siteCentre(def, name);
        const many = new Set(fresh.filter((s) => flat(s.pos, c) < 14).map((s) => s.id)).size;
        const leaving = many >= 3 ? me.id % 5 !== 0 : many >= 1 && me.id % 2 === 0;
        if (leaving && plan.site !== name) {
          plan = { site: name, steps: [point(pick(POINTS[name === 'A' ? 'holdA' : 'holdB']))], step: 0, delay: 0 };
        }
      }
    }

    if (!to) {
      if (plan.delay > 0) {
        plan.delay -= dt;
        return;
      }
      to = plan.steps[plan.step];
      arrive = plan.step < plan.steps.length - 1 ? 1.8 : 0.8;
      // Defenders walk quietly once they are close to their post.
      if (me.team === 'sentinel' && plan.step === plan.steps.length - 1) run = flat(me.pos, to) > 6;
      // Attackers slow down and listen before they reach the site.
      if (me.team === 'raider' && plan.step === plan.steps.length - 1 && match.time > 50) run = false;
    }

    if (flat(me.pos, to) < arrive) {
      if (to === plan.steps[plan.step] && plan.step < plan.steps.length - 1) {
        plan.step++;
        return;
      }
      // Holding: watch the approach and glance around now and then.
      holding = true;
      lookT -= dt;
      if (lookT <= 0) {
        look = watchDirection() + (rng() - 0.5) * 0.9;
        lookT = 1.2 + rng() * 2;
      }
      turn(cmd, look, 0, dt, 4);
      return;
    }

    holding = false;
    const next = goTo(to, dt);
    if (!next) return;
    const ahead = heardT < 2.5 && heardAt ? yawTo(me.pos, heardAt) : yawTo(me.pos, next);
    turn(cmd, ahead, 0, dt, 7);
    walk(cmd, next);
    cmd.walk = !run;

    // Unstick: hop, then find a new way.
    stuck.t += dt;
    if (stuck.t > 0.8) {
      const moved = Math.hypot(me.pos.x - stuck.x, me.pos.z - stuck.z);
      stuck = { t: 0, x: me.pos.x, z: me.pos.z, hop: moved < 0.35 };
      if (stuck.hop) {
        path = null;
        cmd.jump = true;
        cmd.moveX = rng() < 0.5 ? -1 : 1;
      }
    }
  }

  return {
    newRound,

    hurt(attacker) {
      if (!attacker || attacker === me || target) return;
      heardAt = { x: attacker.pos.x, z: attacker.pos.z };
      heardT = 0;
      lost = 99;
    },

    hear(pos) {
      if (target) return;
      if (flat(me.pos, pos) < 30 * skill().hearing) {
        heardAt = { x: pos.x, z: pos.z };
        heardT = 0;
      }
    },

    think(dt) {
      const cmd = { yaw: me.yaw, pitch: me.pitch, moveX: 0, moveZ: 0, fire: false, alt: false };
      if (match.phase === 'freeze') return cmd;
      if (me.flashTime > 1) {
        cmd.moveX = strafe;
        cmd.moveZ = -0.4;
        cmd.yaw = me.yaw + Math.sin(match.clock * 3 + me.id) * dt;
        return cmd;
      }
      heardT += dt;
      perceive -= dt;
      if (perceive <= 0) {
        perceive = 0.09 + rng() * 0.05;
        const found = visibleEnemy();
        if (found !== target) {
          if (found) {
            // Waiting on an angle, or already tracking someone, means a quicker shot.
            const expected = holding || (lastKnown && flat(lastKnown, found.pos) < 4 && lost < 1.5);
            seen = expected ? skill().reaction * 0.55 : 0;
            aimHead = rng() < skill().head;
            noise.t = 0;
            match.strategy.spotted.push({ team: me.team, id: found.id, pos: { x: found.pos.x, z: found.pos.z }, time: match.clock });
            if (match.strategy.spotted.length > 40) match.strategy.spotted.shift();
          }
          target = found;
        }
      }
      if (target && !target.alive) {
        target = null;
        lastKnown = null;
      }

      const w = match.weaponOf(me);
      const primary = me.inventory.primary;
      const best = primary && primary.mag + primary.reserve > 0 ? 'primary' : 'secondary';
      if (me.active !== best && throwing <= 0 && me.action !== 'plant') cmd.weapon = best;

      if (target) {
        seen += dt;
        lost = 0;
        lastKnown = { x: target.pos.x, y: target.pos.y, z: target.pos.z };
        // A defender mid-defuse stays on the bomb if the enemy is far off.
        fight(cmd, dt);
      } else {
        lost += dt;
        burst = 0;
        if (w && w.mag === 0) cmd.reload = true;
        else if (w && lost > 2 && w.mag < WEAPONS[w.id].mag * 0.45) cmd.reload = true;
        if (lastKnown && me.inventory.he && lost > 0.5 && lost < 0.7 && throwing <= 0) {
          const d = flat(me.pos, lastKnown);
          if (d > 9 && d < 26 && rng() < 0.3) {
            throwing = 2.5;
            throwAt = { ...lastKnown };
          }
        }
        const bombBusy = match.bomb.state === 'planted' && me.team === 'sentinel';
        if (lob(cmd, dt)) {
          /* busy throwing */
        } else if (lastKnown && lost < 2.2 && !bombBusy && !me.hasBomb) {
          // Keep the sights where they vanished, then edge forward.
          turn(cmd, yawTo(me.pos, lastKnown), 0, dt, 6);
          if (lost > 1) {
            const next = goTo(lastKnown, dt);
            if (next) walk(cmd, next);
          }
        } else {
          objective(cmd, dt);
        }
      }
      return cmd;
    }
  };
}
