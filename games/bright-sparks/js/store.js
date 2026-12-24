// What this browser remembers: your quizzes, your name and the game you host.
import { validate } from './quiz.js';

const read = (box, key, fallback) => {
    try {
        const value = JSON.parse(window[box].getItem(key));
        return value === null ? fallback : value;
    } catch (_) {
        return fallback;
    }
};
const write = (box, key, value) => {
    try {
        if (value === null) window[box].removeItem(key);
        else window[box].setItem(key, JSON.stringify(value));
        return true;
    } catch (_) {
        return false;
    }
};

/* Saved quizzes are checked on the way out too: storage can be hand-edited. */
export function myQuizzes() {
    const list = read('localStorage', 'spark:quizzes', []);
    if (!Array.isArray(list)) return [];
    return list.flatMap(item => {
        const { quiz } = validate(item);
        return quiz && typeof item.id === 'string' ? [{ ...quiz, id: item.id }] : [];
    });
}

export function saveQuiz(quiz) {
    const id = quiz.id || `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const list = myQuizzes();
    const at = list.findIndex(x => x.id === id);
    const item = { id, title: quiz.title, questions: quiz.questions };
    if (at >= 0) list[at] = item;
    else list.push(item);
    return write('localStorage', 'spark:quizzes', list) ? id : null;
}

export const deleteQuiz = id => write('localStorage', 'spark:quizzes', myQuizzes().filter(x => x.id !== id));

export const player = () => {
    const saved = read('localStorage', 'spark:player', {});
    return { name: typeof saved.name === 'string' ? saved.name.slice(0, 16) : '', look: Number.isInteger(saved.look) ? saved.look : -1 };
};
export const savePlayer = (name, look) => write('localStorage', 'spark:player', { name, look });

export const best = key => Number(read('localStorage', `spark:best:${key}`, 0)) || 0;
export const saveBest = (key, score) => write('localStorage', `spark:best:${key}`, score);

// Kept per tab, so a reload of the big screen can carry on the same game.
export const hosting = () => {
    const saved = read('sessionStorage', 'spark:host', null);
    return saved && /^\d{6}$/.test(saved.pin) && typeof saved.key === 'string' && Array.isArray(saved.deck) ? saved : null;
};
export const saveHosting = value => write('sessionStorage', 'spark:host', value);
