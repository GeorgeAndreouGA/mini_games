// Strangers can meet in the hub's online games, so everything a player sends is
// checked here before anyone else sees it. Nothing is stored or logged.
'use strict';

// Words are kept rot13 so the source stays readable; `rot` turns them back.
const rot = (w) => w.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 97 + 13) % 26) + 97));

// Matched anywhere, even inside other letters.
const STRONG = ['shpx', 'sevpx', 'ovgpu', 'phag', 'avttre', 'avttn', 'snttbg', 'ergneq', 'jubenzore', 'juber', 'encvfg', 'cbea', 'cravf', 'intvan', 'qvyqb', 'wvmm', 'zbgureshpxre', 'nffubyr', 'uvgyre'].map(rot);
// Matched only as whole words, so "class", "Essex" or "grape" stay fine.
const WHOLE = ['nff', 'frk', 'frkl', 'gvg', 'gvgf', 'phz', 'snt', 'qvpx', 'pbpx', 'fung', 'fuvg', 'cvff', 'fyhg', 'encr', 'anmv', 'xlf', 'obbo', 'obbof', 'ahqr', 'ahqrf', 'onfgneq', 'jnax', 'gjng', 'cevpx', 'znyncnf', 'tnzb'].map(rot);

const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i' };
const unleet = (s) => s.toLowerCase().replace(/[0134578@$!]/g, (c) => LEET[c] || c);
const squash = (s) => s.replace(/(.)\1{2,}/g, '$1$1');

function isRude(word) {
  const plain = squash(unleet(word)).replace(/[^a-z]/g, '');
  if (!plain) return false;
  const tight = plain.replace(/(.)\1+/g, '$1');
  if (STRONG.some((w) => plain.includes(w) || tight.includes(w))) return true;
  return WHOLE.includes(plain) || WHOLE.some((w) => plain === w + 's');
}

/* ── Names ─────────────────────────────────────────────────────────────── */
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,14}[A-Za-z0-9]$/;
// For games that take names in any alphabet (`anyLetters`).
const ANY_NAME_RE = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]{0,14}[\p{L}\p{M}\p{N}]$/u;
// Look-alike letters from these could copy another player's name if mixed.
const ALPHABETS = [/\p{Script=Latin}/u, /\p{Script=Greek}/u, /\p{Script=Cyrillic}/u];
const RESERVED = ['admin', 'administrator', 'moderator', 'mod', 'server', 'system', 'staff', 'official', 'everyone', 'nobody'];

// "Ada", "a_da" and "ADA" are the same person as far as taken names go.
// Accents and the Greek final sigma do not make a different person.
const nameKey = (name) => String(name).normalize('NFKD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/ς/g, 'σ').replace(/[ _-]/g, '');

function checkName(raw, reserved = [], anyLetters = false) {
  let name = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (anyLetters) name = name.normalize('NFKC');
  if (!(anyLetters ? ANY_NAME_RE : NAME_RE).test(name) || /\p{M}{3}/u.test(name)) {
    return { ok: false, message: 'Use 2 to 16 letters, numbers, spaces, - or _.' };
  }
  if (ALPHABETS.filter((alphabet) => alphabet.test(name)).length > 1) {
    return { ok: false, message: 'Please use letters from one alphabet.' };
  }
  const key = nameKey(name);
  if (key.length < 2) return { ok: false, message: 'That name is too short.' };
  if (RESERVED.includes(key) || reserved.includes(key)) return { ok: false, message: 'That name belongs to someone in the game. Try another.' };
  if (isRude(key) || name.split(/[ _-]/).some(isRude)) return { ok: false, message: 'Please pick a friendlier name.' };
  if (/\d{7,}/.test(key)) return { ok: false, message: 'No phone numbers in names, please.' };
  return { ok: true, name, key };
}

/* ── Chat ──────────────────────────────────────────────────────────────── */
const EMAIL = /[^\s@]+\s*(@|\(at\)|\[at\])\s*[^\s@]+\.[a-z]{2,}/gi;
const LINK = /(https?:\/\/\S*|www\.\S+|\b[a-z0-9-]+\s*(\.|\(dot\)|\[dot\]|\sdot\s)\s*(com|net|org|io|gg|gr|co|me|tv|xyz|uk|de|app|dev|ly)\b\S*)/gi;
const PHONE = /(\+?\d[\s().-]{0,2}){7,}\d?/g;

function cleanChat(raw, max = 80) {
  if (typeof raw !== 'string') return '';
  let text = raw
    .normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}]/gu, ' ')
    .replace(/\p{M}{3,}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  text = [...text].slice(0, max).join('');
  if (!text) return '';
  text = text.replace(EMAIL, '[removed]').replace(LINK, '[removed]').replace(PHONE, '[removed]');
  text = text.split(' ').map((w) => (isRude(w) ? '★'.repeat(Math.min([...w].length, 6)) : w)).join(' ');
  // "f u c k" spelled out with spaces.
  text = text.replace(/\b(?:[a-z0-9@$!] ){2,}[a-z0-9@$!]\b/gi, (run) => (isRude(run.replace(/ /g, '')) ? '★★★★' : run));
  return text;
}

/* ── Text a player wrote for others to read (not chat) ─────────────────
   Quiz questions and the like: rude words and addresses go, numbers stay. */
function cleanText(raw, max = 140) {
  if (typeof raw !== 'string') return '';
  let text = raw
    .normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}]/gu, ' ')
    .replace(/\p{M}{3,}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  text = [...text].slice(0, max).join('').trim();
  text = text.replace(EMAIL, '[removed]').replace(LINK, '[removed]');
  return text.split(' ').map((w) => (isRude(w) ? '★'.repeat(Math.min([...w].length, 6)) : w)).join(' ');
}

/* ── Plain data from a client (profile, presence, message body) ────────── */
function cleanData(value, maxBytes) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  let size = 0;
  try { size = Buffer.byteLength(JSON.stringify(value)); } catch (_) { return null; }
  if (size > maxBytes) return null;
  let ok = true;
  const walk = (v, depth) => {
    if (!ok) return null;
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'number') { if (!Number.isFinite(v)) ok = false; return v; }
    if (typeof v === 'string') { if (v.length > 200) ok = false; return v; }
    if (depth >= 4 || typeof v !== 'object') { ok = false; return null; }
    if (Array.isArray(v)) {
      if (v.length > 80) { ok = false; return null; }
      return v.map((x) => walk(x, depth + 1));
    }
    const out = {};
    for (const k of Object.keys(v)) {
      if (k.length > 24 || k === '__proto__' || k === 'constructor' || k === 'prototype') { ok = false; return null; }
      out[k] = walk(v[k], depth + 1);
    }
    return out;
  };
  const out = walk(value, 0);
  return ok ? out : null;
}

/* ── Rate limiting ─────────────────────────────────────────────────────── */
class Bucket {
  constructor(perSecond, burst, now = Date.now()) {
    this.rate = perSecond;
    this.burst = burst;
    this.tokens = burst;
    this.at = now;
  }
  take(now = Date.now()) {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) / 1000) * this.rate);
    this.at = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

module.exports = { checkName, nameKey, cleanChat, cleanText, cleanData, isRude, Bucket };
