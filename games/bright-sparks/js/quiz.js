// Quizzes: built-in packs, the player's own ones, and the order a game asks
// them in. Pure helpers, shared by the screens and the checks.
import packs from './packs.cjs';
import match from './match.cjs';

const { LIMITS } = match;

export const MAX_TITLE = 40;

const text = (raw, max) => String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim().slice(0, max);
const isTrueFalse = a => a.length === 2 && a.includes('True') && a.includes('False');
const special = item => item.type === 'n' || item.type === 'o';

/* "1,500" is fifteen hundred and "7,5" is seven and a half. */
export function readNumber(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) && Math.abs(raw) <= 1e12 ? raw : null;
    let tidy = String(raw == null ? '' : raw).replace(/\s/g, '');
    tidy = /^-?\d+,\d{1,2}$/.test(tidy) ? tidy.replace(',', '.') : tidy.replace(/,(?=\d{3}(\D|$))/g, '');
    if (!/^-?(\d+(\.\d+)?|\.\d+)$/.test(tidy)) return null;
    return readNumber(Number(tidy));
}

export function fromPack(pack) {
    const choice = pack.questions.map(([q, ...a]) => ({ q, a, c: 0, double: false }));
    const extra = [
        ...(pack.numbers || []).map(([q, c, tol]) => ({ q, type: 'n', c, tol, double: false })),
        ...(pack.orders || []).map(([q, ...a]) => ({ q, type: 'o', a, double: false }))
    ];
    // The other kinds are spread through, so an unshuffled pack is mixed too.
    const questions = choice.slice();
    const gap = Math.max(1, Math.floor(choice.length / (extra.length + 1)));
    extra.forEach((item, i) => questions.splice((i + 1) * gap + i, 0, item));
    return { id: pack.id, title: pack.title, icon: pack.icon, blurb: pack.blurb, builtIn: true, questions };
}

export const builtIns = () => packs.PACKS.map(fromPack);

/* One big pack drawn from all the others. */
export function mixPack() {
    return {
        id: 'mix', title: 'Lucky Dip', icon: '🎲', blurb: 'Surprise questions from every pack.', builtIn: true,
        questions: builtIns().flatMap(p => p.questions)
    };
}

/*
 * Check and tidy a quiz from the editor or an import. Returns
 * { quiz, errors }: quiz is null when something needs fixing.
 */
export function validate(raw) {
    const errors = [];
    const title = text(raw && raw.title, MAX_TITLE);
    const list = raw && Array.isArray(raw.questions) ? raw.questions : [];
    if (!title) errors.push('Give your quiz a name.');
    if (!list.length) errors.push('Add at least one question.');
    if (list.length > LIMITS.questions) errors.push(`A quiz can hold up to ${LIMITS.questions} questions.`);

    const questions = list.slice(0, LIMITS.questions).map((item, i) => {
        const q = text(item && item.q, LIMITS.question);
        const n = i + 1;
        const double = !!(item && item.double);
        if (!q) errors.push(`Question ${n} has no text.`);

        if (item && item.type === 'n') {
            const c = readNumber(item.c);
            if (c === null) errors.push(`Question ${n}: type the right number.`);
            const tol = readNumber(item.tol);
            return tol > 0 ? { q, type: 'n', c, tol, double } : { q, type: 'n', c, double };
        }
        if (item && item.type === 'o') {
            const a = (Array.isArray(item.a) ? item.a.slice(0, 4) : []).map(x => text(x, LIMITS.answer)).filter(Boolean);
            if (a.length < 3) errors.push(`Question ${n} needs at least three things to put in order.`);
            else if (new Set(a.map(x => x.toLowerCase())).size !== a.length) errors.push(`Question ${n} has the same thing twice.`);
            return { q, type: 'o', a, double };
        }

        const answers = item && Array.isArray(item.a) ? item.a.slice(0, 4) : [];
        const picked = item && Number.isInteger(item.c) ? item.c : -1;
        // Empty boxes in the editor are dropped; the correct mark follows its answer.
        const a = [];
        let c = -1;
        answers.forEach((value, j) => {
            const tidy = text(value, LIMITS.answer);
            if (!tidy) return;
            if (j === picked) c = a.length;
            a.push(tidy);
        });
        if (a.length < 2) errors.push(`Question ${n} needs at least two answers.`);
        else if (c < 0) errors.push(`Question ${n}: mark which answer is correct.`);
        else if (new Set(a.map(x => x.toLowerCase())).size !== a.length) errors.push(`Question ${n} has the same answer twice.`);
        return { q, a, c, double };
    });

    return { quiz: errors.length ? null : { title, questions }, errors };
}

export function shuffle(list, rand = Math.random) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/*
 * The questions for one game, ready to send to the match:
 *   count   how many (0 = all)     secs     seconds per question
 *   mix     shuffle the order      finale   the last one counts double
 *   extras  include number guesses and put-in-order rounds
 */
export function buildDeck(quiz, { count = 0, secs = 20, mix = true, finale = false, extras = true, rand = Math.random } = {}) {
    const plain = quiz.questions.filter(item => !special(item));
    const pool = extras || !plain.length ? quiz.questions : plain;
    let list = mix ? shuffle(pool, rand) : pool.slice();
    if (count > 0 && count < list.length) {
        if (mix) {
            // A short game still gets about one in four of the other kinds.
            const other = list.filter(special);
            const usual = list.filter(item => !special(item));
            const some = Math.max(Math.min(other.length, Math.round(count / 4)), count - usual.length);
            list = shuffle([...other.slice(0, some), ...usual.slice(0, count - some)], rand);
        } else list = list.slice(0, count);
    }
    return list.map((item, i) => {
        const base = {
            q: item.q,
            // Typing a number or sorting four things takes longer.
            t: special(item) ? Math.min(secs + 10, LIMITS.maxSecs) : secs,
            d: !!item.double || (finale && list.length > 1 && i === list.length - 1),
            n: i + 1,
            of: list.length
        };
        if (item.type === 'n') return { ...base, type: 'n', a: [], c: item.c, tol: item.tol || match.defaultTol(item.c) };
        if (item.type === 'o') {
            let order = shuffle(item.a.map((_, j) => j), rand);
            if (order.every((from, at) => from === at)) order = [...order.slice(1), order[0]];
            // c lists, in the right order, where each item ended up.
            return { ...base, type: 'o', a: order.map(j => item.a[j]), c: item.a.map((_, j) => order.indexOf(j)) };
        }
        // True/False keeps its familiar order; everything else is dealt afresh.
        const order = isTrueFalse(item.a)
            ? [item.a.indexOf('True'), item.a.indexOf('False')]
            : shuffle(item.a.map((_, j) => j), rand);
        return { ...base, type: 'c', a: order.map(j => item.a[j]), c: order.indexOf(item.c) };
    });
}

export function exportText(quiz) {
    return JSON.stringify({
        title: quiz.title,
        // Fields a question does not have are left out.
        questions: quiz.questions.map(({ q, type, a, c, tol, double }) => ({ q, type, a, c, tol, double: double || undefined }))
    }, null, 1);
}

export function importText(raw) {
    if (typeof raw !== 'string' || raw.length > 200000) return { quiz: null, errors: ['That is too big to be a quiz.'] };
    let data;
    try {
        data = JSON.parse(raw);
    } catch (_) {
        return { quiz: null, errors: ['That is not a saved quiz (it should start with “{”).'] };
    }
    return validate(data);
}
