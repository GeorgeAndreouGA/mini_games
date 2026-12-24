import test from 'node:test';
import assert from 'node:assert/strict';
import match from '../js/match.cjs';
import { buildDeck, exportText, importText, builtIns, validate } from '../js/quiz.js';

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
            assert.equal(d.a[d.c], source.a[source.c]);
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
