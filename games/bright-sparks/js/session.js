// One game, three ways in. Each returns the same kind of handle, and reports
// back through `on`: view(view), me(mine), and a few others.
import match from './match.cjs';

const { createMatch } = match;

const digits = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b % 10).join('');
const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');

export const newPin = () => `${1 + (crypto.getRandomValues(new Uint8Array(1))[0] % 9)}${digits(5)}`;

// The host's controls, whichever way the questions travel.
const controls = input => ({
    setup: party => input({ ...party, do: 'setup' }),
    ask: question => input({ ...question, do: 'ask' }),
    skip: () => input({ do: 'skip' }),
    finish: () => input({ do: 'finish' }),
    again: () => input({ do: 'again' }),
    kick: id => input({ do: 'kick', id })
});

/* Host a live game. `saved` resumes one after a reload. */
export function hostGame(saved, on) {
    let pin = saved ? saved.pin : newPin();
    const key = saved ? saved.key : secret();
    const name = saved ? saved.name : `Quizmaster ${digits(4)}`;
    let net = null;
    let tries = 0;

    const connect = () => {
        net = window.HubNet.connect({ game: 'bright-sparks', room: pin, name, profile: { role: 'host' } });
        const mine = net;
        mine.on('welcome', () => mine.input({ do: 'host', key }));
        mine.on('refused', r => on.closed(r.message));
        mine.on('closed', r => on.closed(r.message));
        mine.on('status', s => on.status(s));
        mine.on('game', ({ kind, data }) => {
            if (net !== mine) return;
            if (kind === 'hosting') {
                if (data.ok) on.hosting({ pin, key, name });
                else if (++tries < 5) {          // someone else holds that PIN
                    mine.leave();
                    pin = newPin();
                    connect();
                } else on.closed('Could not open a game. Please try again.');
            } else if (kind === 'view') on.view(data);
            else if (kind === 'roster') on.roster(data);
            else if (kind === 'count') on.count(data);
            else if (kind === 'react') on.react(data);
            else if (kind === 'full') on.closed('That game is full.');
            else if (kind === 'rejected') on.rejected();
        });
    };
    connect();

    return {
        ...controls(data => net.input(data)),
        leave: () => net.leave()
    };
}

/* Join with a PIN. */
export function joinGame({ pin, name, look }, on) {
    const net = window.HubNet.connect({ game: 'bright-sparks', room: pin, name, profile: { look } });
    let gone = false;
    const end = message => {
        if (gone) return;
        gone = true;
        net.leave();
        on.closed(message);
    };
    net.on('refused', r => on.refused(r.message));
    net.on('closed', r => end(r.message));
    net.on('status', s => on.status(s));
    net.on('welcome', w => on.joined(w.name));
    net.on('game', ({ kind, data }) => {
        if (kind === 'view') on.view(data);
        else if (kind === 'me') on.me(data);
        else if (kind === 'host') on.host(data.here);
        else if (kind === 'nogame') end(`There is no game with PIN ${pin}. Check the big screen and try again.`);
        else if (kind === 'full') end('That game is full.');
    });
    return {
        rename(next, nextLook) {
            net.setProfile({ look: nextLook });
            net.join(next);
        },
        answer: (n, given) => net.input({ ...given, do: 'answer', n }),
        boost: (n, b) => net.input({ do: 'boost', n, b }),
        team: t => net.input({ do: 'team', t }),
        react: e => net.input({ do: 'react', e }),
        leave: () => { gone = true; net.leave(); }
    };
}

/* Play alone: the same match, running here. */
export function soloGame(look, boosts, on) {
    const host = { id: 1, name: 'Quizmaster', profile: { role: 'host' } };
    const you = { id: 2, name: 'You', profile: { look } };
    const match = createMatch({
        now: () => performance.now(),
        send: (id, kind, data) => {
            if (id === you.id && kind === 'me') on.me(data);
        },
        // Copied, as they would be on the wire.
        broadcast: (kind, data) => { if (kind === 'view') on.view(JSON.parse(JSON.stringify(data))); },
        kick: () => {}
    });
    match.input(host, { do: 'host', key: secret() });
    match.input(host, { do: 'setup', boosts });
    match.join(you);
    const timer = setInterval(() => match.tick(), 100);
    return {
        ...controls(data => match.input(host, data)),
        answer: (n, given) => match.input(you, { ...given, do: 'answer', n }),
        boost: (n, b) => match.input(you, { do: 'boost', n, b }),
        leave: () => clearInterval(timer)
    };
}
