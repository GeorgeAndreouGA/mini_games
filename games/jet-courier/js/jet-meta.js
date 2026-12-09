// Jet Courier meta game: coin bank, Hangar upgrades, missions with stars and ranks, and the
// lucky-token slot spin. Everything is saved in localStorage; the DOM bits live in index.html.

const KEY = 'jet:meta';

export const RANKS = [
    [0, 'ROOKIE'], [3, 'RUNNER'], [8, 'PILOT'], [15, 'ACE'], [25, 'CAPTAIN'], [40, 'LEGEND']
];

export const UPGRADES = [
    { id: 'shield', name: 'STARTER SHIELD', desc: 'Start every run with a shield', price: 250 },
    { id: 'magnet', name: 'BIG MAGNET', desc: 'Magnets last 60% longer', price: 300 },
    { id: 'gold', name: 'GOLD COINS', desc: 'Coins score 3 instead of 2', price: 500 },
    { id: 'armor', name: 'SCOOTER ARMOUR', desc: 'The scooter takes two hits', price: 400 },
    { id: 'radar', name: 'CRATE RADAR', desc: 'Ride crates show up more often', price: 350 }
];

// stat: what the game reports. set: progress is the best value seen (otherwise it adds up).
// scope 'run' missions restart every run; 'total' ones keep counting between runs.
const DEFS = [
    { id: 'dist', stat: 'dist', scope: 'run', set: true, text: (n) => 'FLY ' + n + ' M IN ONE RUN', targets: [400, 800, 1400, 2200, 3200] },
    { id: 'coinsRun', stat: 'coins', scope: 'run', text: (n) => 'GRAB ' + n + ' COINS IN ONE RUN', targets: [25, 50, 80, 120, 170] },
    { id: 'coins', stat: 'coins', scope: 'total', text: (n) => 'COLLECT ' + n + ' COINS', targets: [100, 250, 500, 900, 1500] },
    { id: 'deliv', stat: 'deliveries', scope: 'total', text: (n) => 'COMPLETE ' + n + ' DELIVERIES', targets: [2, 4, 7, 10, 15] },
    { id: 'lasers', stat: 'lasers', scope: 'total', text: (n) => 'DODGE ' + n + ' LASERS', targets: [2, 4, 7, 10, 15] },
    { id: 'rides', stat: 'rides', scope: 'total', text: (n) => 'GRAB ' + n + ' RIDE CRATES', targets: [1, 3, 5, 8, 12] },
    { id: 'scooter', stat: 'scooterM', scope: 'total', text: (n) => 'SCOOT ' + n + ' M', targets: [150, 400, 800, 1500, 2500] },
    { id: 'belt', stat: 'beltM', scope: 'total', text: (n) => 'FLIP-BELT ' + n + ' M', targets: [150, 400, 800, 1500, 2500] },
    { id: 'shields', stat: 'shields', scope: 'total', text: (n) => 'PICK UP ' + n + ' SHIELDS', targets: [1, 3, 5, 8, 12] },
    { id: 'magnets', stat: 'magnets', scope: 'total', text: (n) => 'PICK UP ' + n + ' MAGNETS', targets: [1, 3, 5, 8, 12] },
    { id: 'tokens', stat: 'tokens', scope: 'total', text: (n) => 'FIND ' + n + ' LUCKY TOKENS', targets: [1, 2, 3, 5, 7] }
];
const DEF = {};
DEFS.forEach((d) => { DEF[d.id] = d; });

// Reel symbols for the slot spin: icon texture, weight and payout for three of a kind.
const SYMBOLS = [
    { key: 'jc-coin0', name: 'COIN', weight: 30, pay: 400 },
    { key: 'jc-pu-shield', name: 'SHIELD', weight: 22, pay: 250 },
    { key: 'jc-pu-magnet', name: 'MAGNET', weight: 22, pay: 250 },
    { key: 'jc-bolt', name: 'BOLT', weight: 16, pay: 300 },
    { key: 'jc-star', name: 'STAR', weight: 10, pay: 800 }
];

const $ = (id) => document.getElementById(id);

let data = { bank: 0, stars: 0, missions: [], upgrades: {} };
let textures = null;
let onMission = null;
let hangarOpen = false;
let missionsOpen = false;
let onOpenMissions = null;
let spinning = false;

function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) {}
}

function tierFor(stars) { return Math.min(4, Math.floor(stars / 3)); }

function makeMission(exclude) {
    const pool = DEFS.filter((d) => !exclude.includes(d.id));
    const def = pool[Math.floor(Math.random() * pool.length)];
    const tier = tierFor(data.stars);
    const target = def.targets[tier];
    return { id: def.id, target, progress: 0, reward: 60 + 40 * tier + Math.round(target > 100 ? 20 : 0) };
}

function fillMissions() {
    data.missions = data.missions.filter((m) => DEF[m.id]);
    while (data.missions.length < 3) data.missions.push(makeMission(data.missions.map((m) => m.id)));
}

function load() {
    try {
        const raw = JSON.parse(localStorage.getItem(KEY));
        if (raw && typeof raw === 'object') {
            data = { bank: raw.bank | 0, stars: raw.stars | 0, missions: Array.isArray(raw.missions) ? raw.missions : [], upgrades: raw.upgrades || {} };
        }
    } catch (_) { /* start fresh */ }
    fillMissions();
}

function rank() {
    let r = RANKS[0];
    for (const x of RANKS) if (data.stars >= x[0]) r = x;
    const next = RANKS.find((x) => x[0] > data.stars);
    return { name: r[1], next: next ? next[0] - data.stars : 0 };
}

// Paint a texture from the game into a small canvas (used for icons and slot reels).
function paint(canvas, key) {
    if (!textures || !textures.exists(key)) return;
    const img = textures.get(key).getSourceImage();
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const s = Math.min(canvas.width / img.width, canvas.height / img.height);
    const w = img.width * s;
    const h = img.height * s;
    ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
}

function icon(key, cls) {
    const c = document.createElement('canvas');
    c.width = 14; c.height = 14;
    c.className = 'ico ' + (cls || '');
    paint(c, key);
    return c;
}

function render() {
    const r = rank();
    if ($('metaRank')) $('metaRank').textContent = r.name;
    if ($('metaStars')) $('metaStars').textContent = data.stars;
    if ($('metaBank')) $('metaBank').textContent = data.bank;
    if ($('hangarBank')) $('hangarBank').textContent = data.bank;
    const list = $('missions');
    if (list) {
        list.textContent = '';
        for (const m of data.missions) {
            const def = DEF[m.id];
            const li = document.createElement('li');
            const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
            const t = document.createElement('span');
            t.className = 'm-text';
            t.textContent = def.text(m.target);
            const bar = document.createElement('span');
            bar.className = 'm-bar';
            const fill = document.createElement('i');
            fill.style.width = pct + '%';
            bar.appendChild(fill);
            const n = document.createElement('span');
            n.className = 'm-num';
            n.textContent = Math.min(m.progress, m.target) + '/' + m.target;
            const rew = document.createElement('span');
            rew.className = 'm-rew';
            rew.appendChild(icon('jc-star'));
            rew.appendChild(document.createTextNode('+' + m.reward));
            li.append(t, bar, n, rew);
            list.appendChild(li);
        }
    }
    renderHangar();
}

function renderHangar() {
    const list = $('hangarList');
    if (!list) return;
    list.textContent = '';
    for (const u of UPGRADES) {
        const owned = !!data.upgrades[u.id];
        const li = document.createElement('li');
        const info = document.createElement('div');
        info.className = 'h-info';
        const nm = document.createElement('b');
        nm.textContent = u.name;
        const ds = document.createElement('span');
        ds.textContent = u.desc;
        info.append(nm, ds);
        const btn = document.createElement('button');
        btn.className = 'h-buy jet-ui' + (owned ? ' owned' : data.bank < u.price ? ' broke' : '');
        btn.textContent = owned ? 'OWNED' : u.price;
        btn.disabled = owned;
        btn.addEventListener('click', () => buy(u.id));
        li.append(info, btn);
        list.appendChild(li);
    }
}

function buy(id) {
    const u = UPGRADES.find((x) => x.id === id);
    if (!u || data.upgrades[id]) return;
    if (data.bank < u.price) { sfx('deny'); return; }
    data.bank -= u.price;
    data.upgrades[id] = 1;
    save();
    sfx('buy');
    render();
}

function sfx(name) {
    if (window.jetSound && window.jetSound.play) window.jetSound.play(name);
}

function complete(m) {
    data.bank += m.reward;
    data.stars += 1;
    const text = DEF[m.id].text(m.target);
    const i = data.missions.indexOf(m);
    data.missions.splice(i, 1);
    data.missions.push(makeMission(data.missions.map((x) => x.id).concat(m.id)));
    save();
    sfx('mission');
    if (onMission) onMission({ text, reward: m.reward, stars: data.stars });
}

function check() {
    for (const m of data.missions.slice()) if (m.progress >= m.target) complete(m);
}

function pickSymbol() {
    const total = SYMBOLS.reduce((a, s) => a + s.weight, 0);
    let r = Math.random() * total;
    for (const s of SYMBOLS) { r -= s.weight; if (r <= 0) return s; }
    return SYMBOLS[0];
}

export const meta = {
    init(opts) {
        onMission = opts && opts.onMission;
        onOpenMissions = opts && opts.onOpenMissions;
        load();
        const hb = $('hangarBtn');
        if (hb) hb.addEventListener('click', () => this.openHangar());
        const hc = $('hangarClose');
        if (hc) hc.addEventListener('click', () => this.closeHangar());
        // Phones in landscape have no room for the panel, so a Missions button opens it over the board.
        const mb = $('btn-missions');
        if (mb) mb.addEventListener('click', () => (missionsOpen ? this.closeMissions() : this.openMissions()));
        const mc = $('missionsClose');
        if (mc) mc.addEventListener('click', () => this.closeMissions());
        document.addEventListener('pointerdown', (e) => {
            if (!missionsOpen || hangarOpen || !(e.target instanceof Element)) return;
            if (e.target.closest('#metaPanel') || e.target.closest('#btn-missions')) return;
            this.closeMissions();
        });
        const hg = $('hangar');
        if (hg) hg.addEventListener('mousedown', (e) => { if (e.target === hg) this.closeHangar(); });
        render();
    },

    // Called once the game has built its textures, so the icons can be painted.
    ready(textureManager) {
        textures = textureManager;
        document.querySelectorAll('canvas.ico[data-ico]').forEach((c) => paint(c, 'jc-' + c.dataset.ico));
        render();
    },

    has(id) { return !!data.upgrades[id]; },
    get bank() { return data.bank; },

    startRun() {
        for (const m of data.missions) if (DEF[m.id].scope === 'run') m.progress = 0;
        render();
    },

    add(stat, n) {
        let touched = false;
        for (const m of data.missions) {
            const def = DEF[m.id];
            if (def.stat === stat && !def.set) { m.progress += n; touched = true; }
        }
        if (touched) check();
    },

    set(stat, value) {
        let touched = false;
        for (const m of data.missions) {
            const def = DEF[m.id];
            if (def.stat === stat && def.set && value > m.progress) { m.progress = value; touched = true; }
        }
        if (touched) check();
    },

    endRun(coins) {
        data.bank += coins;
        save();
        render();
    },

    addBank(n) {
        data.bank += n;
        save();
        render();
    },

    renderNow() { render(); },

    isOpen() { return hangarOpen || missionsOpen || spinning; },

    openMissions() {
        if (missionsOpen) return;
        missionsOpen = true;
        document.body.classList.add('missions-open');
        if (onOpenMissions) onOpenMissions();
        render();
    },

    closeMissions() {
        missionsOpen = false;
        document.body.classList.remove('missions-open');
    },

    // Escape: close the Hangar first, then the missions panel.
    closeTop() {
        if (hangarOpen) this.closeHangar();
        else if (missionsOpen) this.closeMissions();
    },

    openHangar() {
        const el = $('hangar');
        if (!el) return;
        hangarOpen = true;
        el.classList.remove('hidden');
        render();
    },

    closeHangar() {
        const el = $('hangar');
        if (el) el.classList.add('hidden');
        hangarOpen = false;
    },

    // Slot machine: one spin per lucky token. done() runs when the player continues.
    spin(tokens, done) {
        const root = $('slots');
        const btn = $('slotBtn');
        const msg = $('slotMsg');
        const reels = root ? Array.from(root.querySelectorAll('canvas.reel')) : [];
        if (!root || !btn || !msg || reels.length < 3) { if (done) done(); return; }
        let left = tokens;
        let busy = false;
        spinning = true;
        root.classList.remove('hidden');
        reels.forEach((c, i) => paint(c, SYMBOLS[i % SYMBOLS.length].key));
        const label = () => { btn.textContent = left > 0 ? 'SPIN' : 'CONTINUE'; };
        msg.textContent = left + (left === 1 ? ' LUCKY TOKEN!' : ' LUCKY TOKENS!');
        btn.textContent = 'SPIN';

        const finish = () => {
            spinning = false;
            root.classList.add('hidden');
            btn.onclick = null;
            if (done) done();
        };
        btn.onclick = () => {
            if (busy) return;
            if (left <= 0) { finish(); return; }
            busy = true;
            left -= 1;
            const result = [pickSymbol(), pickSymbol(), pickSymbol()];
            const stopAt = [700, 1050, 1400];
            const t0 = performance.now();
            const stopped = [false, false, false];
            msg.textContent = '...';
            const timer = setInterval(() => {
                const now = performance.now() - t0;
                reels.forEach((c, i) => {
                    if (stopped[i]) return;
                    if (now >= stopAt[i]) {
                        stopped[i] = true;
                        paint(c, result[i].key);
                        sfx('reelStop');
                    } else {
                        paint(c, SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)].key);
                    }
                });
                if (Math.floor(now / 70) !== Math.floor((now - 35) / 70)) sfx('tick');
                if (stopped.every(Boolean)) {
                    clearInterval(timer);
                    const same = result[0] === result[1] && result[1] === result[2];
                    const pair = !same && (result[0] === result[1] || result[1] === result[2] || result[0] === result[2]);
                    let win = 15;
                    let text = 'NO MATCH';
                    if (same) {
                        win = result[0].pay;
                        text = result[0].name === 'STAR' ? 'JACKPOT!' : 'THREE ' + result[0].name + 'S!';
                        sfx('jackpot');
                    } else if (pair) {
                        win = 50;
                        text = 'A PAIR!';
                    }
                    data.bank += win;
                    save();
                    render();
                    msg.textContent = text + '  +' + win + ' COINS';
                    busy = false;
                    label();
                }
            }, 35);
        };
    }
};
