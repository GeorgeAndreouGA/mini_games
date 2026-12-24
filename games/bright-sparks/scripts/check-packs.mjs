// Fails the build if a built-in question is malformed: too long for a screen or
// the server, a repeated answer, or the same question twice.
import packs from '../js/packs.cjs';
import match from '../js/match.cjs';
import { builtIns, validate } from '../js/quiz.js';

const { LIMITS } = match;
const problems = [];
const seenIds = new Set();
const seenQuestions = new Set();
let total = 0;

for (const pack of packs.PACKS) {
    if (seenIds.has(pack.id)) problems.push(`pack id used twice: ${pack.id}`);
    seenIds.add(pack.id);
    if (pack.questions.length < 10) problems.push(`${pack.id}: fewer than 10 questions`);
    for (const [q, ...a] of pack.questions) {
        total += 1;
        if (seenQuestions.has(q)) problems.push(`${pack.id}: question repeated: ${q}`);
        seenQuestions.add(q);
        if (q.length > LIMITS.question) problems.push(`${pack.id}: question too long: ${q}`);
        for (const x of a) if (x.length > LIMITS.answer) problems.push(`${pack.id}: answer too long: ${x}`);
        const tf = a.includes('True') || a.includes('False');
        if (tf && a.length !== 2) problems.push(`${pack.id}: True/False needs exactly two answers: ${q}`);
    }
    for (const [q, value, tol] of pack.numbers) {
        total += 1;
        if (seenQuestions.has(q)) problems.push(`${pack.id}: question repeated: ${q}`);
        seenQuestions.add(q);
        if (!Number.isFinite(value) || !(tol > 0)) problems.push(`${pack.id}: number question needs a value and a margin: ${q}`);
    }
    for (const [q, ...items] of pack.orders) {
        total += 1;
        if (seenQuestions.has(q)) problems.push(`${pack.id}: question repeated: ${q}`);
        seenQuestions.add(q);
        if (items.length !== 4 || new Set(items).size !== 4) problems.push(`${pack.id}: an order needs four different items: ${q}`);
    }
}

for (const quiz of builtIns()) {
    for (const error of validate(quiz).errors) problems.push(`${quiz.id}: ${error}`);
}

if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
}
console.log(`packs ok: ${packs.PACKS.length} packs, ${total} questions`);
