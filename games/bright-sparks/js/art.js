// The game's own shapes, mascots and confetti, drawn here so there are no image
// files. Everything returned as markup is built from fixed strings and numbers.

export const ANSWERS = [
    { id: 'bolt', name: 'Bolt', path: 'M13.8 1.6 4 13.8h6.1L8.4 22.4 20 9.7h-6.5z' },
    { id: 'star', name: 'Star', path: 'M12 1.8l3 6.4 7 .9-5.1 4.8 1.3 6.9L12 17.4l-6.2 3.4 1.3-6.9L2 9.1l7-.9z' },
    { id: 'moon', name: 'Moon', path: 'M14.6 2.2a10.2 10.2 0 1 0 7.2 14.3 8.3 8.3 0 0 1-7.2-14.3z' },
    { id: 'heart', name: 'Heart', path: 'M12 21.4C5.2 16.2 2.2 12.7 2.2 8.6 2.2 5.5 4.5 3.2 7.4 3.2c1.9 0 3.6 1 4.6 2.7 1-1.7 2.7-2.7 4.6-2.7 2.9 0 5.2 2.3 5.2 5.4 0 4.1-3 7.6-9.8 12.8z' }
];

export const shape = i =>
    `<svg class="shape" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${ANSWERS[i].path}"/></svg>`;

const COLOURS = ['#ffd23f', '#4cc9f0', '#c4a7ff', '#ff8fa3', '#7ee081', '#ff9f43', '#5eead4', '#f472b6', '#a3e635', '#93c5fd', '#fca5a5', '#fde68a'];
export const SPARKS = COLOURS.length;

export const HATS = ['No hat', 'Party hat', 'Crown', 'Cap', 'Top hat', 'Headphones', 'Bow', 'Cat ears'];

export const TEAMS = [
    { name: 'Comets', icon: '☄️', colour: '#4cc9f0' },
    { name: 'Dragons', icon: '🐉', colour: '#7ee081' },
    { name: 'Foxes', icon: '🦊', colour: '#ff9f43' },
    { name: 'Owls', icon: '🦉', colour: '#c4a7ff' }
];

export const REACTIONS = ['😂', '😮', '🔥', '👏', '😭', '🎉'];

export const BOOSTS = [
    { id: 'half', icon: '½', name: 'Half', about: 'Half and half: two wrong answers disappear' },
    { id: 'double', icon: '×2', name: 'Double', about: 'Double up: twice the points, or lose 250' },
    { id: 'shield', icon: '🛡️', name: 'Shield', about: 'Shield: a miss keeps your streak' }
];

// Drawn in the mascot's 48 by 48 box; they may poke out over the top.
const edge = 'stroke="#111" stroke-width="2.2" stroke-linejoin="round"';
const WEAR = [
    '',
    `<path d="M24-7 15 13h18z" fill="#ff5d8f" ${edge}/><path d="M20 3l9 3M17.5 9l13 3" stroke="#fff" stroke-width="2"/><circle cx="24" cy="-7" r="3.4" fill="#ffd23f" ${edge}/>`,
    `<path d="M12 13V-2l6.5 6L24-5l5.5 9L36-2v15z" fill="#ffd23f" ${edge}/><circle cx="24" cy="8" r="2.4" fill="#e8103a"/>`,
    `<path d="M11 13q1-14 13-14t13 14z" fill="#2563eb" ${edge}/><path d="M31 10h15q1 4-3 4H31z" fill="#1d4ed8" ${edge}/>`,
    `<path d="M15-7h18v18H15z" fill="#2b2b33" ${edge}/><path d="M15 4h18v5H15z" fill="#e8103a"/><path d="M9 11h30" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>`,
    `<path d="M5 26Q4 0 24 0t19 26" fill="none" stroke="#111" stroke-width="4"/><rect x="0" y="21" width="9" height="14" rx="3" fill="#e8103a" ${edge}/><rect x="39" y="21" width="9" height="14" rx="3" fill="#e8103a" ${edge}/>`,
    `<path d="M24 6 11-1v14zM24 6l13-7v14z" fill="#e8103a" ${edge}/><circle cx="24" cy="6" r="3.6" fill="#ff8fa3" ${edge}/>`,
    `<path d="M8 17 9-3l14 10zM40 17 39-3 25 7z" fill="#4b4453" ${edge}/><path d="M12 10V3l6 4zM36 10V3l-6 4z" fill="#ff8fa3"/>`
];

// An eight-pointed burst around (24, 24).
const BURST = Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 ? 16 : 22.5;
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    return `${(24 + r * Math.cos(a)).toFixed(1)},${(24 + r * Math.sin(a)).toFixed(1)}`;
}).join(' ');

const eye = x => `<circle cx="${x}" cy="21" r="2.6" fill="#111"/>`;
const FACES = [
    eye(19) + eye(29) + '<path d="M18 27q6 6 12 0" fill="none" stroke="#111" stroke-width="2.4" stroke-linecap="round"/>',
    eye(19) + eye(29) + '<path d="M18 27h12q-1 7-6 7t-6-7z" fill="#111"/>',
    eye(19) + '<path d="M26.5 21q2.5-3 5 0" fill="none" stroke="#111" stroke-width="2.4" stroke-linecap="round"/><path d="M19 28q5 5 10 0" fill="none" stroke="#111" stroke-width="2.4" stroke-linecap="round"/>',
    eye(19) + eye(29) + '<circle cx="24" cy="30" r="3.4" fill="#111"/>'
];

/* A look is a spark (colour and face) plus 12 times its hat. */
export function mascot(look) {
    const n = Number.isInteger(look) && look >= 0 && look < SPARKS * HATS.length ? look : 0;
    const i = n % SPARKS;
    return `<svg class="mascot" viewBox="0 0 48 48" overflow="visible" aria-hidden="true" focusable="false">` +
        `<polygon points="${BURST}" fill="${COLOURS[i]}" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/>${FACES[i % FACES.length]}${WEAR[Math.floor(n / SPARKS)]}</svg>`;
}

export const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.body.classList.contains('force-reduced-motion');

export function confetti(pieces = 90) {
    if (still() || !document.body.animate) return;
    const layer = document.createElement('div');
    layer.className = 'confetti';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
    for (let i = 0; i < pieces; i++) {
        const bit = document.createElement('i');
        bit.style.background = COLOURS[i % COLOURS.length];
        bit.style.left = `${Math.random() * 100}%`;
        layer.appendChild(bit);
        bit.animate([
            { transform: 'translate(0, -20px) rotate(0deg)' },
            { transform: `translate(${(Math.random() - 0.5) * 220}px, 105vh) rotate(${Math.random() * 900 - 450}deg)` }
        ], { duration: 1800 + Math.random() * 1800, delay: Math.random() * 700, easing: 'cubic-bezier(.3,.5,.6,1)', fill: 'both' });
    }
    setTimeout(() => layer.remove(), 4600);
}
