// The quiz maker: write, change, save and copy your own quizzes.
import { validate, exportText, MAX_TITLE } from './quiz.js';
import { saveQuiz, deleteQuiz } from './store.js';
import { ANSWERS, shape } from './art.js';
import { $, el, markup, sound, twoTap } from './ui.js';

const blank = () => ({ q: '', a: ['', '', '', ''], c: -1, double: false, tf: false });
const trueFalse = () => ({ q: '', a: ['True', 'False'], c: -1, double: false, tf: true });
const isTrueFalse = q => q.a.length === 2 && q.a[0] === 'True' && q.a[1] === 'False';

/* onClose(savedId) is called with the id after a save, or null otherwise. */
export function makeEditor(onClose) {
    let id = null;
    let questions = [];
    let dirty = false;

    const read = () => ({ title: $('edit-title').value, questions: questions.map(({ q, a, c, double }) => ({ q, a, c, double })) });
    const errors = list => {
        $('edit-errors').replaceChildren(...list.map(text => el('li', '', text)));
        if (list.length) $('edit-errors').scrollIntoView({ block: 'nearest' });
    };
    const touched = () => {
        dirty = true;
        $('edit-errors').replaceChildren();      // they are checked again on save
    };

    function card(item, i) {
        const li = el('li', 'edit-card');
        const head = el('div', 'edit-head');
        head.appendChild(el('span', 'edit-number', `Question ${i + 1}`));
        const remove = el('button', 'icon-btn', '✕');
        remove.type = 'button';
        remove.setAttribute('aria-label', `Remove question ${i + 1}`);
        remove.addEventListener('click', () => {
            questions.splice(i, 1);
            touched();
            render();
        });
        head.appendChild(remove);
        li.appendChild(head);

        const text = el('textarea', 'edit-q');
        text.rows = 2;
        text.maxLength = 140;
        text.value = item.q;
        text.placeholder = item.tf ? 'Write a statement that is true or false' : 'Write your question';
        text.setAttribute('aria-label', `Question ${i + 1} text`);
        text.addEventListener('input', () => { item.q = text.value; touched(); });
        li.appendChild(text);

        const answers = el('div', 'edit-answers');
        answers.setAttribute('role', 'radiogroup');
        answers.setAttribute('aria-label', 'Mark the correct answer');
        item.a.forEach((value, j) => {
            const row = el('div', `edit-answer tile-${ANSWERS[j].id}`);
            const mark = el('label', 'edit-mark');
            const radio = el('input');
            radio.type = 'radio';
            radio.name = `correct-${i}`;
            radio.checked = item.c === j;
            radio.setAttribute('aria-label', `Answer ${j + 1} is correct`);
            radio.addEventListener('change', () => { item.c = j; touched(); });
            mark.append(radio, markup('span', 'edit-shape', shape(j)), markup('span', 'edit-tick', '&#x2713;'));
            const input = el('input', 'edit-text');
            input.type = 'text';
            input.maxLength = 60;
            input.value = value;
            input.readOnly = item.tf;
            input.placeholder = j < 2 ? `Answer ${j + 1}` : `Answer ${j + 1} (optional)`;
            input.setAttribute('aria-label', `Answer ${j + 1}`);
            input.addEventListener('input', () => { item.a[j] = input.value; touched(); });
            row.append(mark, input);
            answers.appendChild(row);
        });
        li.appendChild(answers);

        const double = el('label', 'edit-double');
        const box = el('input');
        box.type = 'checkbox';
        box.checked = item.double;
        box.addEventListener('change', () => { item.double = box.checked; touched(); });
        double.append(box, el('span', '', 'Double points'));
        li.appendChild(double);
        return li;
    }

    function render() {
        $('edit-list').replaceChildren(...questions.map(card));
    }

    function add(item) {
        questions.push(item);
        touched();
        render();
        const last = $('edit-list').lastElementChild;
        last.scrollIntoView({ block: 'nearest' });
        last.querySelector('textarea').focus({ preventScroll: true });
        sound('click');
    }

    $('add-question').addEventListener('click', () => add(blank()));
    $('add-truefalse').addEventListener('click', () => add(trueFalse()));
    $('edit-title').maxLength = MAX_TITLE;
    $('edit-title').addEventListener('input', touched);

    $('edit-save').addEventListener('click', () => {
        const { quiz, errors: found } = validate(read());
        errors(found);
        if (!quiz) return;
        const saved = saveQuiz({ ...quiz, id });
        if (!saved) return errors(['This browser would not save it. Use “Save a copy” instead.']);
        dirty = false;
        sound('join');
        onClose(saved);
    });

    $('edit-export').addEventListener('click', () => {
        const { quiz, errors: found } = validate(read());
        errors(found);
        if (!quiz) return;
        const link = el('a');
        link.href = URL.createObjectURL(new Blob([exportText(quiz)], { type: 'application/json' }));
        link.download = `${quiz.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'quiz'}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    });

    const calmDelete = twoTap($('edit-delete'), 'Delete for good?', () => {
        deleteQuiz(id);
        dirty = false;
        onClose(null);
    });

    // Only unsaved work asks for a second tap.
    let cancelArmed = 0;
    $('edit-cancel').addEventListener('click', () => {
        if (dirty && !cancelArmed) {
            $('edit-cancel').textContent = 'Lose changes?';
            cancelArmed = setTimeout(() => { cancelArmed = 0; $('edit-cancel').textContent = 'Cancel'; }, 3000);
            return;
        }
        clearTimeout(cancelArmed);
        cancelArmed = 0;
        $('edit-cancel').textContent = 'Cancel';
        onClose(null);
    });

    return {
        open(quiz) {
            calmDelete();
            id = quiz ? quiz.id : null;
            $('edit-title').value = quiz ? quiz.title : '';
            questions = quiz
                ? quiz.questions.map(q => isTrueFalse(q)
                    ? { ...trueFalse(), q: q.q, c: q.c, double: q.double }
                    : { q: q.q, a: [...q.a, '', '', ''].slice(0, 4), c: q.c, double: q.double, tf: false })
                : [blank()];
            $('edit-delete').hidden = !id;
            errors([]);
            dirty = false;
            render();
        }
    };
}
