// Weapon and equipment tables. Names are our own.

export const WEAPONS = {
  knife: {
    name: 'Combat Knife', slot: 'knife', vm: 'knife', damage: 40, backDamage: 120, range: 1.9,
    interval: 0.55, speed: 5.3, reward: 1500, draw: 0.6
  },
  p9: {
    name: 'P9 Sidearm', slot: 'secondary', vm: 'pistol', price: 300, damage: 30, interval: 0.15, auto: false,
    mag: 18, reserve: 72, reload: 2.2, draw: 0.7, spread: 0.008, moveSpread: 0.028, kick: 0.016, climb: 0.55,
    falloff: 0.9, pen: 0.55, speed: 5.0, reward: 300, wallbang: 0.25, sound: 'pistol'
  },
  smg: {
    name: 'SM-30', slot: 'primary', vm: 'smg', price: 1250, damage: 25, interval: 0.075, auto: true,
    mag: 30, reserve: 120, reload: 2.5, draw: 0.75, spread: 0.014, moveSpread: 0.018, kick: 0.011, climb: 0.8,
    falloff: 0.86, pen: 0.6, speed: 4.9, reward: 600, wallbang: 0.3, sound: 'smg'
  },
  ak: {
    name: 'K-74 Rifle', slot: 'primary', vm: 'ak', price: 2700, team: 'raider', damage: 35, interval: 0.1, auto: true,
    mag: 30, reserve: 90, reload: 2.6, draw: 0.85, spread: 0.0038, moveSpread: 0.075, kick: 0.017, climb: 1,
    falloff: 0.98, pen: 0.77, speed: 4.5, reward: 300, wallbang: 0.55, sound: 'ak'
  },
  m4: {
    name: 'M4 Carbine', slot: 'primary', vm: 'm4', price: 3100, team: 'sentinel', damage: 32, interval: 0.09, auto: true,
    mag: 30, reserve: 90, reload: 3.0, draw: 0.85, spread: 0.0032, moveSpread: 0.07, kick: 0.0135, climb: 0.9,
    falloff: 0.97, pen: 0.72, speed: 4.65, reward: 300, wallbang: 0.5, sound: 'm4'
  },
  awp: {
    name: 'Longbow', slot: 'primary', vm: 'sniper', price: 4750, damage: 110, interval: 1.45, auto: false,
    mag: 5, reserve: 30, reload: 3.3, draw: 1.1, spread: 0.075, scopedSpread: 0.0008, moveSpread: 0.14, kick: 0.05, climb: 1,
    falloff: 0.99, pen: 0.97, speed: 4.1, scopedSpeed: 2.0, reward: 100, wallbang: 0.7, scope: true, sound: 'awp'
  }
};

export const GRENADES = {
  he: { name: 'Frag Grenade', price: 300, fuse: 1.7, max: 1 },
  flash: { name: 'Flashbang', price: 200, fuse: 1.6, max: 2 },
  smoke: { name: 'Smoke Grenade', price: 300, fuse: 2.2, max: 1 }
};

export const GEAR = {
  armor: { name: 'Kevlar Vest', price: 650 },
  helmet: { name: 'Vest + Helmet', price: 1000 },
  kit: { name: 'Defuse Kit', price: 400, team: 'sentinel' }
};

export const DEFAULT_PISTOL = 'p9';

/** A weapon instance with full ammunition. */
export function makeWeapon(id) {
  const def = WEAPONS[id];
  return { id, mag: def.mag || 0, reserve: def.reserve || 0 };
}

/**
 * Spray pattern: the view climbs for the first shots, then sweeps side to
 * side, like the rifles players know how to control by pulling down.
 */
export function recoilStep(def, shot) {
  const up = def.kick * (shot < 9 ? 1 : 0.22);
  const sway = shot < 5 ? 0.12 : Math.sin((shot - 5) * 0.42) * 0.95;
  return { pitch: up * def.climb, yaw: def.kick * sway * 0.7 };
}

/** Damage after armour. `zone` is head, body or legs. */
export function damageTo(target, def, zone, distance) {
  let damage = def.damage * Math.pow(def.falloff, distance / 10);
  if (zone === 'head') damage *= 4;
  else if (zone === 'legs') damage *= 0.75;
  const armoured = zone === 'head' ? target.helmet && target.armor > 0 : zone === 'body' && target.armor > 0;
  let armorLoss = 0;
  if (armoured) {
    const through = damage * def.pen;
    armorLoss = Math.ceil((damage - through) * 0.5);
    damage = through;
  }
  return { damage: Math.max(1, Math.round(damage)), armorLoss };
}
