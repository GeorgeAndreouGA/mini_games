// Online: type a name nobody else is using, then quick match or challenge someone.
import { text } from '../art/font.js';
import { portrait } from '../art/sprites.js';
import { LOOKS } from '../art/looks.js';
import { FIGHTER_IDS } from '../sim/moves.js';
import { panel, title, paragraph, shade } from '../ui/ui.js';
import { backdrop, standee } from './common.js';
import { createOnline } from '../net/online.js';

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,14}[A-Za-z0-9]$/;
const clean = (c) => (FIGHTER_IDS.includes(c) ? c : 'kael');

export function createOnlineScreen(app) {
  const form = document.getElementById('nameForm');
  const input = document.getElementById('nameInput');
  let t = 0, message = '', notice = '', noticeT = 0, searching = false, challenge = null, sent = 0, wantAgain = false, theyWant = false, page = 0, alive = true;
  let char = app.save.fighter || 'kael';

  const note = (s) => { notice = s; noticeT = 240; };
  const showForm = (on) => {
    form.hidden = !on;
    app.input.typing = on;
    if (on) { try { input.focus({ preventScroll: true }); } catch (_) {} } else input.blur();
  };

  function submit(e) {
    if (e) e.preventDefault();
    app.audio.unlock();
    const name = input.value.replace(/\s+/g, ' ').trim();
    if (!NAME_RE.test(name)) { message = 'USE 2 TO 16 LETTERS, NUMBERS, SPACES, - OR _'; return; }
    message = 'ENTERING...';
    try { localStorage.setItem('ninthbell:name', name); } catch (_) {}
    if (app.online) { app.online.rename(name); return; }
    app.online = createOnline({ name, on: (event, data) => app.onlineEvent && app.onlineEvent(event, data) });
    if (!app.online) message = 'ONLINE PLAY IS NOT AVAILABLE HERE';
  }

  function presence() { if (app.online) app.online.presence(char, searching ? 'queue' : 'idle'); }

  function onEvent(event, data) {
    switch (event) {
      case 'welcome': message = ''; showForm(false); app.ui.reset(); presence(); break;
      case 'refused': message = String(data.message || 'TRY ANOTHER NAME'); showForm(true); input.select(); break;
      case 'closed': message = String(data.message || 'DISCONNECTED'); app.dropOnline(); showForm(true); break;
      case 'status':
        if (data === 'offline') {
          searching = false; challenge = null;
          if (!app.online || !app.online.hub.online) message = 'CAN’T REACH THE SERVER. TRYING AGAIN...';
        } else if (data === 'online') message = '';
        break;
      case 'challenged': challenge = { id: data.from, name: String(data.name), char: clean(data.c) }; app.audio.sfx('counter'); app.ui.reset(); break;
      case 'declined': sent = 0; note(String(data.name) + (data.busy ? ' IS ALREADY FIGHTING' : ' DECLINED')); break;
      case 'gone': challenge = null; note('THEY ARE NO LONGER THERE'); break;
      case 'again': theyWant = true; break;
      case 'left': wantAgain = false; theyWant = false; if (app.screen.fight && app.screen.over) note('YOUR OPPONENT LEFT'); break;
      case 'match': play(data); break;
    }
  }

  function lobby() {
    searching = false; sent = 0; wantAgain = false; theyWant = false; challenge = null;
    if (app.online) app.online.quit();
    app.go('online');
  }

  function play(session) {
    searching = false; challenge = null; sent = 0; wantAgain = false; theyWant = false;
    showForm(false);
    app.online.presence(char, 'fight');
    const variants = [0, session.chars[0] === session.chars[1] ? 1 : 0];
    app.startOnline(session, variants, {
      onQuit: lobby,
      results: () => [
        ...(app.online && !session.gone() ? [{
          label: wantAgain ? 'WAITING FOR THEM...' : theyWant ? 'ACCEPT REMATCH' : 'REMATCH',
          run: () => { if (wantAgain || session.gone()) return; wantAgain = true; app.online.again(); }
        }] : []),
        { label: 'BACK TO LOBBY', run: lobby }
      ],
      onEnd: (winner) => { if (winner === session.side) app.addWin(); }
    });
  }

  return {
    enter() {
      alive = true;
      app.audio.music('menu');
      app.onlineEvent = onEvent;
      form.addEventListener('submit', submit);
      if (app.online && app.online.hub.online) presence();
      else {
        try { input.value = localStorage.getItem('ninthbell:name') || ''; } catch (_) {}
        showForm(true);
      }
    },
    leave() {
      alive = false;
      form.removeEventListener('submit', submit);
      showForm(false);
    },
    update() { t++; if (noticeT > 0) noticeT--; },
    draw(g) {
      if (!alive) return;
      const W = app.W;
      backdrop(app, g, 'market', t, 0.68);
      title(g, W, 'ONLINE', 8, 3);
      const online = app.online && app.online.hub.online && form.hidden;
      if (!online) {
        text(g, 'PICK A NAME. IT IS YOURS WHILE YOU ARE HERE.', W / 2, 52, { align: 'center', color: '#e8dcf0' });
        text(g, 'NO ACCOUNT, NOTHING SAVED ON THE SERVER.', W / 2, 64, { align: 'center', color: '#b8a8c8' });
        standee(g, char, W / 2 - 150, 236, t);
        standee(g, 'nyra', W / 2 + 150, 236, t + 30, { face: -1 });
        if (message) paragraph(g, message, W / 2 - 110, 134, 220, { align: 'center', color: '#ff9a8a' });
      } else drawLobby(g, W);
      app.ui.button(g, 'back', 6, 248, 56, 16, '< BACK', () => this.back());
    },
    back() {
      app.audio.sfx('back');
      app.dropOnline();
      app.go('title');
    }
  };

  function drawLobby(g, W) {
    const net = app.online;
    const look = LOOKS[char];
    const leftW = Math.min(150, W * 0.34);
    const lx = 8;
    text(g, net.name, lx + leftW / 2, 36, { align: 'center', color: '#ffcf4a' });
    standee(g, char, lx + leftW / 2, 164, t);
    text(g, look.name, lx + leftW / 2, 168, { align: 'center', scale: 2, color: look.color });
    const list = FIGHTER_IDS.filter((id) => id !== 'morvath' || app.save.morvath);
    const change = (d) => {
      char = list[(list.indexOf(char) + d + list.length) % list.length];
      app.save.fighter = char;
      app.store();
      app.audio.sfx('ui');
      presence();
      if (searching) net.queue(char);
    };
    app.ui.button(g, 'prev', lx, 186, 22, 18, '<', () => change(-1));
    app.ui.button(g, 'next', lx + leftW - 22, 186, 22, 18, '>', () => change(1));
    text(g, 'FIGHTER', lx + leftW / 2, 192, { align: 'center', color: '#b8a8c8' });
    app.ui.button(g, 'quick', lx, 212, leftW, 24, searching ? 'SEARCHING' + '...'.slice(0, 1 + ((t >> 4) % 3)) : 'QUICK MATCH', () => {
      searching = !searching;
      app.audio.sfx('ok');
      if (searching) net.queue(char); else net.unqueue();
      presence();
    }, { first: true });

    const rx = lx + leftW + 8, rw = W - rx - 8;
    const players = net.players.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    panel(g, rx, 34, rw, 206);
    text(g, `FIGHTERS HERE: ${players.length + 1}`, rx + 8, 40, { color: '#c8b8d8' });
    const per = 8;
    const pages = Math.max(1, Math.ceil(players.length / per));
    page = Math.min(page, pages - 1);
    if (!players.length) paragraph(g, 'Nobody else yet. Send a friend the link, or press QUICK MATCH and wait.', rx + 14, 90, rw - 28, { align: 'center', color: '#8a7a98', line: 12 });
    players.slice(page * per, page * per + per).forEach((p, i) => {
      const y = 52 + i * 21;
      const st = p.state || {};
      const c = clean(st.c);
      panel(g, rx + 5, y, 19, 19, '#1c1128', LOOKS[c].color);
      g.drawImage(portrait(c, 18), rx + 5, y);
      text(g, String(p.name), rx + 29, y + 2, { color: '#ffffff' });
      text(g, st.s === 'fight' ? 'FIGHTING' : st.s === 'queue' ? 'WANTS A FIGHT' : 'IN THE LOBBY', rx + 29, y + 11, { color: st.s === 'queue' ? '#7dffb0' : '#8a7a98' });
      app.ui.button(g, 'ch' + p.id, rx + rw - 76, y + 1, 70, 17, sent === p.id ? 'ASKED' : 'FIGHT', () => {
        sent = p.id;
        app.audio.sfx('ok');
        net.challenge(p.id, char);
      }, { disabled: st.s === 'fight' });
    });
    if (pages > 1) app.ui.button(g, 'more', rx + rw - 76, 222, 70, 15, `PAGE ${page + 1}/${pages}`, () => { page = (page + 1) % pages; });
    if (noticeT > 0) text(g, notice, rx + rw / 2, 228, { align: 'center', color: '#ff9a8a' });
    if (message) text(g, message, W / 2, 252, { align: 'center', color: '#ff9a8a' });

    if (challenge) {
      shade(g, W, app.H, 0.6);
      // Only the two answers can be pressed while the question is up.
      app.ui.begin();
      panel(g, W / 2 - 110, 70, 220, 118, '#1c1128', LOOKS[challenge.char].color);
      g.drawImage(portrait(challenge.char, 48), W / 2 - 24, 78);
      text(g, challenge.name, W / 2, 130, { align: 'center', scale: 2, color: '#ffcf4a' });
      text(g, 'CHALLENGES YOU AS ' + LOOKS[challenge.char].name, W / 2, 148, { align: 'center', color: '#e8dcf0' });
      app.ui.button(g, 'yes', W / 2 - 98, 162, 94, 19, 'FIGHT!', () => { net.accept(challenge.id, char); challenge = null; }, { first: true });
      app.ui.button(g, 'no', W / 2 + 4, 162, 94, 19, 'NOT NOW', () => { net.decline(challenge.id); challenge = null; app.ui.reset(); });
    }
  }
}
