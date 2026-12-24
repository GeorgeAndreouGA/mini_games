// Bright Sparks: the screens. The rules live in match.cjs; this shows what they
// report, whether they run on the server (host, join) or here (solo).
import qrcode from 'qrcode-generator';
import match from './match.cjs';
import { builtIns, mixPack, buildDeck, importText } from './quiz.js';
import * as store from './store.js';
import { hostGame, joinGame, soloGame } from './session.js';
import { ANSWERS, LOOKS, shape, mascot, confetti } from './art.js';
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

const fmt = n => Number(n).toLocaleString('en-GB');
const ordinal = n => {
    const tail = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
    return `${n}${tail}`;
};

function show(name) {
    if (screen !== name) window.scrollTo(0, 0);
    screen = name;
    document.body.dataset.screen = name;
    for (const id of SCREENS) $(`screen-${id}`).hidden = id !== name;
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
    finale: $('opt-finale').checked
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
const persist = () => hostInfo && store.saveHosting({ ...hostInfo, deck, title: quiz.title, quizId: quiz.id });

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
    const drawn = new Set([...list.children].map(li => li.dataset.id));
    for (const p of roster) if (!drawn.has(String(p.id))) list.appendChild(playerChip(p));
}

function playerChip(p) {
    const li = el('li');
    li.dataset.id = p.id;
    const chip = el('button', 'chip');
    chip.type = 'button';
    chip.setAttribute('aria-label', `Remove ${p.name}`);
    chip.append(markup('span', 'chip-art', mascot(p.avatar)), el('span', 'chip-name', p.name));
    twoTap(chip, `Remove ${p.name}?`, () => game.kick(p.id));
    li.appendChild(chip);
    return li;
}

const hostEvents = {
    hosting(info) {
        hostInfo = info;
        online = true;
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
    quiz = [...PACKS, ...store.myQuizzes()].find(x => x.id === saved.quizId) || { id: saved.quizId, title: saved.title, questions: saved.deck };
    startHosting(saved);
}

const ask = () => game.ask(deck[index + 1]);

/* ── Joining ───────────────────────────────────────────────────────────── */
let look = store.player().look;
if (look < 0 || look >= LOOKS) look = Math.floor(Math.random() * LOOKS);
let joinedPin = '';

function renderLooks() {
    $('looks').replaceChildren(...Array.from({ length: LOOKS }, (_, i) => {
        const button = markup('button', 'look', mascot(i));
        button.type = 'button';
        button.setAttribute('role', 'radio');
        button.setAttribute('aria-checked', i === look ? 'true' : 'false');
        button.setAttribute('aria-label', `Spark ${i + 1}`);
        button.addEventListener('click', () => {
            look = i;
            for (const [j, other] of [...$('looks').children].entries()) other.setAttribute('aria-checked', j === i ? 'true' : 'false');
            sound('click');
        });
        return button;
    }));
}

function openJoin(pin) {
    $('join-name').value = $('join-name').value || store.player().name;
    if (pin) $('join-pin').value = pin;
    $('join-error').textContent = '';
    joinBusy(false);
    renderLooks();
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
    me(data) {
        me = data;
        if (!view) return;
        if (view.phase === 'reveal') renderReveal();
        else if (view.phase === 'final') renderFinal();
        else renderStatus();
    },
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
    game = soloGame(look, { view: v => onView(v), me: data => { me = data; if (view && view.phase === 'reveal') renderReveal(); } });
    index = -1;
    ask();
}

/* ── The match, as it happens ──────────────────────────────────────────── */
function onView(v) {
    const was = view ? view.phase : '';
    view = v;
    if (role === 'player') {
        joinBusy(false);
        notice(v.host ? '' : 'The host has left. Waiting for them to come back…');
    }

    if (v.phase === 'lobby') {
        index = -1;
        stopTimer();
        me = null;
        sounded = 0;
        if (role === 'player') {
            track('');
            show('wait');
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
            me = me ? { ...me, chose: -1, gain: 0 } : null;
            sounded = 0;
            sound('go');
        }
        renderQuestion();
        if (timed !== `${v.n}:${v.phase}` || screen !== 'play') {
            timed = `${v.n}:${v.phase}`;
            show('play');
            startTimer(v.left, v.phase === 'ready' ? match.READY_MS : v.secs * 1000);
        }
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
        }
        return;
    }
    if (v.phase === 'final') {
        stopTimer();
        track('');
        if (screen === 'pick' || screen === 'edit') return;
        const first = was !== 'final' || screen !== 'final';
        if (first) show('final');
        renderFinal();
        if (first) {
            sound('fanfare');
            confetti();
        }
    }
}

/* ── Question screen ───────────────────────────────────────────────────── */
function tile(i) {
    const button = el('button', `tile tile-${ANSWERS[i].id}`);
    button.type = 'button';
    button.append(
        markup('span', 'tile-shape', shape(i)),
        el('span', 'tile-text'),
        el('span', 'tile-mark'),
        el('span', 'tile-count')
    );
    button.addEventListener('click', () => choose(i));
    return button;
}

function choose(i) {
    if (role === 'host' || !view || view.phase !== 'open' || (me && me.chose >= 0)) return;
    if (i >= view.count) return;
    me = { score: 0, streak: 0, ...me, chose: i };
    sound('lock');
    renderStatus();
    game.answer(view.n, i);
}

function renderQuestion() {
    const v = view;
    $('play-number').textContent = `Question ${v.n} of ${v.of}`;
    $('play-double').hidden = !v.double;
    $('play-question').textContent = v.q;
    $('play-question').classList.toggle('long', v.q.length > 80);
    const tiles = $('play-tiles');
    const fresh = tiles.dataset.key !== `${v.n}:${v.q}`;
    if (fresh) {
        tiles.dataset.key = `${v.n}:${v.q}`;
        tiles.replaceChildren(...Array.from({ length: v.count }, (_, i) => tile(i)));
    }
    [...tiles.children].forEach((button, i) => {
        const text = v.a ? v.a[i] : '';
        button.querySelector('.tile-text').textContent = text;
        button.querySelector('.tile-mark').textContent = '';
        button.querySelector('.tile-count').textContent = '';
        button.setAttribute('aria-label', text ? `${ANSWERS[i].name}: ${text}` : ANSWERS[i].name);
        button.classList.remove('right', 'wrong', 'dim');
    });
    $('play-fuse').parentElement.hidden = v.phase === 'reveal';
    renderStatus();
}

/* Everything on the question screen that changes while a question is live. */
function renderStatus() {
    const v = view;
    if (!v || (v.phase !== 'ready' && v.phase !== 'open')) return;
    const chose = me ? me.chose : -1;
    const locked = chose >= 0;
    [...$('play-tiles').children].forEach((button, i) => {
        const off = role === 'host' || v.phase !== 'open' || locked;
        button.setAttribute('aria-disabled', off ? 'true' : 'false');
        button.classList.toggle('waiting', v.phase === 'ready');
        button.classList.toggle('picked', chose === i);
        button.classList.toggle('dim', locked && chose !== i);
    });
    const banner = $('play-banner');
    banner.className = 'banner';
    if (v.phase === 'ready') banner.textContent = 'Get ready…';
    else if (locked) banner.textContent = 'Locked in! Waiting for the others…';
    else banner.textContent = role === 'host' ? 'Answer on your phones now!' : 'Pick an answer!';

    renderScore();
    $('play-info').textContent = '';
    if (role === 'host' && v.phase === 'open') answered(v.answered || 0, v.players);

    const next = $('play-next');
    next.hidden = role !== 'host';
    next.textContent = v.phase === 'ready' ? 'Start now' : 'Show answer';
    $('play-quit').textContent = role === 'host' ? 'End game' : role === 'solo' ? 'Quit' : 'Leave';
}

function renderScore() {
    const score = $('play-score');
    score.hidden = role === 'host' || !me;
    if (me) score.textContent = `${fmt(me.score || 0)} pts`;
}

function answered(count, of) {
    if (role === 'host' && view && view.phase === 'open') $('play-info').textContent = `${count} of ${of} answered`;
}

function renderReveal() {
    const v = view;
    const chose = me ? me.chose : -1;
    [...$('play-tiles').children].forEach((button, i) => {
        const right = i === v.correct;
        button.setAttribute('aria-disabled', 'true');
        button.classList.remove('waiting', 'picked');
        button.classList.toggle('right', right);
        button.classList.toggle('wrong', !right && chose === i);
        button.classList.toggle('dim', !right && chose !== i);
        button.querySelector('.tile-mark').textContent = right ? '✓' : chose === i ? '✗' : '';
        button.querySelector('.tile-count').textContent = role === 'host' ? String(v.tally[i]) : '';
        const label = `${ANSWERS[i].name}: ${v.a[i]}`;
        button.setAttribute('aria-label', right ? `${label}, correct` : label);
    });

    const banner = $('play-banner');
    const last = v.n >= v.of;
    let info = '';
    if (role === 'host') {
        const got = v.tally[v.correct];
        banner.className = 'banner';
        banner.textContent = got ? `${got} of ${v.total} got it!` : 'Nobody got that one!';
    } else if (me) {
        const right = chose === v.correct;
        banner.className = `banner ${right ? 'good' : 'bad'}`;
        if (right) banner.textContent = `Correct! +${fmt(me.gain)}${me.streak > 1 ? ` · 🔥 ${me.streak} in a row` : ''}`;
        else banner.textContent = chose < 0 ? 'Out of time!' : 'Not quite!';
        if (role === 'player' && me.rank) {
            info = `You are ${ordinal(me.rank)} of ${me.total}`;
            if (me.ahead) info += ` · ${fmt(me.ahead.by)} behind ${me.ahead.name}`;
        }
        if (sounded !== v.n) {
            sounded = v.n;
            sound(right ? 'right' : 'wrong');
        }
    }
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
    li.append(
        el('span', 'board-rank', p.rank),
        markup('span', 'board-art', mascot(p.avatar)),
        el('span', 'board-name', p.name),
        el('span', `board-move ${moved > 0 ? 'up' : moved < 0 ? 'down' : ''}`, gain && moved ? (moved > 0 ? `▲${moved}` : `▼${-moved}`) : ''),
        el('span', 'board-gain', gain && p.gain ? `+${fmt(p.gain)}` : ''),
        el('span', 'board-score', fmt(p.score))
    );
    return li;
}

function renderBoard() {
    $('board-list').replaceChildren(...view.top.map((p, i) => {
        const li = boardRow(p, true);
        li.style.animationDelay = `${i * 90}ms`;
        return li;
    }));
}

function renderFinal() {
    const v = view;
    const solo = role === 'solo';
    const podium = $('podium');
    const line = $('final-line');
    $('final-rest').replaceChildren();
    podium.hidden = solo;
    $('final-again').hidden = role === 'player';
    $('final-change').hidden = role === 'player';
    $('final-leave').textContent = role === 'host' ? 'End game' : solo ? 'Home' : 'Leave';

    if (solo) {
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

    $('final-heading').textContent = 'The brightest sparks';
    if (role === 'player') {
        line.textContent = me && me.rank
            ? `You finished ${ordinal(me.rank)} of ${me.total} with ${fmt(me.score)} points.`
            : 'That’s the end of this round.';
    } else line.textContent = `${quiz ? quiz.title : 'Quiz'} · ${v.total} player${v.total === 1 ? '' : 's'}`;

    podium.replaceChildren(...v.top.slice(0, 3).map((p, i) => {
        const li = el('li', `step step-${i + 1}`);
        li.append(
            markup('span', 'step-art', mascot(p.avatar)),
            el('b', 'step-name', p.name),
            el('span', 'step-score', fmt(p.score)),
            el('span', 'step-block', ordinal(p.rank))
        );
        return li;
    }));
    $('final-rest').replaceChildren(...v.top.slice(3).map(p => boardRow(p, false)));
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
    if (pickFor === 'solo') startSolo();
    else if (pickFor === 'change' && role === 'host') {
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
$('board-next').addEventListener('click', () => { $('board-next').blur(); ask(); });
twoTap($('board-finish'), 'Tap again to end', () => game.finish());
twoTap($('final-leave'), 'Sure?', () => leave('', role === 'player' ? 'join' : 'home'));
$('final-again').addEventListener('click', playAgain);
$('final-change').addEventListener('click', changeQuiz);

document.addEventListener('keydown', e => {
    if (screen !== 'play' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = ['1', '2', '3', '4'].indexOf(e.key);
    if (i >= 0) choose(i);
});

const invited = new URLSearchParams(location.search).get('pin');
if (invited && /^\d{6}$/.test(invited)) openJoin(invited);
else openHome();
