// Bright Sparks: the screens. The rules live in match.cjs; this shows what they
// report, whether they run on the server (host, join) or here (solo).
import qrcode from 'qrcode-generator';
import match from './match.cjs';
import { builtIns, mixPack, buildDeck, importText, readNumber } from './quiz.js';
import * as store from './store.js';
import { hostGame, joinGame, soloGame } from './session.js';
import { ANSWERS, SPARKS, HATS, TEAMS, REACTIONS, BOOSTS, shape, mascot, confetti, still } from './art.js';
import { makeEditor } from './editor.js';
import { $, el, markup, sound, track, twoTap } from './ui.js';

const SCREENS = ['home', 'pick', 'edit', 'join', 'lobby', 'wait', 'play', 'board', 'final'];
const PACKS = [...builtIns(), mixPack()];

let screen = 'home';
let role = null;            // 'host' | 'player' | 'solo'
let game = null;            // the handle from session.js
let view = null;            // the latest from the match
let me = null;              // a player's own score and choice
let quiz = null;            // the quiz picked to host or play
let deck = [];
let index = -1;             // question on screen, as the match reports it
let pickFor = 'host';       // 'host' | 'solo' | 'change'
let hostInfo = null;
let roster = [];
let timer = 0;
let timed = '';             // the question and phase the fuse is timing
let sounded = 0;            // question whose right/wrong sound has played
let soloKey = '';
let editBack = 'pick';
let online = false;
let party = { teams: 0, boosts: true };
let order = [];             // the answers tapped so far in a put-in-order round
let finalShown = '';        // what the podium was last drawn from
let finalTimers = [];

const fmt = n => Number(n).toLocaleString('en-GB');
// A year reads as 1969, not 1,969.
const fmtAnswer = (n, correct) => (Number.isInteger(correct) && correct >= 1000 && correct <= 2100
    ? String(n) : Number(n).toLocaleString('en-GB', { maximumFractionDigits: 6 }));
const signed = n => (n < 0 ? `−${fmt(-n)}` : `+${fmt(n)}`);
const ordinal = n => {
    const tail = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
    return `${n}${tail}`;
};

function show(name) {
    if (screen !== name) document.querySelector('.stage-root').scrollTop = 0;
    screen = name;
    document.body.dataset.screen = name;
    for (const id of SCREENS) $(`screen-${id}`).hidden = id !== name;
    placeReactions();
}

function notice(text) {
    $('notice').textContent = text || '';
    $('notice').hidden = !text;
}

/* ── Leaving ───────────────────────────────────────────────────────────── */
function leave(message, to = 'home') {
    if (game) game.leave();
    if (role === 'host') store.saveHosting(null);
    game = null;
    role = null;
    view = null;
    me = null;
    hostInfo = null;
    roster = [];
    online = false;
    stopTimer();
    stopDrama();
    track('');
    notice('');
    if (to === 'join') {
        openJoin();
        $('join-error').textContent = message || '';
    } else {
        openHome();
        notice(message);
    }
}

function openHome() {
    const saved = store.hosting();
    $('resume-host').hidden = !saved;
    if (saved) $('resume-host').textContent = `↩ Carry on hosting game ${saved.pin}`;
    show('home');
}

/* ── Picking a quiz ────────────────────────────────────────────────────── */
const options = () => ({
    count: Number(document.querySelector('input[name="count"]:checked').value),
    secs: Number(document.querySelector('input[name="secs"]:checked').value),
    mix: $('opt-mix').checked,
    finale: $('opt-finale').checked,
    extras: $('opt-extras').checked
});

const partyChoice = () => ({
    teams: Number(document.querySelector('input[name="teams"]:checked').value),
    boosts: $('opt-boosts').checked
});

const bestKey = (pack, opts) => `${pack.id}:${opts.count}:${opts.secs}`;

function packButton(pack) {
    const button = el('button', 'pack');
    button.type = 'button';
    button.setAttribute('aria-pressed', quiz && quiz.id === pack.id ? 'true' : 'false');
    button.append(el('span', 'pack-icon', pack.icon || '📝'), el('b', '', pack.title));
    let detail = pack.blurb || `${pack.questions.length} question${pack.questions.length === 1 ? '' : 's'}`;
    const best = pickFor === 'solo' ? store.best(bestKey(pack, options())) : 0;
    if (best) detail = `Your best: ${fmt(best)}`;
    button.appendChild(el('span', 'pack-blurb', detail));
    button.addEventListener('click', () => {
        quiz = pack;
        sound('click');
        renderPick();
    });
    return button;
}

function renderPick() {
    const mine = store.myQuizzes();
    if (quiz && !quiz.builtIn) quiz = mine.find(x => x.id === quiz.id) || null;
    $('pack-list').replaceChildren(...PACKS.map(packButton));
    $('mine-list').replaceChildren(...(mine.length ? mine.map(own => {
        const row = el('div', 'mine-row');
        const edit = el('button', 'btn btn-small btn-white', 'Edit');
        edit.type = 'button';
        edit.setAttribute('aria-label', `Edit ${own.title}`);
        edit.addEventListener('click', () => openEditor(own, 'pick'));
        row.append(packButton(own), edit);
        return row;
    }) : [el('p', 'empty', 'None yet. Write one about your family, your class or your friends.')]));
    const go = $('pick-go');
    go.disabled = !quiz;
    go.textContent = !quiz ? 'Pick a quiz first'
        : pickFor === 'solo' ? 'Start!' : pickFor === 'change' ? 'Use this quiz' : 'Host this quiz';
}

function openPick() {
    $('import-box').hidden = true;
    $('pick-heading').textContent = pickFor === 'solo' ? 'Pick a quiz to play' : 'Pick a quiz to host';
    $('teams-box').hidden = pickFor === 'solo';
    renderPick();
    show('pick');
}

const editor = makeEditor(savedId => {
    if (savedId) quiz = store.myQuizzes().find(x => x.id === savedId) || quiz;
    if (editBack === 'home' && !savedId) return openHome();
    if (editBack === 'home') pickFor = 'host';
    openPick();
    if (savedId) $('mine-list').scrollIntoView({ block: 'center' });
});

function openEditor(own, back) {
    editBack = back;
    editor.open(own);
    notice('');
    show('edit');
}

function addImported(raw) {
    const { quiz: found, errors } = importText(raw);
    $('import-errors').replaceChildren(...errors.slice(0, 5).map(text => el('li', '', text)));
    if (!found) return;
    const id = store.saveQuiz(found);
    if (!id) return $('import-errors').replaceChildren(el('li', '', 'This browser would not save it.'));
    quiz = store.myQuizzes().find(x => x.id === id);
    $('import-box').hidden = true;
    $('import-text').value = '';
    sound('join');
    renderPick();
}

/* ── Hosting ───────────────────────────────────────────────────────────── */
const persist = () => hostInfo && store.saveHosting({ ...hostInfo, deck, title: quiz.title, quizId: quiz.id, party });

const joinUrl = pin => `${location.origin}${location.pathname.replace(/index\.html$/, '')}?pin=${pin}`;

function renderLobby() {
    const pin = hostInfo ? hostInfo.pin : '';
    $('lobby-pin').textContent = pin ? `${pin.slice(0, 3)} ${pin.slice(3)}` : '…';
    $('lobby-url').textContent = `${location.host}${location.pathname.replace(/(index\.html)?$/, '')}`;
    $('lobby-quiz').textContent = quiz ? `${quiz.title} · ${deck.length} question${deck.length === 1 ? '' : 's'}` : '';
    if (pin && $('lobby-qr').dataset.pin !== pin) {
        const code = qrcode(0, 'M');
        code.addData(joinUrl(pin));
        code.make();
        $('lobby-qr').innerHTML = code.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
        $('lobby-qr').dataset.pin = pin;
    }
    renderRoster();
}

function renderRoster() {
    $('lobby-count').textContent = !roster.length ? 'Waiting for players…'
        : `${roster.length} player${roster.length === 1 ? '' : 's'} ready`;
    $('host-start').disabled = !roster.length || !deck.length || !online;
    // Only newcomers are added, so the chips already there do not pop in again.
    const list = $('lobby-players');
    const here = new Set(roster.map(p => String(p.id)));
    for (const li of [...list.children]) if (!here.has(li.dataset.id)) li.remove();
    const drawn = new Map([...list.children].map(li => [li.dataset.id, li]));
    for (const p of roster) {
        const li = drawn.get(String(p.id)) || list.appendChild(playerChip(p));
        const team = party.teams ? TEAMS[p.team] : null;
        li.firstChild.style.background = team ? team.colour : '';
        li.querySelector('.chip-team').textContent = team ? team.icon : '';
    }
    $('lobby-teams').replaceChildren(...TEAMS.slice(0, party.teams).map((team, t) => {
        const li = el('li', 'team-tag', `${team.icon} ${team.name} ${roster.filter(p => p.team === t).length}`);
        li.style.background = team.colour;
        return li;
    }));
}

function playerChip(p) {
    const li = el('li');
    li.dataset.id = p.id;
    const chip = el('button', 'chip');
    chip.type = 'button';
    chip.setAttribute('aria-label', `Remove ${p.name}`);
    chip.append(markup('span', 'chip-art', mascot(p.avatar)), el('span', 'chip-name', p.name), el('span', 'chip-team'));
    twoTap(chip, `Remove ${p.name}?`, () => game.kick(p.id));
    li.appendChild(chip);
    return li;
}

const hostEvents = {
    hosting(info) {
        hostInfo = info;
        online = true;
        game.setup(party);
        persist();
        notice('');
        renderLobby();
    },
    view: v => onView(v),
    roster(data) {
        const before = roster.length;
        roster = data.players;
        if (screen === 'lobby') {
            if (roster.length > before) sound('join');
            renderRoster();
        }
        if (view && view.phase === 'open') answered(data.answered, roster.length);
    },
    count: data => answered(data.answered, data.players),
    react: data => floatReaction(data.e, data.name),
    status(state) {
        if (state === 'offline') {
            online = false;
            notice('Can’t reach the game server. Trying again… (Play solo works without it.)');
            if (screen === 'lobby') renderRoster();
        }
    },
    closed: message => leave(message),
    rejected() {
        notice('This server only runs the built-in quizzes. Choose “Change quiz” and pick one of those.');
        renderRoster();             // lets “Start!” be pressed again
    }
};

function startHosting(saved) {
    role = 'host';
    roster = [];
    view = null;
    hostInfo = null;
    $('lobby-qr').replaceChildren();
    delete $('lobby-qr').dataset.pin;
    renderLobby();
    show('lobby');
    track('lobby');
    game = hostGame(saved, hostEvents);
}

function resumeHosting() {
    const saved = store.hosting();
    if (!saved) return openHome();
    deck = saved.deck;
    party = saved.party || { teams: 0, boosts: true };
    quiz = [...PACKS, ...store.myQuizzes()].find(x => x.id === saved.quizId) || { id: saved.quizId, title: saved.title, questions: saved.deck };
    startHosting(saved);
}

const ask = () => game.ask(deck[index + 1]);

/* ── Joining ───────────────────────────────────────────────────────────── */
let look = store.player().look;
if (look < 0 || look >= SPARKS * HATS.length) look = Math.floor(Math.random() * SPARKS * HATS.length);
let joinedPin = '';

/* Two pickers that show each other's choice: the spark, and its hat. */
function paintLooks() {
    const spark = look % SPARKS;
    const hat = Math.floor(look / SPARKS);
    [...$('looks').children].forEach((button, i) => {
        button.innerHTML = mascot(i + SPARKS * hat);
        button.setAttribute('aria-checked', i === spark ? 'true' : 'false');
    });
    [...$('hats').children].forEach((button, h) => {
        button.innerHTML = mascot(spark + SPARKS * h);
        button.setAttribute('aria-checked', h === hat ? 'true' : 'false');
    });
}

function lookButton(label, pick) {
    const button = el('button', 'look');
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => {
        look = pick();
        paintLooks();
        sound('click');
    });
    return button;
}

$('looks').replaceChildren(...Array.from({ length: SPARKS }, (_, i) =>
    lookButton(`Spark ${i + 1}`, () => look - (look % SPARKS) + i)));
$('hats').replaceChildren(...HATS.map((name, h) => lookButton(name, () => (look % SPARKS) + SPARKS * h)));

function openJoin(pin) {
    $('join-name').value = $('join-name').value || store.player().name;
    if (pin) $('join-pin').value = pin;
    $('join-error').textContent = '';
    joinBusy(false);
    paintLooks();
    show('join');
    if (window.matchMedia('(hover: hover)').matches) ($('join-pin').value ? $('join-name') : $('join-pin')).focus();
}

function joinBusy(busy) {
    $('join-go').disabled = busy;
    $('join-go').textContent = busy ? 'Joining…' : 'Join';
}

const playerEvents = {
    joined(name) {
        online = true;
        $('wait-name').textContent = name;
        $('wait-avatar').innerHTML = mascot(look);
        notice('');
    },
    refused(message) {
        $('join-error').textContent = message;
        joinBusy(false);
    },
    view: v => onView(v),
    me: data => onMe(data),
    host: here => notice(here ? '' : 'The host has left. Waiting for them to come back…'),
    status(state) {
        if (state !== 'offline') return;
        if (screen === 'join') {
            $('join-error').textContent = 'Can’t reach the game server. Trying again…';
        } else notice('Lost the connection. Reconnecting…');
    },
    closed: message => leave(message, 'join')
};

function submitJoin(event) {
    event.preventDefault();
    const pin = $('join-pin').value.replace(/\D/g, '');
    const name = $('join-name').value.replace(/\s+/g, ' ').trim();
    if (pin.length !== 6) return ($('join-error').textContent = 'The game PIN has 6 digits. It is on the big screen.');
    if (name.length < 2) return ($('join-error').textContent = 'Type a name with at least 2 characters.');
    $('join-error').textContent = '';
    store.savePlayer(name, look);
    joinBusy(true);
    sound('click');
    // A refused name is retried on the same line; anything else starts afresh.
    if (game && role === 'player' && pin === joinedPin && !view) return game.rename(name, look);
    if (game) game.leave();
    joinedPin = pin;
    role = 'player';
    view = null;
    me = null;
    game = joinGame({ pin, name, look }, playerEvents);
}

/* ── Solo ──────────────────────────────────────────────────────────────── */
function startSolo() {
    if (game) game.leave();
    role = 'solo';
    view = null;
    me = null;
    soloKey = bestKey(quiz, options());
    game = soloGame(look, $('opt-boosts').checked, { view: v => onView(v), me: data => onMe(data) });
    index = -1;
    ask();
}

/* ── The match, as it happens ──────────────────────────────────────────── */
function onMe(data) {
    me = data;
    if (!view) return;
    if (view.phase === 'reveal') renderReveal();
    // Solo's score is worked out once; only a player's line waits for this.
    else if (view.phase === 'final') { if (role === 'player') renderFinal(); }
    else if (view.phase === 'lobby') renderWait();
    else renderStatus();
}

function onView(v) {
    const was = view ? view.phase : '';
    view = v;
    if (role === 'player') {
        joinBusy(false);
        notice(v.host ? '' : 'The host has left. Waiting for them to come back…');
    }
    if (v.phase !== 'final') stopDrama();

    if (v.phase === 'lobby') {
        index = -1;
        stopTimer();
        me = null;
        sounded = 0;
        if (role === 'player') {
            track('');
            show('wait');
            renderWait();
        } else if (role === 'host' && screen !== 'pick' && screen !== 'edit') {
            show('lobby');
            renderLobby();
            track('lobby');
        }
        return;
    }
    if (v.phase === 'ready' || v.phase === 'open') {
        index = v.n - 1;
        if (was !== v.phase && v.phase === 'ready') {
            me = me ? { ...me, answered: false, chose: -1, guess: undefined, order: undefined, gain: 0, boost: '', hide: [] } : null;
            order = [];
            sounded = 0;
            $('play-tiles').dataset.key = '';
            sound('go');
        }
        renderQuestion();
        if (timed !== `${v.n}:${v.phase}` || screen !== 'play') {
            timed = `${v.n}:${v.phase}`;
            show('play');
            startTimer(v.left, v.phase === 'ready' ? match.READY_MS : v.secs * 1000);
        }
        placeReactions();
        track(role !== 'player' && v.phase === 'open' ? 'think' : '');
        return;
    }
    if (v.phase === 'reveal') {
        index = v.n - 1;
        stopTimer();
        track('');
        if (screen !== 'board' || was !== 'reveal') {
            renderQuestion();
            renderReveal();
            if (was !== 'reveal') {
                show('play');
                if (role === 'host') sound('reveal');
                if (role !== 'player') $('play-next').focus({ preventScroll: true });
            }
            placeReactions();
        }
        return;
    }
    if (v.phase === 'final') {
        stopTimer();
        track('');
        if (screen === 'pick' || screen === 'edit') return;
        const first = was !== 'final' || screen !== 'final';
        if (first) {
            finalShown = '';
            show('final');
        }
        renderFinal();
        if (first) celebrate();
    }
}

/* ── Waiting to start ──────────────────────────────────────────────────── */
function renderWait() {
    const teams = view && view.teams && me ? view.teams.length : 0;
    $('wait-team').hidden = !teams;
    if (!teams) return;
    $('wait-team-name').textContent = `You are on team ${TEAMS[me.team].name}`;
    const box = $('team-pick');
    if (box.children.length !== teams) {
        box.replaceChildren(...TEAMS.slice(0, teams).map((team, t) => {
            const button = el('button', 'team-btn', `${team.icon} ${team.name}`);
            button.type = 'button';
            button.style.background = team.colour;
            button.addEventListener('click', () => {
                sound('click');
                game.team(t);
            });
            return button;
        }));
    }
    [...box.children].forEach((button, t) => button.setAttribute('aria-pressed', t === me.team ? 'true' : 'false'));
}

/* ── Reactions ─────────────────────────────────────────────────────────── */
$('react-bar').replaceChildren(...REACTIONS.map((face, e) => {
    const button = el('button', 'react-btn', face);
    button.type = 'button';
    button.setAttribute('aria-label', `Send ${face} to the big screen`);
    button.addEventListener('click', () => {
        if (game && game.react) game.react(e);
        sound('pop');
    });
    return button;
}));

/* A player's row of faces sits on whichever screen has a quiet moment. */
function placeReactions() {
    const bar = $('react-bar');
    let spot = null;
    if (role === 'player' && view) {
        if (screen === 'wait') spot = document.querySelector('#screen-wait .row-main');
        else if (screen === 'final') spot = document.querySelector('#screen-final .row-main');
        else if (screen === 'play' && view.phase === 'reveal') spot = document.querySelector('#screen-play .play-foot');
    }
    bar.hidden = !spot;
    if (spot && bar.nextElementSibling !== spot) spot.before(bar);
}

function floatReaction(e, name) {
    if (!REACTIONS[e] || document.querySelectorAll('.react-float').length > 24) return;
    const node = el('div', 'react-float');
    node.setAttribute('aria-hidden', 'true');
    node.append(el('span', 'react-face', REACTIONS[e]), el('b', '', name));
    node.style.left = `${4 + Math.random() * 80}%`;
    document.body.appendChild(node);
    sound('pop');
    setTimeout(() => node.remove(), 2600);
}

/* ── Question screen ───────────────────────────────────────────────────── */
function tile(i) {
    const button = el('button', `tile tile-${ANSWERS[i].id}`);
    button.type = 'button';
    button.dataset.i = i;
    button.append(
        markup('span', 'tile-shape', shape(i)),
        el('span', 'tile-text'), ' ',        // spaced, so it reads as separate words
        el('span', 'tile-mark'), ' ',
        el('span', 'tile-count')
    );
    button.addEventListener('click', () => choose(i));
    return button;
}

const canAnswer = () => role !== 'host' && view && view.phase === 'open' && !(me && me.answered);

function give(answer, mine) {
    me = { score: 0, streak: 0, ...me, ...mine, answered: true };
    sound('lock');
    renderStatus();
    game.answer(view.n, answer);
}

function choose(i) {
    if (!canAnswer() || view.type === 'n' || i >= view.count) return;
    if (view.type === 'o') {
        // A second tap takes that one back, and everything after it.
        const at = order.indexOf(i);
        if (at >= 0) order = order.slice(0, at);
        else order.push(i);
        sound('click');
        renderStatus();
        return;
    }
    if (me && me.hide && me.hide.includes(i)) return;
    give({ i }, { chose: i });
}

function submitGuess(event) {
    event.preventDefault();
    if (!canAnswer()) return;
    const value = readNumber($('guess-input').value);
    if (value === null) {
        $('play-banner').textContent = 'Type a number, like 42.';
        return;
    }
    $('guess-input').blur();
    give({ v: value }, { guess: value });
}

const KINDS = { n: 'Closest wins', o: 'Put in order' };
const PROMPTS = { c: 'Pick an answer!', n: 'Type your best guess!', o: 'Tap them in order!' };

function renderQuestion() {
    const v = view;
    $('play-number').textContent = `Question ${v.n} of ${v.of}`;
    $('play-double').hidden = !v.double;
    $('play-kind').hidden = !KINDS[v.type];
    $('play-kind').textContent = KINDS[v.type] || '';
    $('play-question').textContent = v.q;
    $('play-question').classList.toggle('long', v.q.length > 80);
    const tiles = $('play-tiles');
    if (tiles.dataset.key !== `${v.n}:${v.q}`) {
        tiles.dataset.key = `${v.n}:${v.q}`;
        tiles.replaceChildren(...Array.from({ length: v.count }, (_, i) => tile(i)));
        $('guess-input').value = '';
    }
    tiles.hidden = v.type === 'n';
    for (const button of tiles.children) {
        const i = Number(button.dataset.i);
        const text = v.a ? v.a[i] : '';
        button.querySelector('.tile-text').textContent = text;
        button.querySelector('.tile-mark').textContent = '';
        button.querySelector('.tile-count').textContent = '';
        button.setAttribute('aria-label', text ? `${ANSWERS[i].name}: ${text}` : ANSWERS[i].name);
        button.classList.remove('right', 'wrong', 'dim', 'gone', 'picked');
    }
    $('number-box').hidden = v.type !== 'n';
    $('guess-list').hidden = true;
    $('play-fuse').parentElement.hidden = v.phase === 'reveal';
    renderStatus();
}

/* Everything on the question screen that changes while a question is live. */
function renderStatus() {
    const v = view;
    if (!v || (v.phase !== 'ready' && v.phase !== 'open')) return;
    const playing = role !== 'host';
    const locked = playing && !!(me && me.answered);
    const taps = locked && me.order ? me.order : order;
    for (const button of $('play-tiles').children) {
        const i = Number(button.dataset.i);
        const gone = !!(me && me.hide && me.hide.includes(i));
        button.setAttribute('aria-disabled', !playing || v.phase !== 'open' || locked || gone ? 'true' : 'false');
        button.classList.toggle('waiting', v.phase === 'ready');
        button.classList.toggle('gone', gone);
        if (v.type === 'o') {
            const at = taps.indexOf(i);
            button.querySelector('.tile-count').textContent = at >= 0 ? at + 1 : '';
            button.classList.toggle('picked', at >= 0);
            button.setAttribute('aria-pressed', at >= 0 ? 'true' : 'false');
            if (v.a) button.setAttribute('aria-label', `${v.a[i]}${at >= 0 ? ` ${at + 1}` : ''}, ${ANSWERS[i].name}`);
        } else {
            const mine = !!me && me.chose === i;
            button.classList.toggle('picked', mine);
            button.classList.toggle('dim', locked && !mine);
            button.removeAttribute('aria-pressed');
        }
    }
    if (v.type === 'n') {
        const typing = playing && v.phase === 'open';
        $('guess-form').hidden = !typing;
        $('answer-big').hidden = typing;
        $('answer-big').textContent = '?';
        $('guess-input').disabled = locked;
        $('guess-go').disabled = locked;
        if (locked && me.guess !== undefined) $('guess-input').value = String(me.guess);
    }
    $('order-foot').hidden = !(v.type === 'o' && playing && v.phase === 'open' && !locked);
    $('order-go').disabled = order.length !== v.count;
    const banner = $('play-banner');
    banner.className = 'banner';
    if (v.phase === 'ready') banner.textContent = 'Get ready…';
    else if (locked) banner.textContent = 'Locked in! Waiting for the others…';
    else banner.textContent = playing ? PROMPTS[v.type] : 'Answer on your phones now!';

    renderBoosts();
    renderScore();
    $('play-info').textContent = '';
    if (role === 'host' && v.phase === 'open') answered(v.answered || 0, v.players);

    const next = $('play-next');
    next.hidden = role !== 'host';
    next.textContent = v.phase === 'ready' ? 'Start now' : 'Show answer';
    $('play-quit').textContent = role === 'host' ? 'End game' : role === 'solo' ? 'Quit' : 'Leave';
}

/* ── Power-ups ─────────────────────────────────────────────────────────── */
$('boosts').replaceChildren(...BOOSTS.map(boost => {
    const button = el('button', 'boost');
    button.type = 'button';
    button.title = boost.about;           // the icon and word are its name
    button.append(el('b', '', boost.icon), el('span', '', boost.name));
    button.addEventListener('click', () => {
        if (!me || me.boost || me.answered || !view) return;
        sound('power');
        game.boost(view.n, boost.id);
    });
    return button;
}));

function renderBoosts() {
    const v = view;
    const on = role !== 'host' && !!v.boosts && !!me && !!me.boosts && (v.phase === 'ready' || v.phase === 'open');
    $('boosts').hidden = !on;
    if (!on) return;
    [...$('boosts').children].forEach((button, i) => {
        const { id } = BOOSTS[i];
        const active = me.boost === id;
        const fits = id !== 'half' || (v.type === 'c' && v.count >= 3);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
        button.disabled = !active && (!me.boosts.includes(id) || !!me.boost || !!me.answered || !fits);
    });
}

function renderScore() {
    const score = $('play-score');
    score.hidden = role === 'host' || !me;
    if (me) score.textContent = `${fmt(me.score || 0)} pts`;
}

function answered(count, of) {
    if (role === 'host' && view && view.phase === 'open') $('play-info').textContent = `${count} of ${of} answered`;
}

/* The answers, marked. Put-in-order tiles move into their right places. */
function revealTiles() {
    const v = view;
    const tiles = $('play-tiles');
    const byIndex = new Map([...tiles.children].map(button => [Number(button.dataset.i), button]));
    for (const button of byIndex.values()) {
        button.setAttribute('aria-disabled', 'true');
        button.removeAttribute('aria-pressed');
        button.classList.remove('waiting', 'picked', 'gone', 'dim', 'right', 'wrong');
    }
    if (v.type === 'o') {
        v.correct.forEach((i, at) => {
            const button = byIndex.get(i);
            const placed = me && me.order ? me.order[at] === i : null;
            if (placed !== null) button.classList.add(placed ? 'right' : 'wrong');
            button.querySelector('.tile-mark').textContent = placed === null ? '' : placed ? '✓' : '✗';
            button.querySelector('.tile-count').textContent = at + 1;
            button.setAttribute('aria-label', `${v.a[i]} ${at + 1}, ${ANSWERS[i].name}`);
            if (tiles.children[at] !== button) tiles.insertBefore(button, tiles.children[at]);
        });
        return;
    }
    const chose = me ? me.chose : -1;
    for (const [i, button] of byIndex) {
        const right = i === v.correct;
        button.classList.toggle('right', right);
        button.classList.toggle('wrong', !right && chose === i);
        button.classList.toggle('dim', !right && chose !== i);
        button.querySelector('.tile-mark').textContent = right ? '✓' : chose === i ? '✗' : '';
        button.querySelector('.tile-count').textContent = role === 'host' ? String(v.tally[i]) : '';
        // The words on the tile come first, as they are read.
        const count = role === 'host' ? ` ${v.tally[i]}` : '';
        button.setAttribute('aria-label', `${v.a[i]}${count}, ${ANSWERS[i].name}${right ? ', correct' : ''}`);
    }
}

function revealNumber() {
    const v = view;
    $('guess-form').hidden = true;
    $('answer-big').hidden = false;
    $('answer-big').textContent = fmtAnswer(v.correct, v.correct);
    const list = $('guess-list');
    list.hidden = role !== 'host' || !v.guesses.length;
    list.replaceChildren(...v.guesses.map(guess => {
        const li = el('li', 'guess-row');
        li.append(
            markup('span', 'board-art', mascot(guess.avatar)),
            el('span', 'board-name', guess.name),
            el('b', '', fmtAnswer(guess.v, v.correct)),
            el('span', 'board-gain', guess.gain ? signed(guess.gain) : '')
        );
        return li;
    }));
}

/* What a player is told about their own answer. */
function verdict() {
    const v = view;
    if (!me.ok) {
        if (me.gain < 0) return `Doubled and missed! ${signed(me.gain)}`;
        const kept = me.boost === 'shield' && me.streak ? ' · 🛡️ streak safe' : '';
        if (!me.answered) return `Out of time!${kept}`;
        if (me.gain > 0) return `${v.type === 'n' ? 'Not bad!' : 'Some in place!'} ${signed(me.gain)}${kept}`;
        return `${v.type === 'n' ? 'Way off!' : 'Not quite!'}${kept}`;
    }
    const praise = v.type === 'o' ? 'Perfect order!' : v.type === 'n' ? (me.guess === v.correct ? 'Spot on!' : 'So close!') : 'Correct!';
    return `${praise} ${signed(me.gain)}${me.streak > 1 ? ` · 🔥 ${me.streak} in a row` : ''}`;
}

function renderReveal() {
    const v = view;
    $('boosts').hidden = true;
    $('order-foot').hidden = true;
    if (v.type === 'n') revealNumber();
    else revealTiles();

    const banner = $('play-banner');
    const last = v.n >= v.of;
    let info = '';
    banner.className = 'banner';
    if (role === 'host') {
        const got = v.got;
        if (!got) banner.textContent = v.type === 'n' ? 'Nobody was close enough!' : 'Nobody got that one!';
        else banner.textContent = v.type === 'n' ? `${got} of ${v.total} got close!` : `${got} of ${v.total} got it!`;
    } else if (me && me.at === v.n) {        // the score for this question is in
        banner.className = `banner ${me.ok ? 'good' : me.gain > 0 ? 'near' : 'bad'}`;
        banner.textContent = verdict();
        if (v.type === 'n' && me.guess !== undefined) info = `You said ${fmtAnswer(me.guess, v.correct)}`;
        if (role === 'player' && me.rank) {
            info += `${info ? ' · ' : ''}You are ${ordinal(me.rank)} of ${me.total}`;
            if (me.ahead) info += ` · ${fmt(me.ahead.by)} behind ${me.ahead.name}`;
        }
        if (sounded !== v.n) {
            sounded = v.n;
            sound(me.ok ? 'right' : 'wrong');
        }
    } else banner.textContent = '';
    renderScore();
    $('play-info').textContent = info;
    const next = $('play-next');
    next.hidden = role === 'player';
    if (role === 'host') next.textContent = last ? 'Final results' : 'Leaderboard';
    else next.textContent = last ? 'See your score' : 'Next question';
}

function playNext() {
    if (!view) return;
    if (view.phase === 'ready' || view.phase === 'open') return game.skip();
    if (view.phase !== 'reveal') return;
    sound('click');
    if (index + 1 >= deck.length) return game.finish();
    if (role === 'solo') return ask();
    renderBoard();
    show('board');
    $('board-next').focus({ preventScroll: true });
}

/* ── The fuse ──────────────────────────────────────────────────────────── */
function startTimer(left, total) {
    clearInterval(timer);
    const end = performance.now() + left;
    let lastSecond = 0;
    const draw = () => {
        const now = Math.max(0, end - performance.now());
        const part = Math.min(1, now / total);
        const seconds = Math.ceil(now / 1000);
        $('fuse-burn').style.width = `${(part * 100).toFixed(2)}%`;
        $('play-secs').textContent = seconds;
        $('play-fuse').setAttribute('aria-valuenow', Math.round(part * 100));
        $('play-fuse').parentElement.classList.toggle('hurry', view && view.phase === 'open' && seconds <= 5);
        if (seconds !== lastSecond && view && view.phase === 'open' && seconds > 0 && seconds <= 5) sound('tick');
        lastSecond = seconds;
    };
    draw();
    timer = setInterval(draw, 100);
}

function stopTimer() {
    clearInterval(timer);
    timer = 0;
    timed = '';
}

/* ── Scores ────────────────────────────────────────────────────────────── */
function boardRow(p, gain) {
    const li = el('li', 'board-row');
    const moved = p.was ? p.was - p.rank : 0;
    const name = el('span', 'board-name', p.name);
    if (view.teams) name.prepend(`${TEAMS[p.team].icon} `);
    if (p.streak > 2) name.append(` 🔥${p.streak}`);
    li.append(
        el('span', 'board-rank', p.rank),
        markup('span', 'board-art', mascot(p.avatar)),
        name,
        el('span', `board-move ${moved > 0 ? 'up' : moved < 0 ? 'down' : ''}`, gain && moved ? (moved > 0 ? `▲${moved}` : `▼${-moved}`) : ''),
        el('span', 'board-gain', gain && p.gain ? signed(p.gain) : ''),
        el('span', 'board-score', fmt(p.score))
    );
    return li;
}

function teamRow(team, gain) {
    const li = el('li', 'board-row team-row');
    li.style.background = TEAMS[team.t].colour;
    li.append(
        el('span', 'board-rank', team.rank),
        el('span', 'board-art team-icon', TEAMS[team.t].icon),
        el('span', 'board-name', TEAMS[team.t].name),
        el('span', 'board-move'),
        el('span', 'board-gain', gain && team.gain ? signed(team.gain) : ''),
        el('span', 'board-score', fmt(team.score))
    );
    return li;
}

function renderBoard() {
    $('team-board').hidden = !view.teams;
    $('team-board').replaceChildren(...(view.teams || []).map(team => teamRow(team, true)));
    $('board-list').replaceChildren(...view.top.map((p, i) => {
        const li = boardRow(p, true);
        li.style.animationDelay = `${i * 90}ms`;
        return li;
    }));
}

/* ── The podium ────────────────────────────────────────────────────────── */
function stopDrama() {
    finalTimers.forEach(clearTimeout);
    finalTimers = [];
}

/* Third, then second, then the winner, as the styles stagger them. */
function celebrate() {
    stopDrama();
    const cheer = () => {
        sound('fanfare');
        confetti();
    };
    if (role === 'solo' || still()) return cheer();
    sound('drum');
    finalTimers.push(setTimeout(cheer, 3000));
}

function podiumStep(i, art, name, score, rank) {
    const li = el('li', `step step-${i + 1}`);
    li.append(art, el('b', 'step-name', name), el('span', 'step-score', fmt(score)), el('span', 'step-block', ordinal(rank)));
    return li;
}

const AWARDS = {
    quick: ['⚡', 'Quickest fingers', n => `${n}s on average`],
    streak: ['🔥', 'On a roll', n => `${n} right in a row`],
    comeback: ['🚀', 'Big comeback', n => `climbed ${n} place${n === 1 ? '' : 's'}`],
    closest: ['🎯', 'Sharp guesser', () => 'closest on the numbers']
};

function awardCard(award) {
    const [icon, title, detail] = AWARDS[award.id];
    const li = el('li', 'award');
    li.append(
        el('span', 'award-icon', icon),
        el('b', '', title),
        markup('span', 'board-art', mascot(award.avatar)),
        el('span', 'award-name', award.name),
        el('span', 'award-detail', detail(award.value))
    );
    return li;
}

function finalLine() {
    const v = view;
    if (role !== 'player') return `${quiz ? quiz.title : 'Quiz'} · ${v.total} player${v.total === 1 ? '' : 's'}`;
    if (!me || !me.rank) return 'That’s the end of this round.';
    const team = v.teams && v.teams.find(x => x.t === me.team);
    const mine = `You finished ${ordinal(me.rank)} of ${me.total} with ${fmt(me.score)} points.`;
    return team ? `Team ${TEAMS[me.team].name} came ${ordinal(team.rank)}. ${mine}` : mine;
}

function renderFinal() {
    const v = view;
    const solo = role === 'solo';
    const podium = $('podium');
    const line = $('final-line');
    podium.hidden = solo;
    $('awards').hidden = solo || !(v.awards || []).length;
    $('final-again').hidden = role === 'player';
    $('final-change').hidden = role === 'player';
    $('final-leave').textContent = role === 'host' ? 'End game' : solo ? 'Home' : 'Leave';

    if (solo) {
        $('final-rest').replaceChildren();
        const mine = v.top[0];
        const score = mine ? mine.score : 0;
        const before = store.best(soloKey);
        const better = score > before;
        if (better) {
            store.saveBest(soloKey, score);
            if (quiz.builtIn && window.HubScores) {
                window.HubScores.report('bright-sparks', score, {
                    variant: `${quiz.id}-${deck.length}`, label: `${quiz.title}, ${deck.length} questions`, unit: 'pts'
                });
            }
        }
        $('final-heading').textContent = better && before ? 'New best!' : 'All done!';
        line.textContent = `${fmt(score)} points · ${mine ? mine.right : 0} of ${deck.length} right` +
            (!better && before ? ` · your best is ${fmt(before)}` : '');
        return;
    }

    const teams = v.teams;
    const tie = teams && teams[1] && teams[0].score === teams[1].score;
    $('final-heading').textContent = !teams ? 'The brightest sparks' : tie ? 'It’s a tie!' : `${TEAMS[teams[0].t].name} win!`;
    line.textContent = finalLine();

    // Drawn once, or the steps would rise again every time a score arrives.
    const drawing = JSON.stringify([v.top, teams, v.awards]);
    if (drawing === finalShown) return;
    finalShown = drawing;
    if (teams) {
        podium.replaceChildren(...teams.slice(0, 3).map((team, i) => podiumStep(i,
            el('span', 'step-art step-team', TEAMS[team.t].icon), TEAMS[team.t].name, team.score, team.rank)));
    } else {
        podium.replaceChildren(...v.top.slice(0, 3).map((p, i) => podiumStep(i,
            markup('span', 'step-art', mascot(p.avatar)), p.name, p.score, p.rank)));
    }
    $('final-rest').replaceChildren(...v.top.slice(teams ? 0 : 3).map(p => boardRow(p, false)));
    $('awards').replaceChildren(...(v.awards || []).map(awardCard));
}

function playAgain() {
    if (!quiz) return;
    deck = buildDeck(quiz, options());
    index = -1;
    if (role === 'solo') {
        soloKey = bestKey(quiz, options());
        me = null;
        game.again();
        ask();
    } else {
        persist();
        game.again();
    }
}

function changeQuiz() {
    if (role === 'solo') {
        leave();
        pickFor = 'solo';
        openPick();
        return;
    }
    pickFor = 'change';
    openPick();
    game.again();
}

/* ── Wiring ────────────────────────────────────────────────────────────── */
$('go-host').addEventListener('click', () => { pickFor = 'host'; notice(''); sound('click'); openPick(); });
$('go-solo').addEventListener('click', () => { pickFor = 'solo'; notice(''); sound('click'); openPick(); });
$('go-join').addEventListener('click', () => { notice(''); sound('click'); openJoin(); });
$('go-make').addEventListener('click', () => openEditor(null, 'home'));
$('resume-host').addEventListener('click', resumeHosting);

for (const button of document.querySelectorAll('[data-home]')) {
    button.addEventListener('click', () => {
        if (pickFor === 'change' && role === 'host' && screen === 'pick') {
            show('lobby');
            renderLobby();
            return;
        }
        if (role) leave();
        else openHome();
    });
}
for (const button of document.querySelectorAll('[data-leave]')) button.addEventListener('click', () => leave('', 'join'));

$('new-quiz').addEventListener('click', () => openEditor(null, 'pick'));
$('import-open').addEventListener('click', () => {
    $('import-box').hidden = false;
    $('import-errors').replaceChildren();
    $('import-text').focus();
});
$('import-close').addEventListener('click', () => { $('import-box').hidden = true; });
$('import-go').addEventListener('click', () => addImported($('import-text').value));
$('import-file').addEventListener('change', () => {
    const file = $('import-file').files[0];
    $('import-file').value = '';
    if (!file) return;
    if (file.size > 200000) return addImported(' '.repeat(200001));
    file.text().then(addImported);
});
for (const input of document.querySelectorAll('input[name="count"], input[name="secs"]')) input.addEventListener('change', renderPick);

$('pick-go').addEventListener('click', () => {
    if (!quiz) return;
    deck = buildDeck(quiz, options());
    index = -1;
    sound('click');
    if (pickFor === 'solo') return startSolo();
    party = partyChoice();
    if (pickFor === 'change' && role === 'host') {
        game.setup(party);
        persist();
        show('lobby');
        renderLobby();
        track('lobby');
    } else startHosting(null);
});

$('join-form').addEventListener('submit', submitJoin);
$('join-pin').addEventListener('input', () => { $('join-pin').value = $('join-pin').value.replace(/\D/g, '').slice(0, 6); });

$('copy-link').addEventListener('click', () => {
    if (!hostInfo) return;
    const url = joinUrl(hostInfo.pin);
    const done = text => {
        $('copy-link').textContent = text;
        setTimeout(() => { $('copy-link').textContent = 'Copy invite link'; }, 2500);
    };
    if (!navigator.clipboard) return done(url);
    navigator.clipboard.writeText(url).then(() => done('Copied!'), () => done(url));
});
$('host-start').addEventListener('click', () => {
    $('host-start').disabled = true;
    ask();
});
$('host-change').addEventListener('click', () => { pickFor = 'change'; openPick(); });
twoTap($('host-end'), 'Tap again to end', () => leave());
twoTap($('play-quit'), 'Sure?', () => leave('', role === 'player' ? 'join' : 'home'));
$('play-next').addEventListener('click', playNext);
$('guess-form').addEventListener('submit', submitGuess);
$('order-clear').addEventListener('click', () => { order = []; sound('click'); renderStatus(); });
$('order-go').addEventListener('click', () => {
    if (canAnswer() && order.length === view.count) give({ o: order.slice() }, { order: order.slice() });
});
$('board-next').addEventListener('click', () => { $('board-next').blur(); ask(); });
twoTap($('board-finish'), 'Tap again to end', () => game.finish());
twoTap($('final-leave'), 'Sure?', () => leave('', role === 'player' ? 'join' : 'home'));
$('final-again').addEventListener('click', playAgain);
$('final-change').addEventListener('click', changeQuiz);

document.addEventListener('keydown', e => {
    if (screen !== 'play' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
    const i = ['1', '2', '3', '4'].indexOf(e.key);
    if (i >= 0) choose(i);
});

const invited = new URLSearchParams(location.search).get('pin');
if (invited && /^\d{6}$/.test(invited)) openJoin(invited);
else openHome();
