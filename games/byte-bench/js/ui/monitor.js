// The screen of the PC on the bench: start-up messages, BIOS and the BenchOS
// apps you use to diagnose and set things up.

import { h, button, fill } from './dom.js';
import { part, fullName, RGB_COLORS } from '../sim/catalog.js';
import * as P from '../sim/pc.js';
import * as S from '../sim/software.js';
import { boot, stress, temps, stats, powerDraw, bootDrive, workingFans } from '../sim/checks.js';
import { recordBench } from '../sim/career.js';
import { sfx } from '../sound.js';

const APPS = [
  ['sweep', 'Sweep', 'Antivirus', '🛡'], ['framestorm', 'Framestorm', 'Benchmark', '⚡'], ['torture', 'Torture', 'Stress test', '🔥'],
  ['heatmap', 'HeatMap', 'Temperatures', '🌡'], ['specsheet', 'SpecSheet', 'Parts and health', '🔍'], ['tuneup', 'TuneUp', 'Overclocking', '🎛'],
  ['mirror', 'Mirror', 'Copy a drive', '💽'], ['glow', 'Glow', 'Lighting', '💡'], ['bios', 'BIOS', 'Clock and boot', '⚙']
];

const PROBLEMS = { '--': 'Check the power supply and the front panel leads.', '00': 'Processor or its power plug.', 55: 'Memory: none fitted, or a dead stick.', A2: 'Cooling: cooler, pump or water loop.', FA: 'CPU fan plug.', D4: 'Graphics card power plugs.', D6: 'Graphics: no working card and no built-in graphics.', B2: 'No drive with an operating system.', B9: 'Damaged system files.' };

export function createMonitor(el, app) {
  let timers = [];
  let view = 'desktop';
  const later = (ms, fn) => timers.push(setTimeout(fn, app.settings.motion ? ms : Math.min(ms, 40)));
  const stop = () => { timers.forEach(clearTimeout); timers.forEach(clearInterval); timers = []; };

  const screen = el.querySelector('.screen-body');
  const title = el.querySelector('.screen-title');

  const pc = () => app.job.pc;
  const show = (name, ...children) => { title.textContent = name; fill(screen, ...children); };
  const back = () => button('Back to desktop', () => desktop(), { class: 'os-btn back' });
  const note = (text, cls = '') => h('p', { class: 'os-note ' + cls }, text);

  function beeps(code) {
    let at = 0;
    for (const c of code) { later(200 + at, () => sfx(c === 'l' ? 'longbeep' : 'beep')); at += c === 'l' ? 650 : 240; }
  }

  function post() {
    stop();
    view = 'post';
    el.dataset.mode = 'bios';
    const b = boot(pc());
    const card = app.s.upgrades.postcard;
    show('Start-up');
    if (['power', 'button'].includes(b.stage)) {
      el.dataset.mode = 'off';
      show('Screen', h('div', { class: 'nosignal' }, h('h3', null, b.title), h('p', null, b.detail), card ? h('p', { class: 'os-note' }, 'Diagnostic card: ' + PROBLEMS[b.code]) : null));
      app.mirror(['', ''], '#05070b');
      return;
    }
    if (!b.ok && !b.display) {
      el.dataset.mode = 'off';
      beeps(b.beeps);
      show('Screen', h('div', { class: 'nosignal' }, h('h3', null, b.title), h('p', null, b.detail), card ? h('p', { class: 'os-note' }, `Diagnostic card shows ${b.code}. ${PROBLEMS[b.code] || ''}`) : h('p', { class: 'os-note' }, 'A diagnostic card (in Upgrades) would say more.')));
      app.mirror(['NO SIGNAL'], '#05070b', '#8592a8');
      return;
    }
    sfx('beep');
    const s = pc().slots;
    const lines = ['BenchBIOS 4.2   Harbour firmware', `Processor: ${s.cpu ? fullName(s.cpu.id) : 'none'}`, `Memory test: ${stats(pc()).ramGB}GB OK`, ...S.driveReport(pc()).filter((d) => d.connected).map((d) => `Drive: ${d.name} ${d.health === 'Good' ? '' : '(S.M.A.R.T. warning)'}`)];
    const pre = h('pre', { class: 'post', 'aria-live': 'polite' });
    show('Start-up', pre);
    app.mirror(['BenchBIOS', 'starting...'], '#06101f', '#cfe0ff');
    lines.forEach((line, i) => later(220 * i, () => { pre.textContent += line + '\n'; }));
    later(220 * lines.length + 450, () => {
      if (b.ok) { sfx('boot'); desktop(); return; }
      sfx('error');
      el.dataset.mode = 'bios';
      app.mirror([b.title], '#06101f', '#ffd27a');
      show('Start-up', h('pre', { class: 'post' }, lines.join('\n') + `\n\n${b.title.toUpperCase()}\n${b.detail}`), installer());
    });
  }

  function installer() {
    if (!S.canReachSetup(pc())) return null;
    const drives = S.connectedDrives(pc());
    if (!drives.length) return note('Fit a drive and cable it up, then start again.');
    return h('div', { class: 'row' }, drives.map((d) => button(`Install BenchOS on ${part(pc().slots[d].id).name}`, () => progress('Installing BenchOS', 2600, () => {
      const r = S.installOS(pc(), d);
      app.changed(r.ok ? 'BenchOS installed.' : r.reason, r.ok ? 'good' : 'bad');
      post();
    }), { class: 'os-btn' })));
  }

  function progress(label, ms, done) {
    const bar = h('b');
    show(label, h('div', { class: 'os-progress', role: 'progressbar', 'aria-label': label }, bar), note(label + '...'));
    const start = performance.now();
    const length = app.settings.motion ? ms : 60;
    const tick = setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / length);
      bar.style.width = t * 100 + '%';
      if (t >= 1) { clearInterval(tick); done(); }
    }, 40);
    timers.push(tick);
  }

  function desktop() {
    stop();
    view = 'desktop';
    el.dataset.mode = 'os';
    const b = boot(pc());
    if (!b.ok) { post(); return; }
    const virus = b.warnings.some((w) => w.id === 'virus');
    app.mirror(virus ? ['YOU WON!!!', 'claim your cruise'] : ['BenchOS', b.warnings[0] ? '! needs attention' : 'ready'], virus ? '#6b1030' : '#123a63', virus ? '#ffe066' : '#e8f4ff');
    show('BenchOS',
      h('div', { class: 'apps' }, APPS.map(([id, name, what, icon]) => button([h('span', { 'aria-hidden': 'true' }, icon), h('b', null, name), h('small', null, what)], () => open(id), { class: 'app', 'data-app': id }))),
      b.warnings.map((w) => note(w.text, w.id === 'virus' ? 'popup' : 'alert')));
  }

  const opened = {
    sweep() {
      show('Sweep', note('Scans every connected drive.'), button('Scan now', () => progress('Scanning files', 2200, () => {
        const r = S.removeViruses(pc());
        app.changed(r.found ? `Sweep removed ${r.found} threat${r.found > 1 ? 's' : ''}.` : 'No threats found.', 'good');
        show('Sweep', note(r.found ? `Removed ${r.found} threat${r.found > 1 ? 's' : ''}. All clean.` : 'All clean.', 'good'), back());
      }), { class: 'os-btn' }), back());
    },
    framestorm() {
      show('Framestorm', note('A heavy 3D scene. It takes a moment.'), button('Run benchmark', run, { class: 'os-btn', id: 'run-bench' }), back());
      function run() {
        const canvas = h('canvas', { class: 'storm', width: 420, height: 190, 'aria-hidden': 'true' });
        const fps = h('p', { class: 'os-note' });
        show('Framestorm', canvas, fps);
        const g = canvas.getContext('2d');
        const b = recordBench(app.s, app.job);
        const speed = b.ok ? Math.min(1, b.score / 26000) : 0.3;
        let frame = 0;
        const frames = app.settings.motion ? 90 : 2;
        const tick = setInterval(() => {
          frame++;
          const t = frame * (0.02 + speed * 0.06);
          g.fillStyle = '#070b16';
          g.fillRect(0, 0, 420, 190);
          for (let i = 0; i < 90; i++) {
            const a = i * 0.7 + t;
            const r = 20 + ((i * 13 + frame * (2 + speed * 7)) % 190);
            g.fillStyle = `hsl(${(i * 11 + frame * 3) % 360} 90% 60%)`;
            g.fillRect(210 + Math.cos(a) * r * 1.5, 95 + Math.sin(a) * r * 0.6, 2 + r / 40, 2 + r / 40);
          }
          if (!b.ok && frame > 35) for (let i = 0; i < 40; i++) { g.fillStyle = ['#f0f', '#0ff', '#ff0', '#000'][i % 4]; g.fillRect((i * 97 + frame * 31) % 420, (i * 53) % 190, 18, 18); }
          fps.textContent = `${Math.max(1, Math.round((b.fps || 9) + Math.sin(frame / 4) * 3))} frames per second`;
          if (frame >= (b.ok ? frames : Math.min(frames, 55))) { clearInterval(tick); result(b); }
        }, 33);
        timers.push(tick);
      }
      function result(b) {
        app.changed();
        if (!b.ok) { sfx('error'); el.dataset.mode = 'crash'; show('Crash', h('div', { class: 'bsod' }, h('h3', null, ':('), h('p', null, b.reason)), back()); return; }
        sfx('win');
        app.scored(b.score);
        show('Framestorm', h('p', { class: 'score' }, b.score.toLocaleString('en-US')), note(`Graphics ${b.gpuScore.toLocaleString('en-US')}, processor ${b.cpuScore.toLocaleString('en-US')}. CPU ${b.cpu}°C, graphics ${b.gpu}°C.`), button('Run again', () => opened.framestorm(), { class: 'os-btn' }), back());
      }
    },
    torture() {
      show('Torture', note('Runs every part flat out and watches for crashes.'), button('Start stress test', () => {
        const r = stress(pc());
        const idle = temps(pc(), 0);
        const canvas = h('canvas', { class: 'graph', width: 420, height: 150, 'aria-label': 'Temperature graph' });
        const read = h('p', { class: 'os-note' });
        show('Torture', canvas, read);
        const g = canvas.getContext('2d');
        let n = 0;
        const steps = app.settings.motion ? 60 : 3;
        const end = r.cpu ?? temps(pc(), 1).cpu;
        const gend = r.gpu ?? temps(pc(), 1).gpu;
        g.fillStyle = '#0a1020'; g.fillRect(0, 0, 420, 150);
        g.strokeStyle = 'rgba(255,90,90,0.5)'; g.beginPath(); g.moveTo(0, 150 - 100 * 1.25); g.lineTo(420, 150 - 100 * 1.25); g.stroke();
        let last = [idle.cpu, idle.gpu];
        const tick = setInterval(() => {
          n++;
          const k = 1 - Math.exp(-(n / steps) * 4);
          const cur = [idle.cpu + (end - idle.cpu) * k, idle.gpu + (gend - idle.gpu) * k];
          ['#ffb02e', '#31d7ff'].forEach((c, i) => {
            g.strokeStyle = c; g.lineWidth = 2; g.beginPath();
            g.moveTo(((n - 1) / steps) * 420, 150 - last[i] * 1.25); g.lineTo((n / steps) * 420, 150 - cur[i] * 1.25); g.stroke();
          });
          last = cur;
          read.textContent = `CPU ${Math.round(cur[0])}°C   Graphics ${Math.round(cur[1])}°C`;
          if (n >= (r.ok ? steps : Math.ceil(steps * 0.6))) {
            clearInterval(tick);
            if (r.ok) { sfx('win'); show('Torture', canvas, read, note(r.reason, 'good'), back()); }
            else { sfx('error'); el.dataset.mode = 'crash'; show('Crash', h('div', { class: 'bsod' }, h('h3', null, ':('), h('p', null, r.reason)), back()); }
          }
        }, 45);
        timers.push(tick);
      }, { class: 'os-btn', id: 'run-stress' }), back());
    },
    heatmap() {
      const idle = temps(pc(), 0);
      const full = temps(pc(), 1);
      const gauge = (label, now, max) => h('div', { class: 'gauge' }, h('span', null, label), h('div', null, h('b', { style: `width:${Math.min(100, now / 1.1)}%;background:${now > 90 ? '#ff5d5d' : now > 78 ? '#ffb02e' : '#3ddc84'}` })), h('em', null, `${now}° idle, ${max}° loaded`));
      const s = pc().slots;
      const spinning = workingFans(pc());
      const fans = P.FAN_SLOTS.filter((x) => s[x]).length;
      show('HeatMap', gauge('Processor', idle.cpu, full.cpu), s.gpu ? gauge('Graphics', idle.gpu, full.gpu) : null,
        note(`Case fans turning: ${spinning} of ${fans}.` + (fans > spinning ? ' At least one is not spinning.' : ''), fans > spinning ? 'alert' : ''),
        note(`Power draw ${powerDraw(pc())}W of ${part(s.psu.id).watts}W.`), back());
    },
    specsheet() {
      const s = pc().slots;
      const rows = [['Board', s.board], ['Processor', s.cpu], ['Cooler', s.cooler], ...P.RAM_SLOTS.filter((x) => s[x]).map((x) => ['Memory ' + P.RAM_NAMES[x], s[x]]), ['Graphics', s.gpu], ['Power', s.psu]].filter((r) => r[1]);
      const out = h('div');
      show('SpecSheet',
        h('table', null, h('tbody', null, rows.map(([k, it]) => h('tr', null, h('th', null, k), h('td', null, fullName(it.id)))), S.driveReport(pc()).map((d) => h('tr', { class: d.health === 'Good' ? '' : 'alert' }, h('th', null, P.slotName(d.slot)), h('td', null, `${d.name}: ${d.health}${d.boot ? ', starts BenchOS' : ''}${d.data ? ', has their files' : ''}`))))),
        h('div', { class: 'row' }, button('Test memory', () => progress('Testing memory', 2200, () => {
          opened.specsheet();
          const bad = P.RAM_SLOTS.filter((x) => s[x] && s[x].fault);
          screen.append(note(bad.length ? 'Errors found in the stick in slot ' + bad.map((x) => P.RAM_NAMES[x]).join(' and ') + '.' : 'No memory errors.', bad.length ? 'alert' : 'good'));
        }), { class: 'os-btn', id: 'memtest' }),
        button('Test graphics', () => progress('Testing graphics', 1800, () => {
          opened.specsheet();
          const f = s.gpu?.fault;
          screen.append(note(!s.gpu ? 'No graphics card: using the processor.' : f ? 'The graphics card is failing: visible artifacts.' : 'Graphics card is healthy.', f ? 'alert' : 'good'));
        }), { class: 'os-btn' }),
        button('Test power', () => progress('Testing power', 1800, () => {
          opened.specsheet();
          const psu = part(s.psu.id);
          const weak = s.psu.fault === 'weak';
          screen.append(note(weak ? 'The supply voltage sags badly under load. Replace the power supply.' : powerDraw(pc()) > psu.watts * 0.97 ? 'The supply is too small for these parts.' : 'Power is steady.', weak ? 'alert' : 'good'));
        }), { class: 'os-btn' })), out, back());
    },
    tuneup() {
      const c = part(pc().slots.cpu.id);
      const bios = pc().bios;
      const out = h('p', { class: 'os-note', 'aria-live': 'polite' });
      const slider = (label, id, min, max, step, value, unit, apply) => {
        const read = h('output', null, value + unit);
        return h('label', { class: 'tune' }, h('span', null, label), h('input', { type: 'range', id, min, max, step, value: String(value), oninput: (e) => { apply(Number(e.target.value)); read.textContent = e.target.value + unit; app.changed(); out.textContent = summary(); } }), read);
      };
      const summary = () => { const t = temps(pc(), 1); return `Expected at full load: CPU ${t.cpu}°C, ${powerDraw(pc())}W. Run Torture to check it holds.`; };
      out.textContent = summary();
      show('TuneUp',
        c.oc ? [slider('Processor clock', 'oc-clock', c.clock, Math.round((c.clock + 1.4) * 10) / 10, 0.1, bios.clock || c.clock, 'GHz', (v) => S.tune(pc(), { clock: v })), slider('Voltage', 'oc-volt', 1.15, 1.45, 0.05, bios.volt, 'V', (v) => S.tune(pc(), { volt: v }))] : note('This processor is locked. Only K and X chips can be overclocked.'),
        pc().slots.gpu ? slider('Graphics boost', 'oc-gpu', 0, 18, 1, bios.gpu, '%', (v) => S.tune(pc(), { gpu: v })) : null,
        out, button('Reset to stock', () => { Object.assign(pc().bios, { clock: null, volt: 1.2, gpu: 0 }); app.changed(); opened.tuneup(); }, { class: 'os-btn' }), back());
    },
    mirror() {
      const drives = S.connectedDrives(pc());
      if (drives.length < 2) { show('Mirror', note('Fit and cable a second drive to copy to.'), back()); return; }
      const pickDrive = (id, value) => h('select', { id }, drives.map((d) => h('option', { value: d, selected: d === value }, `${P.slotName(d)}: ${part(pc().slots[d].id).name}`)));
      const source = bootDrive(pc()) || drives[0];
      const from = pickDrive('mirror-from', source);
      const to = pickDrive('mirror-to', drives.find((d) => d !== source));
      show('Mirror', note('Copies BenchOS and every file, then starts from the new drive.'), h('label', null, 'From ', from), h('label', null, 'To ', to),
        button('Copy drive', () => {
          const a = from.value;
          const b = to.value;
          progress('Copying files', 3000, () => {
            const r = S.cloneDrive(pc(), a, b);
            app.changed(r.ok ? 'Drive copied.' : r.reason, r.ok ? 'good' : 'bad');
            show('Mirror', note(r.ok ? 'Done. You can now shut down and remove the old drive.' : r.reason, r.ok ? 'good' : 'alert'), back());
          });
        }, { class: 'os-btn', id: 'mirror-go' }), back());
    },
    glow() {
      const lit = stats(pc()).rgbParts;
      show('Glow', note(lit ? `${lit} part${lit > 1 ? 's' : ''} can light up.` : 'Nothing in this PC lights up. Fit some RGB parts.'),
        h('div', { class: 'swatches' }, RGB_COLORS.map((c) => button(c.name, () => { S.setRgb(pc(), c.id); app.changed(); opened.glow(); }, { class: 'swatch' + (pc().rgb === c.id ? ' on' : ''), 'aria-pressed': String(pc().rgb === c.id), style: `--c:${c.id === 'rainbow' ? '#fff' : c.id}`, 'data-color': c.id }))), back());
    },
    bios() {
      const flat = pc().slots.board.battery === 'flat';
      show('BIOS',
        note(pc().clockSet && !flat ? `Clock: day ${app.s.day || 1}, correct.` : 'Clock: 1 January 2003. Wrong.', pc().clockSet && !flat ? '' : 'alert'),
        flat ? note('CMOS battery: flat. Replace the coin cell on the board.', 'alert') : note('CMOS battery: good.'),
        button('Set the clock', () => { const r = S.setClock(pc()); app.changed(r.ok ? 'Clock set.' : r.reason, r.ok ? 'good' : 'bad'); opened.bios(); }, { class: 'os-btn', id: 'set-clock' }),
        note(`Starts from: ${bootDrive(pc()) ? part(pc().slots[bootDrive(pc())].id).name : 'nothing'}`), back());
    }
  };
  function open(id) { stop(); view = id; sfx('click'); el.dataset.mode = 'os'; opened[id](); }

  return {
    start() { el.hidden = false; post(); },
    resume() { el.hidden = false; if (view === 'post') post(); else desktop(); },
    hide() { stop(); el.hidden = true; },
    get visible() { return !el.hidden; }
  };
}
