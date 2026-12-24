// Quizzes: built-in packs, the player's own ones, and the order a game asks
// them in. Pure helpers, shared by the screens and the checks.
import packs from './packs.cjs';
import match from './match.cjs';

const { LIMITS } = match;

export const MAX_TITLE = 40;

const text = (raw, max) => String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim().slice(0, max);
const isTrueFalse = a => a.length === 2 && a.includes('True') && a.includes('False');

export function fromPack(pack) {
    return {
        id: pack.id,
        title: pack.title,
        icon: pack.icon,
        blurb: pack.blurb,
        builtIn: true,
        questions: pack.questions.map(([q, ...a]) => ({ q, a, c: 0, double: false }))
    };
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
        const n = i + 1;
        if (!q) errors.push(`Question ${n} has no text.`);
        if (a.length < 2) errors.push(`Question ${n} needs at least two answers.`);
        else if (c < 0) errors.push(`Question ${n}: mark which answer is correct.`);
        else if (new Set(a.map(x => x.toLowerCase())).size !== a.length) errors.push(`Question ${n} has the same answer twice.`);
        return { q, a, c, double: !!(item && item.double) };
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
 */
export function buildDeck(quiz, { count = 0, secs = 20, mix = true, finale = false, rand = Math.random } = {}) {
    let list = mix ? shuffle(quiz.questions, rand) : quiz.questions.slice();
    if (count > 0) list = list.slice(0, count);
    return list.map((item, i) => {
        // True/False keeps its familiar order; everything else is dealt afresh.
        const order = isTrueFalse(item.a)
            ? [item.a.indexOf('True'), item.a.indexOf('False')]
            : shuffle(item.a.map((_, j) => j), rand);
        return {
            q: item.q,
            a: order.map(j => item.a[j]),
            c: order.indexOf(item.c),
            t: secs,
            d: !!item.double || (finale && list.length > 1 && i === list.length - 1),
            n: i + 1,
            of: list.length
        };
    });
}

export function exportText(quiz) {
    return JSON.stringify({
        title: quiz.title,
        questions: quiz.questions.map(({ q, a, c, double }) => (double ? { q, a, c, double } : { q, a, c }))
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
