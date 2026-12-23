// The heads-up display, buy menu and scoreboard. Plain DOM over the canvas.
import { CELL, HALF, SIZE, wx, wz } from '../map/layout.js';
import { RULES, eyeOf, forwardOf } from '../sim/match.js';
import { GEAR, GRENADES, WEAPONS } from '../sim/weapons.js';
import { TEAM_COLOURS } from '../engine/soldiers.js';

const $ = (id) => document.getElementById(id);
const TEAM_NAMES = { sentinel: 'Sentinels', raider: 'Raiders' };
const REASONS = {
  elimination: 'The other side was wiped out', time: 'Time ran out', bomb: 'The bomb went off', defuse: 'The bomb was defused'
};
const RADAR_METRES = 32;

export const SHOP = [
  { id: 'p9', group: 'Sidearm' }, { id: 'smg' }, { id: 'ak' }, { id: 'm4' }, { id: 'awp' },
  { id: 'armor' }, { id: 'helmet' }, { id: 'kit' }, { id: 'he' }, { id: 'flash' }, { id: 'smoke' }
];
const BLURB = {
  p9: 'Light and accurate', smg: 'Cheap, fast, mobile', ak: 'Hard-hitting rifle', m4: 'Steady, accurate rifle',
  awp: 'One-shot rifle with scope', armor: 'Softens body hits', helmet: 'Also guards the head', kit: 'Defuse in half the time',
  he: 'Damage in a radius', flash: 'Blinds who looks', smoke: 'Blocks sight for 15 s'
};

/** Only write to the DOM when a value changes. */
function text(node, value) {
  if (node.dataset.v !== String(value)) {
    node.dataset.v = String(value);
    node.textContent = value;
  }
}

const clock = (seconds) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function mapImage({ grid, def }) {
  const scale = 8;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * scale;
  const context = canvas.getContext('2d');
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] === '#') continue;
      context.fillStyle = grid[r][c] === 't' ? 'rgba(160,140,105,0.55)' : 'rgba(214,190,148,0.85)';
      context.fillRect(c * scale, r * scale, scale, scale);
    }
  }
  context.fillStyle = 'rgba(190,60,40,0.35)';
  for (const s of Object.values(def.sites)) context.fillRect(s.c0 * scale, s.r0 * scale, (s.c1 - s.c0) * scale, (s.r1 - s.r0) * scale);
  return canvas;
}

export function createHud({ onBuy, onBuyClose }) {
  const radar = $('radar').getContext('2d');
  let plan = null;
  let callouts = [];
  const feed = $('feed');
  const banner = $('banner');
  const crosshair = $('crosshair');
  const arrows = $('damage-arrows');
  const marks = [];
  let bannerTime = 0;
  let hitTime = 0;
  let hurt = 0;
  let slow = 0;
  let seen = new Map();

  function announce(title, sub = '', kind = '', seconds = 3) {
    $('banner-title').textContent = title;
    $('banner-text').textContent = sub;
    banner.className = 'show ' + kind;
    bannerTime = seconds;
  }

  function killLine(event, viewer) {
    const item = document.createElement('li');
    const span = (cls, value) => {
      const node = document.createElement('span');
      node.className = cls;
      node.textContent = value;
      item.appendChild(node);
    };
    const weapon = WEAPONS[event.weapon]?.name || { he: 'Frag', bomb: 'The bomb', fall: 'Fell' }[event.weapon] || '';
    if (event.attacker && event.attacker !== event.victim) span(event.attacker.team, event.attacker.name);
    span('how', weapon);
    if (event.headshot) span('head', 'headshot');
    span(event.victim.team, event.victim.name);
    if (viewer && (event.attacker === viewer || event.victim === viewer)) item.className = 'mine';
    feed.appendChild(item);
    setTimeout(() => item.remove(), 6000);
    while (feed.children.length > 5) feed.firstChild.remove();
  }

  /* ---------------- radar ---------------- */

  function canSee(match, viewer, other) {
    const f = forwardOf(viewer.yaw);
    const dx = other.pos.x - viewer.pos.x;
    const dz = other.pos.z - viewer.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    return d <= match.sight && (dx * f.x + dz * f.z) / d > 0.45 && match.grid.clear(eyeOf(viewer), eyeOf(other)) && !match.smokeBetween(eyeOf(viewer), eyeOf(other));
  }

  function drawRadar(match, viewer) {
    const size = radar.canvas.width;
    const scale = size / 2 / RADAR_METRES;
    radar.setTransform(1, 0, 0, 1, 0, 0);
    radar.clearRect(0, 0, size, size);
    radar.save();
    radar.beginPath();
    radar.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    radar.clip();
    radar.translate(size / 2, size / 2);
    radar.rotate(viewer.yaw);
    radar.scale(scale, scale);
    radar.translate(-viewer.pos.x, -viewer.pos.z);
    radar.drawImage(plan, -HALF, -HALF, SIZE * CELL, SIZE * CELL);

    const dot = (x, z, colour, r = 1.15) => {
      radar.fillStyle = colour;
      radar.beginPath();
      radar.arc(x, z, r, 0, Math.PI * 2);
      radar.fill();
    };
    for (const a of match.actors) {
      if (!a.alive) continue;
      if (a.team === viewer.team) {
        if (a === viewer) continue;
        dot(a.pos.x, a.pos.z, TEAM_COLOURS[a.team]);
        const f = forwardOf(a.yaw);
        radar.strokeStyle = TEAM_COLOURS[a.team];
        radar.lineWidth = 0.6;
        radar.beginPath();
        radar.moveTo(a.pos.x, a.pos.z);
        radar.lineTo(a.pos.x + f.x * 2.4, a.pos.z + f.z * 2.4);
        radar.stroke();
      } else if (viewer.alive && canSee(match, viewer, a)) {
        seen.set(a.id, { x: a.pos.x, z: a.pos.z, time: match.clock });
      }
    }
    // Enemies you or a team mate spotted in the last moment.
    for (const s of match.strategy.spotted) {
      if (s.team === viewer.team && match.clock - s.time < 1.5 && match.actors[s.id].alive) dot(s.pos.x, s.pos.z, '#ff4632');
    }
    for (const [id, s] of seen) {
      if (match.clock - s.time < 1.2 && match.actors[id].alive && match.actors[id].team !== viewer.team) dot(s.x, s.z, '#ff4632');
    }
    const bomb = match.bomb;
    if (bomb.state === 'planted' || (viewer.team === 'raider' && (bomb.state === 'dropped' || bomb.state === 'carried'))) {
      const flash = bomb.state === 'planted' && Math.floor(match.clock * 3) % 2;
      radar.fillStyle = flash ? '#fff' : '#ff2a1a';
      radar.fillRect(bomb.pos.x - 1, bomb.pos.z - 1, 2, 2);
    }
    // Site letters stay upright.
    radar.font = 'bold 5px sans-serif';
    radar.textAlign = 'center';
    radar.textBaseline = 'middle';
    radar.fillStyle = '#fff';
    for (const [name, col, row] of callouts.slice(0, 2)) {
      radar.save();
      radar.translate(wx(col), wz(row));
      radar.rotate(-viewer.yaw);
      radar.fillText(name, 0, 0);
      radar.restore();
    }
    radar.restore();
    // You, always pointing up.
    radar.fillStyle = '#fff';
    radar.beginPath();
    radar.moveTo(size / 2, size / 2 - 9);
    radar.lineTo(size / 2 + 6, size / 2 + 6);
    radar.lineTo(size / 2 - 6, size / 2 + 6);
    radar.fill();
  }

  /* ---------------- buy menu ---------------- */

  let buyMatch = null;
  let buyPlayer = null;
  let shown = [];

  function renderBuy() {
    const list = $('buy-list');
    list.textContent = '';
    shown = SHOP.filter(({ id }) => {
      const def = WEAPONS[id] || GRENADES[id] || GEAR[id];
      return !def.team || def.team === buyPlayer.team;
    });
    shown.forEach(({ id }, i) => {
      const def = WEAPONS[id] || GRENADES[id] || GEAR[id];
      const why = buyMatch.refusal(buyPlayer, id);
      const button = document.createElement('button');
      button.className = 'item';
      button.disabled = !!why;
      const key = document.createElement('kbd');
      key.textContent = i < 9 ? i + 1 : i === 9 ? '0' : '-';
      const name = document.createElement('b');
      name.textContent = def.name;
      const price = document.createElement('span');
      price.textContent = '$' + buyMatch.priceOf(buyPlayer, id);
      const note = document.createElement('small');
      note.textContent = why || BLURB[id];
      button.append(key, name, price, note);
      button.addEventListener('click', () => onBuy(id));
      list.appendChild(button);
    });
    $('buy-money').textContent = '$' + buyPlayer.money;
  }

  $('buy-close').addEventListener('click', () => onBuyClose());

  /* ---------------- scoreboard ---------------- */

  function table(match, team, viewer) {
    const wrap = document.createElement('div');
    wrap.className = team;
    const node = document.createElement('table');
    const caption = document.createElement('caption');
    caption.textContent = `${TEAM_NAMES[team]}: ${match.scoreOf(team)}`;
    node.appendChild(caption);
    const row = (cells, tag, cls) => {
      const tr = document.createElement('tr');
      if (cls) tr.className = cls;
      for (const value of cells) {
        const cell = document.createElement(tag);
        cell.textContent = value;
        tr.appendChild(cell);
      }
      node.appendChild(tr);
    };
    row(['Player', 'Money', 'Kills', 'Deaths'], 'th');
    const mine = !viewer || viewer.team === team;
    for (const a of match.actors.filter((x) => x.team === team).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)) {
      row([match.online && a.isBot ? `${a.name} (bot)` : a.name, mine ? '$' + a.money : '', a.kills, a.deaths], 'td', [a === match.player ? 'me' : '', a.alive ? '' : 'dead'].join(' ').trim());
    }
    wrap.appendChild(node);
    return wrap;
  }

  function renderBoard(match, target = $('board')) {
    const viewer = match.player;
    target.textContent = '';
    const first = viewer ? viewer.team : 'sentinel';
    target.append(table(match, first, viewer), table(match, first === 'sentinel' ? 'raider' : 'sentinel', viewer));
  }

  return {
    announce,
    renderBoard,

    /** The radar picture and the name under it follow the map in use. */
    setMap(map, weather) {
      plan = mapImage(map);
      callouts = map.def.callouts;
      $('where').textContent = `${map.def.name} · ${weather}`;
    },

    openBuy(match, player) {
      buyMatch = match;
      buyPlayer = player;
      renderBuy();
      $('buy').hidden = false;
    },
    refreshBuy() {
      if (!$('buy').hidden) renderBuy();
    },
    closeBuy() {
      $('buy').hidden = true;
    },
    get buyOpen() {
      return !$('buy').hidden;
    },
    /** The item for a number key while the menu is open. */
    shopItem(index) {
      return shown[index]?.id;
    },

    reset() {
      feed.textContent = '';
      arrows.textContent = '';
      marks.length = 0;
      seen = new Map();
      bannerTime = hitTime = hurt = 0;
      banner.className = '';
    },

    hit(head, killed) {
      const marker = $('hitmarker');
      marker.className = killed ? 'kill' : '';
      hitTime = killed ? 0.35 : 0.18;
    },

    /** Show which way the damage came from. */
    hurtFrom(source) {
      hurt = Math.min(1, hurt + 0.55);
      if (!source) return;
      const node = document.createElement('i');
      arrows.appendChild(node);
      marks.push({ node, x: source.x, z: source.z, time: 1.1 });
    },

    event(event, match, viewer) {
      switch (event.type) {
        case 'death':
          killLine(event, viewer);
          break;
        case 'round-start': {
          feed.textContent = '';
          seen = new Map();
          const match_point = match.score.some((s) => s === RULES.toWin - 1);
          const goal = viewer && viewer.team === 'raider'
            ? (viewer.hasBomb ? 'You carry the bomb. Plant it at A or B.' : 'Escort the bomb to A or B.')
            : 'Hold sites A and B.';
          announce(match_point ? 'Match point' : `Round ${event.round}`, goal, '', 4);
          break;
        }
        case 'halftime':
          announce('Switching sides', 'Money and weapons start again', '', 4);
          break;
        case 'planted':
          announce('Bomb planted', `Site ${event.site}. ${RULES.bomb} seconds.`, 'alert', 3);
          break;
        case 'round-end':
          announce(`${TEAM_NAMES[event.winner]} win`, REASONS[event.reason], event.winner, RULES.over);
          break;
        case 'bomb-taken':
          if (event.actor === viewer) announce('You have the bomb', '', '', 2);
          break;
        default:
      }
    },

    update(match, viewer, dt, { spread, spectating, touch, hint }) {
      const p = viewer;
      const mine = p.team;
      const theirs = mine === 'sentinel' ? 'raider' : 'sentinel';
      // Sentinel colours are always on the left of the bar.
      text($('score-left'), match.scoreOf('sentinel'));
      text($('score-right'), match.scoreOf('raider'));
      for (const [id, team] of [['pips-left', 'sentinel'], ['pips-right', 'raider']]) {
        const members = match.actors.filter((a) => a.team === team);
        const key = members.map((a) => (a.alive ? 1 : 0)).join('');
        const node = $(id);
        if (node.dataset.v !== key) {
          node.dataset.v = key;
          node.innerHTML = '';
          for (const c of key) {
            const pip = document.createElement('i');
            if (c === '0') pip.className = 'out';
            node.appendChild(pip);
          }
        }
      }
      const planted = match.phase === 'planted';
      text($('clock'), match.phase === 'over' || match.phase === 'done' ? '0:00' : clock(match.time));
      $('clock').classList.toggle('bomb', planted);
      text($('round'), match.phase === 'freeze' ? 'Get ready' : planted ? 'Bomb' : `Round ${match.round}`);

      text($('money'), '$' + p.money);
      $('buy-hint').hidden = touch || spectating || !match.canBuy(p);

      text($('hp'), Math.max(0, p.hp));
      $('hp').parentElement.classList.toggle('low', p.hp <= 25);
      text($('armor'), Math.round(p.armor));
      $('armor-icon').style.opacity = p.helmet ? 1 : 0.6;

      $('ammo').style.visibility = p.alive ? '' : 'hidden';
      const w = match.weaponOf(p);
      const names = { he: 'Frag Grenade', flash: 'Flashbang', smoke: 'Smoke Grenade', bomb: 'Bomb' };
      text($('weapon-name'), w ? WEAPONS[w.id].name : names[p.active] || '');
      const ammo = w && WEAPONS[w.id].mag;
      text($('mag'), ammo ? w.mag : '');
      $('mag').classList.toggle('low', !!ammo && w.mag <= WEAPONS[w.id].mag * 0.2);
      text($('reserve'), ammo ? (p.reloadTimer > 0 ? 'reloading' : '/ ' + w.reserve) : '');

      const gear = [];
      if (p.inventory.primary) gear.push(['1 ' + WEAPONS[p.inventory.primary.id].name, p.active === 'primary']);
      gear.push(['2 Pistol', p.active === 'secondary']);
      gear.push(['3 Knife', p.active === 'knife']);
      for (const [type, label] of [['he', 'Frag'], ['flash', 'Flash'], ['smoke', 'Smoke']]) {
        if (p.inventory[type]) gear.push([`4 ${label}${p.inventory[type] > 1 ? ' x2' : ''}`, p.active === type]);
      }
      if (p.hasBomb) gear.push(['5 Bomb', p.active === 'bomb', 'bomb']);
      if (p.kit) gear.push(['Kit', false]);
      const key = gear.join('|');
      const node = $('gear');
      if (node.dataset.v !== key) {
        node.dataset.v = key;
        node.textContent = '';
        for (const [label, active, cls] of gear) {
          const span = document.createElement('span');
          span.textContent = touch ? label.replace(/^\d /, '') : label;
          span.className = active ? 'active' : cls || '';
          node.appendChild(span);
        }
      }

      const sniper = w && WEAPONS[w.id].scope;
      crosshair.hidden = !p.alive || spectating || sniper || p.flashTime > 2.5;
      crosshair.style.setProperty('--gap', `${Math.round(3 + spread * 330)}px`);
      $('scope').hidden = !(p.alive && !spectating && p.scoped);

      const bar = $('progress');
      bar.hidden = !(p.alive && p.action);
      if (p.action) {
        text($('progress-label'), p.action === 'plant' ? 'Planting' : p.kit ? 'Defusing (with kit)' : 'Defusing');
        const total = p.action === 'plant' ? RULES.plant : match.defuseTime(p);
        $('progress-fill').style.width = `${Math.min(100, (p.progress / total) * 100)}%`;
      }
      text($('hint'), hint || '');

      hitTime -= dt;
      $('hitmarker').style.opacity = hitTime > 0 ? 1 : 0;
      bannerTime -= dt;
      if (bannerTime <= 0 && banner.classList.contains('show')) banner.classList.remove('show');
      hurt *= Math.exp(-dt * 2.2);
      $('hurt').style.opacity = Math.max(hurt, p.alive && p.hp < 30 ? 0.35 : 0).toFixed(3);
      for (let i = marks.length - 1; i >= 0; i--) {
        const m = marks[i];
        m.time -= dt;
        if (m.time <= 0) {
          m.node.remove();
          marks.splice(i, 1);
          continue;
        }
        const angle = Math.atan2(m.x - p.pos.x, -(m.z - p.pos.z)) + p.yaw;
        m.node.style.transform = `rotate(${angle}rad)`;
        m.node.style.opacity = Math.min(1, m.time * 2);
      }

      slow -= dt;
      if (slow <= 0) {
        slow = 0.066;
        drawRadar(match, p);
        if (!$('board').hidden) renderBoard(match);
      }
      return theirs;
    }
  };
}
