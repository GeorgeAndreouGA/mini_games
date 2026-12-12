// Locker: the shared "meta game" for the arcade games. A coin bank, missions that award stars
// and ranks, and a shop with perks and cosmetics. Everything is saved in localStorage and the
// popup is built from the config, so each game only supplies its own names, missions and items.
// (Every game ships its own copy of this file because each game is built on its own.)

export function createMeta(cfg) {
    const KEY = cfg.key;
    const RANKS = cfg.ranks;
    const DEF = {};
    cfg.missions.forEach((d) => { DEF[d.id] = d; });
    const PERKS = cfg.perks || [];
    const KINDS = cfg.cosmetics || [];
    const ITEM = {};
    PERKS.forEach((p) => { ITEM[p.id] = p; });
    KINDS.forEach((k) => k.items.forEach((it) => { ITEM[k.kind + ':' + it.id] = it; }));

    let data = { bank: 0, stars: 0, missions: [], owned: {}, equipped: {} };
    let root = null;
    let isOpen = false;
    let lastFocus = null;
    const toasts = [];
    let toastBusy = false;

    const sfx = (name) => { if (cfg.sfx) { try { cfg.sfx(name); } catch (_) { /* sound is optional */ } } };
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) { /* private mode */ } };

    function tierFor(stars) { return Math.min(cfg.tiers - 1, Math.floor(stars / 3)); }

    function makeMission(exclude) {
        const pool = cfg.missions.filter((d) => !exclude.includes(d.id));
        const def = pool[Math.floor(Math.random() * pool.length)];
        const tier = tierFor(data.stars);
        const target = def.targets[tier];
        return { id: def.id, target, progress: 0, reward: cfg.reward(tier, target) };
    }

    function fillMissions() {
        data.missions = data.missions.filter((m) => DEF[m.id] && m.target > 0);
        while (data.missions.length < 3) data.missions.push(makeMission(data.missions.map((m) => m.id)));
    }

    function load() {
        try {
            const raw = JSON.parse(localStorage.getItem(KEY));
            if (raw && typeof raw === 'object') {
                data = {
                    bank: raw.bank | 0,
                    stars: raw.stars | 0,
                    missions: Array.isArray(raw.missions) ? raw.missions : [],
                    owned: raw.owned && typeof raw.owned === 'object' ? raw.owned : {},
                    equipped: raw.equipped && typeof raw.equipped === 'object' ? raw.equipped : {}
                };
            }
        } catch (_) { /* start fresh */ }
        fillMissions();
    }

    function rank(stars) {
        let r = RANKS[0];
        for (const x of RANKS) if (stars >= x[0]) r = x;
        const next = RANKS.find((x) => x[0] > stars);
        return { name: r[1], next: next ? next[0] - stars : 0 };
    }

    function defaultOf(kind) {
        const k = KINDS.find((x) => x.kind === kind);
        return k ? k.items[0].id : null;
    }

    function owns(id) { return !!data.owned[id]; }
    function ownsSkin(kind, id) { return id === defaultOf(kind) || !!data.owned[kind + ':' + id]; }

    function equippedId(kind) {
        const id = data.equipped[kind];
        return id && ownsSkin(kind, id) ? id : defaultOf(kind);
    }

    // ----- DOM -----
    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    }

    function chip(label, valueNode) {
        const c = el('span', 'lk-chip');
        c.appendChild(el('span', 'lk-key', label));
        c.appendChild(valueNode);
        return c;
    }

    function build() {
        if (root) return;
        root = el('div', 'locker hidden');
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', cfg.title);

        const box = el('div', 'locker-box');
        const head = el('div', 'locker-head');
        head.appendChild(el('h2', 'locker-title', cfg.title));
        const chips = el('div', 'lk-chips');
        const rankB = el('b', 'lk-rank');
        const starB = el('b', 'lk-stars');
        const bankB = el('b', 'lk-bank');
        rankB.dataset.lk = 'rank';
        starB.dataset.lk = 'stars';
        bankB.dataset.lk = 'bank';
        chips.append(chip('RANK', rankB), chip('★', starB), chip(cfg.coinName.toUpperCase(), bankB));
        head.appendChild(chips);
        const close = el('button', 'lk-close', 'Close');
        close.type = 'button';
        close.setAttribute('aria-label', 'Close ' + cfg.title);
        close.addEventListener('click', () => api.close());
        head.appendChild(close);
        box.appendChild(head);

        const scroll = el('div', 'locker-scroll');
        const mSec = el('section', 'lk-sec lk-sec-missions');
        mSec.appendChild(el('h3', 'lk-h', 'Missions'));
        mSec.appendChild(el('p', 'lk-note', 'Finish them for stars, ' + cfg.coinName + ' and a better rank.'));
        const mList = el('ul', 'lk-list lk-missions');
        mList.dataset.lk = 'missions-full';
        mSec.appendChild(mList);
        scroll.appendChild(mSec);

        const shop = el('div', 'lk-shop');
        if (PERKS.length) {
            const pSec = el('section', 'lk-sec');
            pSec.appendChild(el('h3', 'lk-h', cfg.perksLabel || 'Perks'));
            const pList = el('ul', 'lk-list lk-perks');
            pList.dataset.lk = 'perks';
            pSec.appendChild(pList);
            shop.appendChild(pSec);
        }
        for (const k of KINDS) {
            const sec = el('section', 'lk-sec');
            sec.appendChild(el('h3', 'lk-h', k.label));
            const list = el('ul', 'lk-list lk-skins');
            list.dataset.lk = 'cos';
            list.dataset.kind = k.kind;
            sec.appendChild(list);
            shop.appendChild(sec);
        }
        scroll.appendChild(shop);
        box.appendChild(scroll);
        root.appendChild(box);
        document.body.appendChild(root);

        root.addEventListener('mousedown', (e) => { if (e.target === root) api.close(); });
        root.addEventListener('touchstart', (e) => { e.stopPropagation(); }, { passive: true });
        root.addEventListener('touchend', (e) => { if (e.target === root) { e.preventDefault(); api.close(); } }, { passive: false });
        document.addEventListener('keydown', (e) => {
            if (isOpen && (e.key === 'Escape' || e.code === 'Escape')) {
                e.preventDefault();
                e.stopPropagation();
                api.close();
            }
        }, true);
    }

    function paintMissionList(list, compact) {
        list.textContent = '';
        for (const m of data.missions) {
            const def = DEF[m.id];
            const li = el('li');
            const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
            li.appendChild(el('span', 'm-text', def.text(m.target)));
            if (!compact) {
                const bar = el('span', 'm-bar');
                const fill = el('i');
                fill.style.width = pct + '%';
                bar.appendChild(fill);
                li.appendChild(bar);
            }
            li.appendChild(el('span', 'm-num', Math.min(m.progress, m.target) + '/' + m.target));
            if (!compact) li.appendChild(el('span', 'm-rew', '+' + m.reward));
            list.appendChild(li);
        }
    }

    function previewCanvas(item, kind) {
        const c = document.createElement('canvas');
        c.width = 72;
        c.height = 36;
        c.className = 'lk-prev';
        if (cfg.preview) {
            const ctx = c.getContext('2d');
            try { cfg.preview(ctx, c.width, c.height, item, kind); } catch (_) { /* preview is optional */ }
        }
        return c;
    }

    function priceButton(label, cls, disabled, onClick) {
        const b = el('button', 'lk-buy ' + cls, label);
        b.type = 'button';
        b.disabled = !!disabled;
        if (onClick) b.addEventListener('click', onClick);
        return b;
    }

    function renderShop() {
        if (!root) return;
        const perks = root.querySelector('[data-lk="perks"]');
        if (perks) {
            perks.textContent = '';
            for (const p of PERKS) {
                const owned = owns(p.id);
                const li = el('li');
                const info = el('div', 'lk-info');
                info.appendChild(el('b', '', p.name));
                info.appendChild(el('span', '', p.desc));
                li.appendChild(info);
                li.appendChild(priceButton(owned ? 'OWNED' : String(p.price), owned ? 'owned' : data.bank < p.price ? 'broke' : '', owned, () => buyPerk(p.id)));
                perks.appendChild(li);
            }
        }
        root.querySelectorAll('[data-lk="cos"]').forEach((list) => {
            const kind = list.dataset.kind;
            const k = KINDS.find((x) => x.kind === kind);
            list.textContent = '';
            const eq = equippedId(kind);
            for (const it of k.items) {
                const have = ownsSkin(kind, it.id);
                const li = el('li', eq === it.id ? 'on' : '');
                li.appendChild(previewCanvas(it, kind));
                const info = el('div', 'lk-info');
                info.appendChild(el('b', '', it.name));
                if (it.desc) info.appendChild(el('span', '', it.desc));
                li.appendChild(info);
                if (eq === it.id) li.appendChild(priceButton('USING', 'owned', true));
                else if (have) li.appendChild(priceButton('USE', 'use', false, () => equip(kind, it.id)));
                else li.appendChild(priceButton(String(it.price), data.bank < it.price ? 'broke' : '', false, () => buySkin(kind, it.id)));
                list.appendChild(li);
            }
        });
    }

    function render() {
        const r = rank(data.stars);
        document.querySelectorAll('[data-lk="rank"]').forEach((n) => { n.textContent = r.name; });
        document.querySelectorAll('[data-lk="stars"]').forEach((n) => { n.textContent = data.stars; });
        document.querySelectorAll('[data-lk="bank"]').forEach((n) => { n.textContent = data.bank; });
        document.querySelectorAll('[data-lk="missions-full"]').forEach((l) => paintMissionList(l, false));
        document.querySelectorAll('[data-lk="missions-mini"]').forEach((l) => paintMissionList(l, true));
        renderShop();
        if (cfg.onChange) cfg.onChange(api);
    }

    function buyPerk(id) {
        const p = ITEM[id];
        if (!p || owns(id)) return;
        if (data.bank < p.price) { sfx('deny'); return; }
        data.bank -= p.price;
        data.owned[id] = 1;
        save();
        sfx('buy');
        render();
    }

    function buySkin(kind, id) {
        const it = ITEM[kind + ':' + id];
        if (!it || ownsSkin(kind, id)) return;
        if (data.bank < it.price) { sfx('deny'); return; }
        data.bank -= it.price;
        data.owned[kind + ':' + id] = 1;
        data.equipped[kind] = id;
        save();
        sfx('buy');
        render();
    }

    function equip(kind, id) {
        if (!ownsSkin(kind, id)) return;
        data.equipped[kind] = id;
        save();
        sfx('equip');
        render();
    }

    // ----- toasts: a small banner that slides in when a mission is done -----
    function showToast(t) {
        const box = el('div', 'lk-toast');
        box.setAttribute('role', 'status');
        box.appendChild(el('b', 'lk-toast-h', t.head));
        box.appendChild(el('span', 'lk-toast-t', t.text));
        if (t.sub) box.appendChild(el('span', 'lk-toast-s', t.sub));
        document.body.appendChild(box);
        toastBusy = true;
        setTimeout(() => {
            box.classList.add('out');
            setTimeout(() => {
                box.remove();
                toastBusy = false;
                if (toasts.length) showToast(toasts.shift());
            }, 260);
        }, 2600);
    }

    function toast(t) {
        if (toastBusy) toasts.push(t);
        else showToast(t);
    }

    function complete(m) {
        const before = rank(data.stars).name;
        data.bank += m.reward;
        data.stars += 1;
        const text = DEF[m.id].text(m.target);
        const i = data.missions.indexOf(m);
        data.missions.splice(i, 1);
        data.missions.push(makeMission(data.missions.map((x) => x.id).concat(m.id)));
        save();
        const after = rank(data.stars).name;
        sfx('mission');
        toast({ head: 'MISSION DONE!', text, sub: '+' + m.reward + ' ' + cfg.coinName.toUpperCase() + '  ★ ' + data.stars });
        if (after !== before) {
            toast({ head: 'RANK UP!', text: after, sub: 'You are now a ' + after });
            sfx('rank');
        }
        if (cfg.onMission) cfg.onMission({ text, reward: m.reward, stars: data.stars });
        render();
    }

    function check() {
        for (const m of data.missions.slice()) if (m.progress >= m.target) complete(m);
    }

    const api = {
        init() {
            load();
            build();
            // Any element marked data-locker-open opens the Locker. The press is kept away from
            // the game underneath (a tap on a start overlay would otherwise start the game).
            document.querySelectorAll('[data-locker-open]').forEach((b) => {
                const stop = (e) => e.stopPropagation();
                b.addEventListener('touchstart', stop, { passive: true });
                b.addEventListener('touchend', stop, { passive: true });
                b.addEventListener('mousedown', stop);
                b.addEventListener('click', (e) => { e.stopPropagation(); api.open(); });
            });
            render();
        },

        has(id) { return owns(id); },
        skin(kind) { return equippedId(kind); },
        get bank() { return data.bank; },
        get stars() { return data.stars; },
        get rank() { return rank(data.stars).name; },
        get isOpen() { return isOpen; },

        // A new run: per-run missions start again from zero.
        startRun() {
            for (const m of data.missions) if (DEF[m.id].scope === 'run') m.progress = 0;
            render();
        },

        // Add to every mission counting this stat.
        add(stat, n) {
            let touched = false;
            for (const m of data.missions) {
                const def = DEF[m.id];
                if (def.stat === stat && !def.set) { m.progress += n; touched = true; }
            }
            if (touched) { save(); check(); }
        },

        // Report a best-so-far value (for missions like "reach score N in one run").
        set(stat, value) {
            let touched = false;
            for (const m of data.missions) {
                const def = DEF[m.id];
                if (def.stat === stat && def.set && value > m.progress) { m.progress = value; touched = true; }
            }
            if (touched) check();
        },

        endRun(coins) {
            data.bank += Math.max(0, coins | 0);
            save();
            render();
        },

        addBank(n) { data.bank += n | 0; save(); render(); },
        render,
        toast,

        open() {
            if (isOpen) return;
            build();
            isOpen = true;
            lastFocus = document.activeElement;
            render();
            root.classList.remove('hidden');
            document.body.classList.add('locker-open');
            const c = root.querySelector('.lk-close');
            if (c && c.focus) c.focus({ preventScroll: true });
            if (cfg.onOpen) cfg.onOpen();
        },

        close() {
            if (!isOpen) return;
            isOpen = false;
            root.classList.add('hidden');
            document.body.classList.remove('locker-open');
            if (lastFocus && lastFocus.focus && document.contains(lastFocus)) {
                try { lastFocus.blur(); } catch (_) { /* nothing to blur */ }
            }
            if (cfg.onClose) cfg.onClose();
        }
    };
    return api;
}
