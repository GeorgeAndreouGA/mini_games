import test from 'node:test';
import assert from 'node:assert/strict';
import match from '../js/match.cjs';
import { buildDeck, exportText, importText, builtIns, validate, readNumber } from '../js/quiz.js';

const { createMatch, pointsFor, streakBonus, READY_MS, GRACE_MS } = match;
const KEY = 'k'.repeat(32);

/* A match with a hand-cranked clock and a record of everything it sent. */
function room(opts) {
    let now = 1000;
    let nextId = 1;
    const sent = new Map();
    const all = [];
    const kicked = [];
    const m = createMatch({
        now: () => now,
        send: (id, kind, data) => { if (!sent.has(id)) sent.set(id, []); sent.get(id).push({ kind, data }); },
        broadcast: (kind, data) => all.push({ kind, data }),
        kick: id => kicked.push(id)
    }, opts);
    const last = (id, kind) => [...(sent.get(id) || [])].reverse().find(x => x.kind === kind)?.data;
    const view = () => [...all].reverse().find(x => x.kind === 'view')?.data;
    const join = (name, profile = {}) => {
        const player = { id: nextId++, name, profile };
        m.join(player);
        return player;
    };
    const host = (name = 'Quizmaster 1') => {
        const h = join(name, { role: 'host' });
        m.input(h, { do: 'host', key: KEY });
        return h;
    };
    const wait = ms => { now += ms; m.tick(); };
    return { m, join, host, last, view, wait, kicked, sent };
}

const QUESTION = { do: 'ask', q: 'Two plus two?', a: ['4', '3', '5'], c: 0, t: 20, n: 1, of: 2 };

function started(...names) {
    const r = room();
    const h = r.host();
    const players = names.map(n => r.join(n));
    r.m.input(h, QUESTION);
    r.wait(READY_MS);
    return { ...r, h, players };
}

test('points slide from 1000 to 500, double when asked, and streaks cap at +500', () => {
    assert.equal(pointsFor(0, 20), 1000);
    assert.equal(pointsFor(10000, 20), 750);
    assert.equal(pointsFor(99999, 20), 500);
    assert.equal(pointsFor(0, 20, true), 2000);
    assert.deepEqual([1, 2, 3, 9].map(streakBonus), [0, 100, 200, 500]);
});

test('a player who types a wrong PIN is told there is no game', () => {
    const r = room();
    const p = r.join('Ada');
    assert.ok(r.last(p.id, 'nogame'));
});

test('only the holder of the key can host', () => {
    const r = room();
    const h = r.host();
    assert.equal(r.last(h.id, 'hosting').ok, true);
    const thief = r.join('Quizmaster 2', { role: 'host' });
    r.m.input(thief, { do: 'host', key: 'x'.repeat(32) });
    assert.equal(r.last(thief.id, 'hosting').ok, false);
    r.m.input(thief, QUESTION);
    assert.equal(r.m.phase, 'lobby');
    // The host coming back with the same key takes over again.
    r.m.leave(h);
    const back = r.host();
    assert.equal(r.last(back.id, 'hosting').ok, true);
});

test('the correct answer is never sent before the question closes', () => {
    const r = room();
    const h = r.host();
    r.join('Ada');
    r.m.input(h, QUESTION);
    assert.equal(r.view().phase, 'ready');
    assert.equal(r.view().a, undefined, 'answers stay hidden while reading');
    r.wait(READY_MS);
    assert.equal(r.view().phase, 'open');
    assert.deepEqual(r.view().a, ['4', '3', '5']);
    assert.equal(r.view().correct, undefined);
});

test('faster correct answers score more and the question closes when all are in', () => {
    const r = started('Ada', 'Bo', 'Cy');
    const [ada, bo, cy] = r.players;
    r.wait(2000);
    r.m.input(ada, { do: 'answer', n: 1, i: 0 });
    assert.equal(r.last(r.h.id, 'count').answered, 1);
    r.wait(8000);
    r.m.input(bo, { do: 'answer', n: 1, i: 0 });
    r.m.input(cy, { do: 'answer', n: 1, i: 2 });
    const v = r.view();
    assert.equal(v.phase, 'reveal');
    assert.equal(v.correct, 0);
    assert.deepEqual(v.tally, [2, 0, 1]);
    assert.deepEqual(v.top.map(p => [p.name, p.score]), [['Ada', 950], ['Bo', 750], ['Cy', 0]]);
    assert.equal(r.last(bo.id, 'me').rank, 2);
    assert.deepEqual(r.last(bo.id, 'me').ahead, { name: 'Ada', by: 200 });
});

test('a second answer, a stale question number or junk is ignored', () => {
    const r = started('Ada', 'Bo');
    const [ada] = r.players;
    r.m.input(ada, { do: 'answer', n: 2, i: 0 });
    r.m.input(ada, { do: 'answer', n: 1, i: 7 });
    r.m.input(ada, { do: 'answer', n: 1, i: 1 });
    r.m.input(ada, { do: 'answer', n: 1, i: 0 });
    assert.equal(r.last(ada.id, 'me').chose, 1);
    r.m.input(ada, { do: 'skip' });
    assert.equal(r.m.phase, 'open', 'players cannot run the game');
});

test('time runs out, then the streak builds and breaks', () => {
    const r = started('Ada');
    const [ada] = r.players;
    r.m.input(ada, { do: 'answer', n: 1, i: 0 });
    r.m.input(r.h, { ...QUESTION, n: 2 });
    r.wait(READY_MS);
    r.m.input(ada, { do: 'answer', n: 2, i: 0 });
    assert.equal(r.last(ada.id, 'me').streak, 2);
    assert.equal(r.last(ada.id, 'me').gain, 1100);
    r.m.input(r.h, { ...QUESTION, n: 2 });
    r.wait(READY_MS);
    r.wait(20000 + GRACE_MS - 1);
    assert.equal(r.m.phase, 'open');
    r.wait(1);
    assert.equal(r.m.phase, 'reveal');
    assert.equal(r.last(ada.id, 'me').streak, 0);
});

test('a dropped player keeps their score when they come back', () => {
    const r = started('Ada', 'Bo');
    const [ada, bo] = r.players;
    r.m.input(ada, { do: 'answer', n: 1, i: 0 });
    r.m.input(bo, { do: 'answer', n: 1, i: 0 });
    r.m.leave(ada);
    const back = r.join('Ada');
    assert.equal(r.last(back.id, 'me').score, 1000);
    assert.equal(r.last(back.id, 'view').phase, 'reveal');
});

test('someone leaving does not hold up the question', () => {
    const r = started('Ada', 'Bo');
    const [ada, bo] = r.players;
    r.m.input(ada, { do: 'answer', n: 1, i: 0 });
    r.m.leave(bo);
    assert.equal(r.m.phase, 'reveal');
});

test('the host can end early, play again and remove a player', () => {
    const r = started('Ada', 'Bo');
    const [ada, bo] = r.players;
    r.m.input(ada, { do: 'answer', n: 1, i: 0 });
    r.m.input(r.h, { do: 'finish' });
    assert.equal(r.view().phase, 'final');
    assert.equal(r.view().top[0].name, 'Ada');
    r.m.input(r.h, { do: 'again' });
    assert.equal(r.view().phase, 'lobby');
    assert.equal(r.last(ada.id, 'me').score, 0);
    r.m.input(r.h, { do: 'kick', id: bo.id });
    assert.deepEqual(r.kicked, [bo.id]);
    r.m.leave(bo);
    const again = r.join('b_o');
    assert.deepEqual(r.kicked, [bo.id, again.id], 'the same name stays out');
});

test('malformed questions and refused ones change nothing', () => {
    const r = room({ allowed: q => q.q !== 'Nope?' });
    const h = r.host();
    for (const bad of [{ q: '' }, { a: ['only'] }, { c: 3 }, { a: ['x', ''] }, { q: 5 }, { q: 'Nope?' }]) {
        r.m.input(h, { ...QUESTION, ...bad });
        assert.equal(r.m.phase, 'lobby', JSON.stringify(bad));
    }
});

test('a deck keeps the right answer marked however it is shuffled', () => {
    for (const quiz of builtIns()) {
        const deck = buildDeck(quiz, { count: 10, finale: true });
        assert.equal(deck.length, 10);
        assert.deepEqual(deck.map(d => d.d), [...Array(9).fill(false), true]);
        for (const d of deck) {
            const source = quiz.questions.find(q => q.q === d.q);
            if (d.type === 'n') assert.equal(d.c, source.c);
            else if (d.type === 'o') assert.deepEqual(d.c.map(i => d.a[i]), source.a);
            else assert.equal(d.a[d.c], source.a[source.c]);
            if (d.a.includes('True')) assert.deepEqual(d.a, ['True', 'False']);
        }
    }
});

test('own quizzes survive export and import, and faults are named', () => {
    const quiz = { title: 'Family night', questions: [{ q: 'Who?', a: ['Me', '', 'You'], c: 2, double: true }] };
    const tidy = validate(quiz).quiz;
    assert.deepEqual(tidy.questions[0], { q: 'Who?', a: ['Me', 'You'], c: 1, double: true });
    assert.deepEqual(importText(exportText(tidy)).quiz, tidy);
    assert.equal(validate({ title: '', questions: [] }).errors.length, 2);
    assert.match(validate({ title: 'x', questions: [{ q: 'a', a: ['1', '2'] }] }).errors[0], /correct/);
    assert.equal(importText('nonsense').quiz, null);
});

/* A lobby with teams and power-ups set as given, and players in it. */
function party(names, setup = {}) {
    const r = room();
    const h = r.host();
    r.m.input(h, { do: 'setup', teams: 0, boosts: true, ...setup });
    const players = names.map(n => r.join(n));
    const ask = (data = QUESTION) => { r.m.input(h, data); r.wait(READY_MS); };
    const answer = (p, i, n = 1) => r.m.input(p, { do: 'answer', n, i });
    return { ...r, h, players, ask, answer, me: p => r.last(p.id, 'me') };
}

const GUESS = { do: 'ask', type: 'n', q: 'Keys on a piano?', c: 88, tol: 40, t: 20, n: 1, of: 2 };
const ORDER = { do: 'ask', type: 'o', q: 'Smallest first.', a: ['Cat', 'Ant', 'Whale', 'Horse'], c: [1, 0, 3, 2], t: 20, n: 1, of: 2 };

test('a number round pays for closeness and never leaks the number early', () => {
    const r = party(['Ada', 'Bo', 'Cy']);
    const [ada, bo, cy] = r.players;
    r.ask(GUESS);
    assert.equal(r.view().type, 'n');
    assert.equal(r.view().correct, undefined);
    r.m.input(ada, { do: 'answer', n: 1, v: 88 });
    r.m.input(bo, { do: 'answer', n: 1, v: 68 });
    r.m.input(cy, { do: 'answer', n: 1, v: 'many' });
    assert.equal(r.m.phase, 'open');
    r.m.input(cy, { do: 'answer', n: 1, v: 5000 });
    assert.equal(r.m.phase, 'reveal');
    assert.equal(r.view().correct, 88);
    assert.deepEqual(r.view().guesses.map(g => g.name), ['Ada', 'Bo', 'Cy']);
    assert.equal(r.me(ada).gain, 1200);
    assert.equal(r.me(bo).gain, 500);
    assert.equal(r.me(cy).gain, 0);
});

test('an order round pays in full for the whole order and a little for each in place', () => {
    const r = party(['Ada', 'Bo']);
    const [ada, bo] = r.players;
    r.ask(ORDER);
    r.m.input(ada, { do: 'answer', n: 1, o: [1, 0, 3, 2] });
    r.m.input(bo, { do: 'answer', n: 1, o: [1, 0, 0, 2] });      // not an order
    r.m.input(bo, { do: 'answer', n: 1, o: [1, 0, 2, 3] });
    assert.equal(r.view().got, 1);
    assert.equal(r.me(ada).gain, 1000);
    assert.equal(r.me(bo).gain, 300);
    assert.deepEqual(r.view().correct, [1, 0, 3, 2]);
});

test('each power-up works once: half and half, double up and the shield', () => {
    const r = party(['Ada', 'Bo']);
    const [ada, bo] = r.players;
    r.ask();
    r.m.input(ada, { do: 'boost', n: 1, b: 'half' });
    const hidden = r.me(ada).hide;
    assert.equal(hidden.length, 1);                              // three answers: one goes
    assert.ok(!hidden.includes(0));
    r.answer(ada, hidden[0]);
    assert.equal(r.me(ada).answered, false);                     // a hidden answer cannot be picked
    r.m.input(bo, { do: 'boost', n: 1, b: 'double' });
    r.m.input(bo, { do: 'boost', n: 1, b: 'shield' });           // one a question
    assert.equal(r.me(bo).boost, 'double');
    r.answer(ada, 0);
    r.answer(bo, 0);
    assert.equal(r.me(bo).gain, 2000);
    assert.deepEqual(r.me(bo).boosts, ['half', 'shield']);

    r.ask({ ...QUESTION, n: 2 });
    r.m.input(ada, { do: 'boost', n: 2, b: 'shield' });
    r.m.input(bo, { do: 'boost', n: 2, b: 'double' });           // used up
    assert.equal(r.me(bo).boost, '');
    r.answer(ada, 1, 2);
    r.answer(bo, 1, 2);
    assert.equal(r.me(ada).streak, 1);                           // shielded
    assert.equal(r.me(bo).streak, 0);
});

test('doubling up and missing costs points, but never below nothing', () => {
    const r = party(['Ada']);
    const [ada] = r.players;
    r.ask();
    r.m.input(ada, { do: 'boost', n: 1, b: 'double' });
    r.answer(ada, 1);
    assert.equal(r.me(ada).score, 0);
    assert.equal(r.me(ada).gain, 0);
});

test('power-ups can be switched off', () => {
    const r = party(['Ada'], { boosts: false });
    r.ask();
    r.m.input(r.players[0], { do: 'boost', n: 1, b: 'double' });
    assert.equal(r.me(r.players[0]).boost, '');
});

test('teams are dealt evenly, can be swapped in the lobby and score their average', () => {
    const r = party(['Ada', 'Bo', 'Cy'], { teams: 2 });
    const [ada, bo, cy] = r.players;
    assert.deepEqual([ada, bo, cy].map(p => r.me(p).team), [0, 1, 0]);
    r.m.input(cy, { do: 'team', t: 1 });
    assert.equal(r.me(cy).team, 1);
    r.ask();
    r.m.input(cy, { do: 'team', t: 0 });                         // not during a game
    assert.equal(r.me(cy).team, 1);
    r.answer(ada, 0);
    r.answer(bo, 0);
    r.answer(cy, 1);
    const teams = r.view().teams;
    assert.deepEqual(teams.map(t => [t.t, t.score, t.size]), [[0, 1000, 1], [1, 500, 2]]);
    r.m.input(r.h, { do: 'finish' });
    assert.equal(r.view().teams[0].rank, 1);
    r.m.input(r.h, { do: 'again' });
    assert.ok(r.last(r.h.id, 'roster').players.length === 3);
});

test('the end of a game hands out awards', () => {
    const r = party(['Ada', 'Bo']);
    const [ada, bo] = r.players;
    for (let n = 1; n <= 4; n++) {
        r.ask({ ...QUESTION, n, of: 4 });
        r.answer(ada, n <= 2 ? 1 : 0, n);                        // Ada starts badly
        r.wait(2000);
        r.answer(bo, n <= 2 ? 0 : 1, n);
    }
    r.m.input(r.h, { do: 'finish' });
    const awards = Object.fromEntries(r.view().awards.map(a => [a.id, a]));
    assert.equal(awards.quick.name, 'Ada');
    assert.equal(awards.streak.name, 'Ada');
    assert.ok(!awards.closest);
});

test('reactions reach the host only, between questions and not too often', () => {
    const r = party(['Ada']);
    const [ada] = r.players;
    r.m.input(ada, { do: 'react', e: 2 });
    r.m.input(ada, { do: 'react', e: 3 });
    r.m.input(ada, { do: 'react', e: 99 });
    assert.equal(r.sent.get(r.h.id).filter(x => x.kind === 'react').length, 1);
    r.ask();
    r.wait(1000);
    r.m.input(ada, { do: 'react', e: 1 });
    assert.equal(r.sent.get(r.h.id).filter(x => x.kind === 'react').length, 1);
});

test('own number and order questions are checked, saved and dealt', () => {
    assert.equal(readNumber('1,500'), 1500);
    assert.equal(readNumber('7,5'), 7.5);
    assert.equal(readNumber('-3'), -3);
    for (const bad of ['', 'ten', '1e9', null]) assert.equal(readNumber(bad), null, String(bad));
    const raw = { title: 'Ours', questions: [
        { q: 'Year we met?', type: 'n', c: '2015' },
        { q: 'Oldest first.', type: 'o', a: ['Gran', 'Mum', 'Me', ''] }
    ] };
    const { quiz, errors } = validate(raw);
    assert.deepEqual(errors, []);
    assert.equal(quiz.questions[0].c, 2015);
    assert.deepEqual(importText(exportText(quiz)).quiz, quiz);
    const deck = buildDeck(quiz, { mix: false });
    assert.equal(deck[0].tol, 30);
    assert.deepEqual(deck[1].c.map(i => deck[1].a[i]), ['Gran', 'Mum', 'Me']);
    assert.equal(validate({ title: 'x', questions: [{ q: 'How many?', type: 'n', c: 'lots' }, { q: 'Order', type: 'o', a: ['a', 'b'] }] }).errors.length, 2);
    assert.equal(buildDeck(builtIns()[0], { extras: false }).filter(d => d.type !== 'c').length, 0);
});
