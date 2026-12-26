// Tiny DOM helpers. Text always goes in as text, never as HTML.

export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export function fill(el, ...children) { el.replaceChildren(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false)); return el; }
export const button = (label, onclick, attrs = {}) => h('button', { type: 'button', ...attrs, onclick }, label);
export const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
export const stars = (n) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));

export function avatar(from) {
  const initials = from.name.split(/\s+/).filter(Boolean).slice(-2).map((x) => x[0]).join('');
  return h('span', { class: 'avatar', style: `--hue:${from.hue}`, 'aria-hidden': 'true' }, initials);
}

export function toast(text, kind = '') {
  const box = $('#toasts');
  const el = h('p', { class: 'toast ' + kind }, text);
  box.append(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), 3800);
}
