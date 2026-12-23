// Bazaar Breach: puts the simulation, the renderer and the interface together.
import * as THREE from 'three';
import { buildMap } from './map/build.js';
import { wx, wz } from './map/layout.js';
import { MAP_IDS } from './map/maps/index.js';
import { onProgress } from './engine/assets.js';
import { createEffects } from './engine/effects.js';
import { LIGHT, addLights } from './engine/lighting.js';
import { createSoldiers, loadSoldierKit } from './engine/soldiers.js';
import { createSound } from './engine/sound.js';
import { createViewmodel } from './engine/viewmodel.js';
import { createWeather } from './engine/weather.js';
import { createWorld } from './engine/world.js';
import { createInput } from './input/input.js';
import { OnlineMatch } from './net/client.js';
import { Match, eyeOf, forwardOf, inSite, rayActor } from './sim/match.js';
import { WEAPONS } from './sim/weapons.js';
import { WEATHER, WEATHER_IDS } from './sim/weather.js';
import { createHud } from './ui/hud.js';
import { createMenu, loadSettings } from './ui/menu.js';

const STEP = 1 / 60;
const FOV = [70, 32, 14]; // hip, first zoom, second zoom
const $ = (id) => document.getElementById(id);

const touch = window.matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
document.body.classList.toggle('touch', touch);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const settings = loadSettings(touch);
const sound = createSound();
const canvas = $('view');

let state = 'loading'; // loading, menu, playing, paused, ended
let renderer;
let world = null; // the map on screen
let weather;
let weatherId = 'clear';
let soldiers;
let effects;
let viewmodel;
let hud;
let match = null;
let player = null;
let previous = [];
let places = [];
let accumulator = 0;
let last = performance.now();
let held = false; // tests stop the clock and step it by hand

const camera = new THREE.PerspectiveCamera(FOV[0], 1, 0.06, 500);
camera.rotation.order = 'YXZ';

const look = {
  height: 1.62, shake: 0, deathTime: 0, spectating: null, killer: null,
  beep: 0, shots: 0, onTarget: 0
};

const menu = createMenu(settings, {
  onVolume: (v) => sound.setVolume(v),
  onPlay: () => startMatch(),
  onStage: () => stage(),
  onJoin: (name) => joinOnline(name),
  onLeave: () => leaveOnline()
});
sound.setVolume(settings.volume);

hud = createHud({
  onBuy: (id) => tryBuy(id),
  onBuyClose: () => closeBuy()
});

const input = createInput(canvas, settings, {
  buyOpen: () => hud.buyOpen,
  buyKey(index) {
    const id = hud.shopItem(index);
    if (id) tryBuy(id);
  },
  toggleBuy() {
    if (state !== 'playing') return;
    if (hud.buyOpen) closeBuy();
    else openBuy();
  },
  board(show) {
    if (!match) return;
    const board = $('board');
    const open = show === 'toggle' ? board.hidden : show;
    if (open) hud.renderBoard(match);
    board.hidden = !open;
  },
  pause: () => pause(),
  spectating: () => !!player && !player.alive,
  nextSpectate() {
    const mates = match.alive(player.team);
    if (!mates.length) return;
    const at = mates.indexOf(look.spectating);
    look.spectating = mates[(at + 1) % mates.length];
  }
});

/* ---------------- sizing ---------------- */

let ratio = 1;

function maxRatio() {
  const device = window.devicePixelRatio || 1;
  if (settings.quality === 'low') return Math.min(device, 1) * 0.8;
  if (settings.quality === 'high') return Math.min(device, 2);
  return Math.min(device, touch ? 1.5 : 1.75);
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  viewmodel?.resize(width / height);
}

/* ---------------- maps and weather ---------------- */

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(LIGHT.fog, LIGHT.density.value);
const lights = addLights(scene, new THREE.Vector3(0, 1, 0));
const worlds = new Map();
let worldOptions = {};
const probes = (x, z, into) => world.probes(x, z, into);

function loadWorld(id) {
  if (!worlds.has(id)) worlds.set(id, createWorld(buildMap(id), worldOptions));
  return worlds.get(id);
}

// "Random" never repeats what the last match had.
const roll = (ids, choice, last) => {
  if (choice !== 'random') return choice;
  const others = ids.filter((id) => id !== last);
  return others[Math.floor(Math.random() * others.length)];
};

let staging = Promise.resolve();
let lighting = null; // what the view model was last dressed in
let stageNumber = 0;
let lastRoll = {};

/** Put the chosen (or a random, or the server's) map and weather on screen. */
function stage(fixed) {
  const turn = ++stageNumber;
  const mapId = fixed?.map || roll(MAP_IDS, settings.map, lastRoll.map);
  const sky = fixed?.weather || roll(WEATHER_IDS, settings.weather, lastRoll.weather);
  lastRoll = { map: mapId, weather: sky };
  menu.ready(false);
  staging = (async () => {
    const next = await loadWorld(mapId);
    if (turn !== stageNumber) return;
    const look = await weather.apply(sky, next);
    if (!look || turn !== stageNumber) return;
    if (world !== next) {
      if (world) scene.remove(world.group);
      scene.add(next.group);
      world = next;
      tourTime = 0;
    }
    weatherId = sky;
    hud.setMap(world.map, WEATHER[sky].name);
    lighting = { ...look, sun: world.sun };
    viewmodel?.setSky(lighting);
  })();
  staging.then(() => {
    if (turn === stageNumber && soldiers && viewmodel) menu.ready(true);
  }, (error) => {
    console.error(error);
    worlds.delete(mapId);
    if (turn === stageNumber) menu.fail('Loading failed. Reload to try again.');
  });
  return staging;
}

/* ---------------- screens ---------------- */

function setPlaying(on) {
  input.setActive(on);
  $('hud').hidden = !on;
  $('touch').hidden = !(on && touch);
}

let starting = false;

async function startMatch() {
  if (starting) return;
  starting = true;
  sound.start();
  try {
    await staging;
  } finally {
    starting = false;
  }
  begin(new Match({
    map: world.map,
    perTeam: Number(settings.size),
    difficulty: settings.difficulty,
    playerTeam: settings.team,
    sight: WEATHER[weatherId].sight
  }));
}

/** Put the player into `next`, on the map that is on screen. */
function begin(next) {
  sound.ambience(weatherId);
  match = next;
  player = match.player;
  previous = match.actors.map((a) => ({ ...a.pos }));
  places = match.actors.map((a) => ({ ...a.pos }));
  accumulator = 0;
  soldiers.reset();
  hud.reset();
  for (const id of ['menu', 'pause', 'end', 'board']) $(id).hidden = true;
  state = 'playing';
  setPlaying(true);
  newRound();
  closeBuy(false);
  handle(match.drain());
  document.activeElement?.blur();
  if (!touch) input.lock();
}

function newRound() {
  effects.reset();
  soldiers.reset();
  viewmodel.reset();
  closeBuy(false);
  input.setView(match.online ? match.spawnYaw : player.yaw, 0);
  input.standUp();
  look.spectating = null;
  look.killer = null;
  look.deathTime = 0;
  look.height = 1.62;
}

function pause() {
  if (state !== 'playing') return;
  closeBuy(false);
  state = 'paused';
  sound.ambience(null);
  input.setActive(false);
  $('touch').hidden = true;
  $('board').hidden = true;
  $('pause-title').textContent = match.online ? 'The match goes on' : 'Paused';
  $('quit').textContent = match.online ? 'Leave game' : 'Quit to menu';
  $('pause').hidden = false;
  if (document.pointerLockElement) document.exitPointerLock();
  $('resume').focus();
}

function resume() {
  if (state !== 'paused') return;
  $('pause').hidden = true;
  state = 'playing';
  setPlaying(true);
  last = performance.now();
  sound.start();
  sound.ambience(weatherId);
  document.activeElement?.blur();
  if (!touch) input.lock();
}

/* ---------------- online ---------------- */

let net = null;      // the connection, while online
let arriving = 0;    // counts matches the server has announced
let loading = false; // a new match's map is on its way

function joinOnline(name) {
  sound.start();
  if (!window.HubNet) return menu.online('Online play is not available here.');
  menu.online('Connecting…', true);
  if (net) {
    net.setProfile({ team: settings.team });
    return net.join(name);
  }
  const link = window.HubNet.connect({ game: 'bazaar-breach', room: 'arena', name, profile: { team: settings.team } });
  net = link;
  // Anything said after leaving is ignored.
  const on = (event, fn) => link.on(event, (data) => { if (net === link) fn(data); });
  on('welcome', () => menu.online('Joining the game…', true));
  on('refused', ({ message }) => {
    if (match?.online) {
      quitMatch();
      menu.showOnline(message);
    } else menu.online(message);
  });
  on('status', (status) => {
    if (status !== 'offline') return;
    if (match?.online) hud.announce('Connection lost', 'Trying to get back in…', 'alert', 30);
    else menu.online('Cannot reach the server. Still trying…');
  });
  on('closed', ({ message }) => {
    leaveOnline();
    if (match?.online) quitMatch();
    menu.showOnline(message);
  });
  on('game', ({ kind, data }) => {
    if (kind === 'start') enter(data);
    else if (!match?.online || loading) return;
    else if (kind === 'snap') match.receive(data);
    else if (kind === 'roster') match.setRoster(data);
  });
}

function leaveOnline() {
  const link = net;
  net = null;
  arriving++;
  loading = false;
  link?.leave();
}

/** The server has a match for us: load its map and step in. */
async function enter(start) {
  const turn = ++arriving;
  loading = true;
  menu.online('Loading the map…', true);
  try {
    await stage({ map: start.map, weather: start.weather });
  } catch (_) {
    return; // stage() has already said so
  }
  if (turn !== arriving || !net) return;
  loading = false;
  menu.online('');
  const paused = state === 'paused';
  begin(new OnlineMatch({ start, map: world.map, send: (data) => net?.input(data) }));
  hud.announce(world.map.def.name, `${WEATHER[weatherId].name}. Round ${match.round}.`, '', 4);
  if (paused) pause();
}

/** Drop the match on screen and go back to the menu. */
function quitMatch() {
  state = 'menu';
  sound.ambience(null);
  // A fresh pick behind the menu for whoever left it to chance.
  if (settings.map === 'random' || settings.weather === 'random') stage();
  match = player = null;
  setPlaying(false);
  soldiers.reset();
  effects.reset();
  hud.reset();
  for (const id of ['pause', 'end', 'board', 'buy']) $(id).hidden = true;
  for (const id of ['flash', 'fog', 'hurt']) $(id).style.opacity = 0;
  $('scope').hidden = true;
  if (document.pointerLockElement) document.exitPointerLock();
  menu.show();
}

function toMenu() {
  if (match?.online) leaveOnline();
  quitMatch();
}

function playAgain() {
  if (starting) return;
  if (settings.map === 'random' || settings.weather === 'random') stage();
  startMatch();
}

function endMatch(winner) {
  state = 'ended';
  sound.ambience(null);
  const won = winner === player.squad;
  setPlaying(false);
  closeBuy(false);
  $('board').hidden = true;
  $('scope').hidden = true;
  if (document.pointerLockElement) document.exitPointerLock();
  const title = $('end-title');
  title.textContent = won ? 'Victory' : 'Defeat';
  title.className = won ? 'won' : 'lost';
  $('end-score').textContent = `Your team ${match.score[player.squad]} : ${match.score[1 - player.squad]} them. You: ${player.kills} kills, ${player.deaths} deaths.`;
  hud.renderBoard(match, $('end-board'));
  $('again').hidden = !!match.online;
  $('end-next').hidden = !match.online;
  $('end').hidden = false;
  if (won) window.HubScores?.add('bazaar-breach', 1, { unit: 'wins' });
}

/* ---------------- buying ---------------- */

function openBuy() {
  if (!player?.alive || !match.canBuy(player)) return;
  hud.openBuy(match, player);
  // Free the mouse to click; this is not a pause.
  if (document.pointerLockElement) document.exitPointerLock();
}

function closeBuy(relock = true) {
  if (!hud.buyOpen) return;
  hud.closeBuy();
  if (relock && !touch && state === 'playing') input.lock();
}

function tryBuy(id) {
  if (!match || !player) return;
  if (match.buy(player, id)) handle(match.drain());
  else sound.deny();
}

/* ---------------- what happened ---------------- */

const muzzle = new THREE.Vector3();
const away = new THREE.Vector3();

/** Where the barrel of a soldier's gun is in the world. */
function muzzleOf(actor) {
  const soldier = soldiers.get(actor.id);
  const gun = soldier && (actor.active === 'secondary' ? soldier.pistol : soldier.rifle);
  if (!gun) {
    const eye = eyeOf(actor);
    return muzzle.set(eye.x, eye.y - 0.2, eye.z);
  }
  const length = actor.active === 'secondary' ? 0.18 : soldier.rifle.userData.muzzle || 0.5;
  muzzle.set(0, 0.02, length).applyQuaternion(gun.quaternion).add(gun.position);
  return soldier.root.localToWorld(muzzle);
}

function handle(events) {
  let impacts = 0;
  for (const e of events) {
    hud.event(e, match, player);
    viewmodel.onEvent(e, player, match);
    soldiers.react(e);
    const mine = e.actor === player;
    const at = mine ? null : e.actor?.pos;
    switch (e.type) {
      case 'round-start':
        if (e.round > 1) newRound();
        break;
      case 'shot': {
        sound.gun(e.weapon, mine ? null : e.origin);
        look.shots++;
        if (mine) {
          if (look.shots % 3 === 0 && !player.scoped) {
            away.set(0.14, -0.13, -0.7).applyQuaternion(camera.quaternion).add(camera.position);
            effects.tracer(away, e.end);
          }
        } else {
          const from = muzzleOf(e.actor);
          effects.muzzle(from);
          if (look.shots % 2 === 0 || e.weapon === 'awp') effects.tracer(from, e.end);
        }
        break;
      }
      case 'impact':
        effects.impact(e.point, e.normal, e.kind);
        if (impacts++ < 2) sound.impact(e.point, e.kind);
        break;
      case 'hit':
        if (e.weapon !== 'fall' && e.weapon !== 'bomb' && e.victim !== player) effects.blood(e.point, e.zone === 'head');
        if (e.attacker === player && e.victim !== player) {
          hud.hit(e.zone === 'head', e.victim.hp <= 0);
          sound.hitMarker(e.zone === 'head');
        }
        if (e.victim === player) {
          hud.hurtFrom(e.attacker && e.attacker !== player ? e.attacker.pos : null);
          sound.hurt();
          look.shake = Math.min(0.05, look.shake + e.damage * 0.0007);
        }
        break;
      case 'death':
        if (e.victim === player) {
          look.killer = e.attacker !== player ? e.attacker : null;
          look.deathTime = 0;
          closeBuy();
        }
        break;
      case 'swing':
        sound.swing(at, e.hit);
        break;
      case 'switch':
        if (mine) sound.draw();
        break;
      case 'reload':
        sound.reload(at, WEAPONS[e.weapon].reload);
        break;
      case 'dry':
        if (mine) sound.dry();
        break;
      case 'buy':
        if (mine) {
          sound.buy();
          hud.refreshBuy();
        }
        break;
      case 'footstep':
        sound.step(at, mine);
        break;
      case 'land':
        sound.land(at);
        break;
      case 'bounce':
        sound.bounce(e.point);
        break;
      case 'detonate':
        if (e.grenade === 'he') {
          effects.explosion(e.point, false);
          sound.explosion(e.point, false);
          shakeFrom(e.point, 0.07);
        } else if (e.grenade === 'flash') {
          effects.emit({ at: e.point, colour: 0xffffff, size: 3, grow: 14, life: 0.18, glow: true });
          sound.flashBang(e.point, player.flashTime);
        } else sound.smokePop(e.point);
        break;
      case 'plant-start':
        sound.planting(at);
        break;
      case 'defuse-start':
        sound.defusing(at);
        break;
      case 'planted':
        sound.bombPlanted();
        look.beep = 1;
        break;
      case 'explode':
        effects.explosion(e.point, true);
        sound.explosion(e.point, true);
        shakeFrom(e.point, 0.14);
        break;
      case 'round-end':
        sound.sting(e.winner === player.team);
        closeBuy();
        break;
      case 'match-end':
        endMatch(e.squad);
        break;
      default:
    }
  }
}

function shakeFrom(point, strength) {
  const d = Math.hypot(point.x - camera.position.x, point.z - camera.position.z);
  look.shake = Math.max(look.shake, strength * Math.max(0, 1 - d / 45));
}

/* ---------------- aiming help ---------------- */

/** The enemy under the sights, and whether one is close to them. */
function sights() {
  if (!player.alive) return { on: false, near: false };
  const eye = eyeOf(player);
  const dir = forwardOf(input.yaw + player.punch.yaw, input.pitch + player.punch.pitch);
  const wall = match.grid.cast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, 90);
  let on = false;
  let near = false;
  for (const a of match.actors) {
    if (!a.alive || a.team === player.team) continue;
    const chest = { x: a.pos.x - eye.x, y: a.pos.y + 1.15 - eye.y, z: a.pos.z - eye.z };
    const d = Math.hypot(chest.x, chest.y, chest.z);
    if ((chest.x * dir.x + chest.y * dir.y + chest.z * dir.z) / d < 0.99) continue;
    const head = eyeOf(a);
    if (match.smokeBetween(eye, head) || !(match.grid.clear(eye, head) || match.grid.clear(eye, { x: a.pos.x, y: a.pos.y + 1, z: a.pos.z }))) continue;
    near = true;
    if (rayActor(eye, dir, a, wall)) on = true;
  }
  return { on, near };
}

function autoFire(dt) {
  if (!touch) return false;
  const aim = sights();
  input.setFeel(camera.fov / FOV[0], aim.near ? 0.6 : 1);
  look.onTarget = aim.on ? look.onTarget + dt : 0;
  if (!settings.autoFire || look.onTarget < 0.12) return false;
  const w = match.weaponOf(player);
  if (!w || player.active === 'knife' || player.reloadTimer > 0) return false;
  const def = WEAPONS[w.id];
  if (def.scope && !player.scoped) return false;
  // Single-shot guns need the trigger let go between shots.
  return def.auto ? true : !player.fired;
}

/* ---------------- the clock ---------------- */

function simulate(dt) {
  accumulator += dt;
  let steps = 0;
  // An online match carries on behind the pause and end screens.
  while (match && accumulator >= STEP && steps < 6 && (state === 'playing' || match.online)) {
    match.actors.forEach((a, i) => Object.assign(previous[i], a.pos));
    const cmd = state === 'playing' ? input.command(player, match, autoFire(STEP)) : null;
    // The buy menu takes the mouse; do not shoot through it.
    if (cmd && hud.buyOpen) cmd.fire = cmd.alt = false;
    match.update(STEP, cmd && player.alive ? cmd : null);
    handle(match.drain());
    accumulator -= STEP;
    steps++;
  }
  if (steps === 6) accumulator = 0;
}

function smooth() {
  const alpha = Math.min(1, accumulator / STEP);
  match.actors.forEach((a, i) => {
    const from = previous[i];
    // A jump of metres is a respawn, not movement.
    const k = Math.abs(a.pos.x - from.x) + Math.abs(a.pos.z - from.z) > 2 ? 1 : alpha;
    places[i].x = from.x + (a.pos.x - from.x) * k;
    places[i].y = from.y + (a.pos.y - from.y) * k;
    places[i].z = from.z + (a.pos.z - from.z) * k;
  });
}

/* ---------------- camera ---------------- */

const boom = new THREE.Vector3();
const focus = new THREE.Vector3();

function playCamera(dt) {
  let fov = FOV[0];
  if (player.alive) {
    const at = places[player.id];
    look.height += ((player.crouching ? 1.15 : 1.62) - look.height) * Math.min(1, dt * 14);
    camera.position.set(at.x, at.y + look.height, at.z);
    camera.rotation.set(input.pitch + player.punch.pitch * 0.55, input.yaw + player.punch.yaw * 0.55, 0);
    fov = FOV[player.scoped];
  } else {
    look.deathTime += dt;
    let subject = look.spectating;
    if (!subject || !subject.alive || subject.team !== player.team) subject = look.spectating = match.alive(player.team)[0] || null;
    if (look.deathTime < 2.2 || !subject) {
      // Slump, turning toward whoever did it.
      const at = places[player.id];
      const fall = Math.min(1, look.deathTime * 2.5);
      camera.position.set(at.x, at.y + 1.62 - fall * 1.05, at.z);
      if (look.killer) {
        const yaw = Math.atan2(-(look.killer.pos.x - at.x), -(look.killer.pos.z - at.z));
        const turn = Math.atan2(Math.sin(yaw - camera.rotation.y), Math.cos(yaw - camera.rotation.y));
        camera.rotation.set(camera.rotation.x * (1 - dt * 3), camera.rotation.y + turn * Math.min(1, dt * 4), fall * 0.12);
      }
    } else {
      // Follow a team mate over the shoulder.
      const at = places[subject.id];
      focus.set(at.x, at.y + 1.75, at.z);
      const dir = forwardOf(subject.yaw, subject.pitch * 0.5 - 0.12);
      boom.set(-dir.x, -dir.y, -dir.z);
      const reach = match.grid.cast(focus.x, focus.y, focus.z, boom.x, boom.y, boom.z, 2.6);
      camera.position.copy(focus).addScaledVector(boom, Math.max(0.3, reach - 0.25));
      const turn = Math.atan2(Math.sin(subject.yaw - camera.rotation.y), Math.cos(subject.yaw - camera.rotation.y));
      camera.rotation.set(subject.pitch * 0.5 - 0.12, camera.rotation.y + turn * Math.min(1, dt * 9), 0);
    }
  }
  if (look.shake > 0.001 && !calm) {
    camera.rotation.x += (Math.random() - 0.5) * look.shake;
    camera.rotation.y += (Math.random() - 0.5) * look.shake;
  }
  look.shake *= Math.exp(-dt * 6);
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  if (!touch) input.setFeel(fov / FOV[0], 1);
}

// Slow looks around the map behind the menu. Each map lists its shots as
// [from cell, to cell, height, look at cell, look height].
const tourFrom = new THREE.Vector3();
let tourTime = 0;

function menuCamera(dt) {
  if (!world) return;
  if (!calm) tourTime += dt;
  const length = 11;
  const { tour } = world.map.def;
  const shot = tour[Math.floor(tourTime / length) % tour.length];
  const t = (tourTime % length) / length;
  const [from, to, height, target, targetHeight] = shot;
  tourFrom.set(wx(from[0]), height, wz(from[1]));
  camera.position.set(wx(to[0]), height, wz(to[1])).sub(tourFrom).multiplyScalar(t).add(tourFrom);
  camera.lookAt(wx(target[0]), targetHeight, wz(target[1]));
  if (camera.fov !== 62) {
    camera.fov = 62;
    camera.updateProjectionMatrix();
  }
}

/* ---------------- every frame ---------------- */

function hintFor() {
  if (!player.alive || match.phase === 'over') return '';
  const key = touch ? 'Use' : 'E';
  if (player.hasBomb && match.phase === 'live' && inSite(world.map.def, player.pos) && !player.action) return `Hold ${key} to plant the bomb`;
  if (player.team === 'sentinel' && match.phase === 'planted' && !player.action &&
    Math.hypot(player.pos.x - match.bomb.pos.x, player.pos.z - match.bomb.pos.z) < 1.6) return `Hold ${key} to defuse`;
  return '';
}

function updateInterface(dt) {
  if (!player.alive) {
    const spectate = $('spectate');
    spectate.hidden = !look.spectating || look.deathTime < 2.2;
    if (look.spectating) spectate.textContent = `Watching ${look.spectating.name} · ${touch ? 'tap' : 'click'} for the next`;
  } else $('spectate').hidden = true;

  const viewer = !player.alive && look.spectating && look.deathTime >= 2.2 ? look.spectating : player;
  const w = match.weaponOf(player);
  const spread = w && WEAPONS[w.id].spread ? Math.min(0.09, match.spreadOf(player, WEAPONS[w.id])) : 0.004;
  hud.update(match, player, dt, { spread, spectating: !player.alive, touch, hint: hintFor() });

  if (touch) {
    const canPlant = player.alive && player.hasBomb && match.phase === 'live' && !!inSite(world.map.def, player.pos);
    const canDefuse = player.alive && player.team === 'sentinel' && match.phase === 'planted' &&
      Math.hypot(player.pos.x - match.bomb.pos.x, player.pos.z - match.bomb.pos.z) < 1.6;
    $('tb-use').hidden = !(canPlant || canDefuse);
    $('tb-buy').hidden = !(player.alive && match.canBuy(player)) || hud.buyOpen;
    $('tb-scope').hidden = !(player.alive && w && WEAPONS[w.id].scope);
    $('tb-nade').hidden = !(player.inventory.he || player.inventory.flash || player.inventory.smoke);
  }
  if (hud.buyOpen && !match.canBuy(player)) closeBuy();

  $('flash').style.opacity = player.alive ? Math.min(1, Math.max(0, player.flashTime - 0.15) / 1.5).toFixed(3) : 0;
  let haze = 0;
  for (const s of match.smokes) {
    const d = Math.hypot(camera.position.x - s.x, camera.position.y - s.y, camera.position.z - s.z);
    haze = Math.max(haze, Math.min(0.94, (s.radius - d) / 1.2) * Math.min(1, s.time / 2.5));
  }
  $('fog').style.opacity = Math.max(0, haze).toFixed(3);

  if (match.phase === 'planted') {
    look.beep -= dt;
    if (look.beep <= 0) {
      look.beep = Math.max(0.14, match.bomb.timer / 30);
      sound.beep(match.bomb.pos, match.bomb.timer < 10);
    }
  }
  const ear = viewer === player ? player : viewer;
  sound.listen(camera.position, player.alive ? input.yaw : ear.yaw);
}

function render() {
  if (!world) return;
  renderer.clear();
  renderer.render(scene, camera);
  if (viewmodel && player?.alive && state !== 'menu') {
    renderer.clearDepth();
    renderer.render(viewmodel.scene, viewmodel.camera);
  }
}

function tick(dt) {
  weather.update(dt);
  if (state === 'menu' || state === 'loading') {
    menuCamera(dt);
  } else if (match) {
    const moving = state === 'playing' || match.online;
    if (moving) simulate(dt);
    if (!match) return;
    const running = moving ? dt : 0;
    smooth();
    playCamera(running);
    camera.updateMatrixWorld();
    soldiers.update(match, places, running, player.alive ? player : { team: player.team });
    effects.update(match, running);
    viewmodel.update(match, player, camera, running);
    if (state === 'playing') updateInterface(dt);
  }
  render();
}

/* ---------------- slow devices ---------------- */

let frames = 0;
let slowSum = 0;

/** In "auto", give up sharpness before giving up frame rate. */
function adapt(dt) {
  if (settings.quality !== 'auto' || state !== 'playing' || dt > 0.25) return;
  slowSum += dt;
  if (++frames < 90) return;
  const average = slowSum / frames;
  frames = 0;
  slowSum = 0;
  if (average > 1 / 42 && ratio > 0.7) {
    ratio = Math.max(0.7, ratio * 0.84);
    resize();
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  if (held) return;
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  // A paused picture does not change; spare the battery.
  if ((state === 'paused' || state === 'ended') && !match?.online) {
    last = now;
    return;
  }
  last = now;
  adapt(dt);
  tick(dt);
}

/* ---------------- start ---------------- */

async function boot() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.quality !== 'low', powerPreference: 'high-performance' });
  } catch (_) {
    menu.fail('This browser cannot show 3D (WebGL)');
    return;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.autoClear = false;
  ratio = maxRatio();
  onProgress((done, total) => menu.progress(done, total));
  try {
    const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), settings.quality === 'low' ? 2 : 8);
    worldOptions = { anisotropy, normalMaps: settings.quality !== 'low' };
    weather = createWeather(scene, lights, renderer);
    await stage();
    resize();
    state = 'menu';
    requestAnimationFrame(frame);
    const kit = await loadSoldierKit();
    soldiers = createSoldiers(scene, kit, probes);
    effects = await createEffects(scene);
    viewmodel = await createViewmodel(probes, renderer);
    viewmodel.setSky(lighting);
    resize();
    await staging;
    menu.ready();
  } catch (error) {
    console.error(error);
    menu.fail('Loading failed. Reload to try again.');
  }
}

$('resume').addEventListener('click', resume);
$('quit').addEventListener('click', toMenu);
$('pause-settings').addEventListener('click', () => menu.settingsFromPause());
$('again').addEventListener('click', playAgain);
$('end-quit').addEventListener('click', toMenu);
window.addEventListener('resize', () => {
  if (!renderer) return;
  resize();
  if (state === 'paused' || state === 'ended') render();
});
document.addEventListener('pointerlockchange', () => {
  // Esc frees the mouse; treat that as pausing (but not the buy menu doing it).
  if (!document.pointerLockElement && state === 'playing' && !touch && !hud.buyOpen) pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
window.addEventListener('landscape-guard', (event) => {
  if (event.detail.blocked) pause();
});

// For automated checks: stop the frame loop and step the game by hand.
window.__bazaar = {
  get state() { return state; },
  get map() { return world?.map.id; },
  get weather() { return weatherId; },
  stage(map, sky) {
    Object.assign(settings, { map, weather: sky });
    return stage();
  },
  get match() { return match; },
  input,
  camera,
  hold(on) {
    held = on;
    last = performance.now();
  },
  step(seconds, draw = true) {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      if (state === 'playing') simulate(1 / 60);
      if (!match) break;
      const running = state === 'playing' ? 1 / 60 : 0;
      smooth();
      playCamera(running);
      camera.updateMatrixWorld();
      soldiers.update(match, places, running, player.alive ? player : { team: player.team });
      effects.update(match, running);
      viewmodel.update(match, player, camera, running);
      if (state === 'playing') updateInterface(1 / 60);
    }
    if (draw) render();
    return renderer.info.render;
  }
};

boot();
