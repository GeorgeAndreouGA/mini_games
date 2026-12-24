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
export const LOOKS = COLOURS.length;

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

export function mascot(look) {
    const i = Number.isInteger(look) && look >= 0 && look < LOOKS ? look : 0;
    return `<svg class="mascot" viewBox="0 0 48 48" aria-hidden="true" focusable="false">` +
        `<polygon points="${BURST}" fill="${COLOURS[i]}" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/>${FACES[i % FACES.length]}</svg>`;
}

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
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
