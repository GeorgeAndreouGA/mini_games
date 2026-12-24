// Small DOM helpers. Text from people is only ever set with textContent.
export const $ = id => document.getElementById(id);

export function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

export function markup(tag, className, html) {
    const node = el(tag, className);
    node.innerHTML = html;          // only fixed strings from art.js
    return node;
}

export const sound = name => window.sparkSound && window.sparkSound.play(name);
export const track = name => window.sparkSound && window.sparkSound.setTrack(name);

/* A button that asks for a second tap before doing something hard to undo. */
export function twoTap(button, ask, run) {
    let armed = 0;
    let label = [];
    const reset = () => {
        clearTimeout(armed);
        if (armed) button.replaceChildren(...label);
        armed = 0;
    };
    button.addEventListener('click', () => {
        if (armed) {
            reset();
            run();
            return;
        }
        label = [...button.childNodes];
        button.textContent = ask;
        armed = setTimeout(reset, 3000);
    });
    return reset;
}
