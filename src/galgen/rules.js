// Regeln. Der volle Stand mit dem gesuchten Wort bleibt beim Spielleiter, view() gibt jedem nur, was aufgedeckt ist.
import { RuleError } from '../partie.js';
import { normalize, wordsTotal } from './config.js';
import { ABC, isLetter, letters, letterCount, toWord, wordProblem, same, fold, fits, spellings, pickWord } from './wort.js';

export const LOESUNG = 3; // Punkte für das gelöste Wort, sonst bekommt sie, wer es sich ausgedacht hat
const SHOW_MS = 20000; // so lange steht die Auflösung da, wenn nicht alle auf „Weiter“ tippen
const SHOW_BOTS_MS = 5000;
const WORT_ZEIT = 90; // Sekunden zum Ausdenken, wenn es eine Zugzeit gibt

const no = (text) => { throw new RuleError(text); };

// ---------- Ablauf ----------
// phase: wort (einer denkt sich etwas aus) → raten → offen (Auflösung) → wort … → ende. Beim Computerwort entfällt „wort“.
const nextSeat = (s, i) => { do { i = (i + 1) % s.p.length; } while (i === s.von); return i; };
function setWord(s, w, tipp) {
  s.wort = w; s.tipp = tipp; s.schon.push(w);
  s.phase = 'raten';
  s.turn = nextSeat(s, s.erster);
}
function newWord(s, rnd) {
  const at = (s.start + s.nr - 1) % s.p.length;
  Object.assign(s, { wort: null, tipp: '', ri: [], fa: [], fw: [], fehler: 0, last: null, res: null, need: [], ready: [], until: 0, plus: s.p.map(() => 0) });
  if (s.cfg.quelle === 'computer') {
    s.von = null; s.erster = (at + s.p.length - 1) % s.p.length; // nextSeat landet dann auf at
    const x = pickWord(s.cfg.schwere, s.schon, rnd);
    setWord(s, x.w, x.art);
    return;
  }
  s.von = at; s.erster = at; s.phase = 'wort'; s.turn = at;
}
function newGame(s, rnd) {
  s.p.forEach((p) => { p.pkt = 0; });
  s.nr = 1; s.start = rnd.int(s.p.length);
  newWord(s, rnd);
}
const gain = (s, i, n) => { s.p[i].pkt += n; s.plus[i] += n; };
function reveal(s, by) {
  if (by !== null) gain(s, by, LOESUNG); else if (s.von !== null) gain(s, s.von, LOESUNG);
  s.res = { by };
  s.phase = 'offen'; s.turn = null; s.ready = [];
  s.need = s.p.map((_, i) => i).filter((i) => !s.p[i].bot);
  s.until = Date.now() + (s.need.length ? SHOW_MS : SHOW_BOTS_MS);
}
function miss(s, i) {
  s.fehler++;
  if (s.fehler >= s.cfg.fehler) reveal(s, null); else s.turn = nextSeat(s, i);
}
const places = (s) => s.p.map((p) => 1 + s.p.filter((q) => q.pkt > p.pkt).length);

// ---------- Prüfen, auch vor dem Absenden auf dem eigenen Handy. Nutzt nur, was alle sehen. ----------
export const muster = (s) => [...s.wort].map((c) => (!isLetter(c) || s.ri.includes(c) ? c : ''));
// v: Sicht mit wort (Muster), ri, fa, fw. Ergebnis: Grund, warum dieses Wort nicht geraten werden kann, oder null.
export function guessProblem(v, w) {
  if (w === null) return 'Nur Buchstaben, Leerzeichen und Bindestriche';
  if (!letterCount(w)) return 'Schreib erst ein Wort';
  if (v.fw.some((x) => same(x, w))) return 'Dieses Wort war schon falsch';
  const slots = v.wort.filter((c) => c !== ' ' && c !== '-');
  const n = slots.length;
  const forms = spellings(letters(w).join('')).filter((x) => x.length === n);
  if (!forms.length) return `Das Wort hat ${n} Buchstaben, deins hat ${letterCount(w)}`;
  return forms.some((x) => fits(x, slots, [...v.ri, ...v.fa])) ? null : 'Das passt nicht zu den Buchstaben, die schon da sind';
}

const acts = {
  wort(s, i, a, rnd) {
    if (s.phase !== 'wort') no('Es gibt schon ein Wort');
    if (i !== s.turn) no('Du bist nicht dran');
    const w = toWord(a.w); const bad = wordProblem(w);
    if (bad) no(bad);
    if (s.schon.includes(w)) no('Dieses Wort hattet ihr schon');
    if (a.h !== undefined && typeof a.h !== 'string') no('Ungültiger Zug');
    const h = cleanHint(a.h);
    if (tells(h, w)) no('Der Hinweis verrät das Wort');
    setWord(s, w, h);
  },
  b(s, i, a) {
    if (s.phase !== 'raten' || i !== s.turn) no('Du bist nicht dran');
    const { b } = a;
    if (!isLetter(b)) no('Ungültiger Zug');
    if (s.ri.includes(b) || s.fa.includes(b)) no('Dieser Buchstabe war schon dran');
    const n = [...s.wort].filter((c) => c === b).length;
    s.last = { seat: i, b, n };
    if (!n) { s.fa.push(b); miss(s, i); return; }
    s.ri.push(b);
    if (!muster(s).includes('')) { reveal(s, i); return; }
    gain(s, i, 1);
    if (s.cfg.weiter === 'naechster') s.turn = nextSeat(s, i);
  },
  w(s, i, a) {
    if (s.phase !== 'raten' || i !== s.turn) no('Du bist nicht dran');
    const w = toWord(a.w);
    if (w && same(w, s.wort)) { s.last = { seat: i, w: s.wort, n: 1 }; reveal(s, i); return; }
    const bad = guessProblem({ wort: muster(s), ri: s.ri, fa: s.fa, fw: s.fw }, w);
    if (bad) no(bad);
    s.last = { seat: i, w, n: 0 };
    s.fw.push(w);
    miss(s, i);
  },
  weiter(s, i, a, rnd) {
    if (s.phase !== 'offen') no('Jetzt nicht');
    if (i >= 0) {
      if (!s.need.includes(i) || s.ready.includes(i)) no('Gleich geht es weiter');
      s.ready.push(i);
      if (s.ready.length < s.need.length) return;
    }
    if (s.nr >= s.total) { s.phase = 'ende'; places(s).forEach((x, k) => { if (x === 1) s.p[k].siege++; }); return; }
    s.nr++;
    newWord(s, rnd);
  },
  nochmal(s, i, a, rnd) {
    if (s.phase !== 'ende') no('Die Partie läuft noch');
    if (i !== s.host) no('Das macht der Spielleiter');
    newGame(s, rnd);
  },
};
export const HINT_MAX = 30;
// Fremder Text: ohne Steuerzeichen, eine Zeile, begrenzt. Maskiert wird beim Zeichnen.
export const cleanHint = (h) => (typeof h === 'string' ? [...h.replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, HINT_MAX).join('').trim() : '');

// Steht das Wort selbst im Hinweis, auch als Teil eines längeren?
export const tells = (h, w) => h.split(/[^\p{L}-]+/u).map((x) => fold(toWord(x) || '')).some((x) => x === fold(w) || (fold(w).length >= 5 && x.includes(fold(w))));

// ---------- Sicht prüfen, bevor sie gezeichnet wird ----------
const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const list = (a, ok, max) => Array.isArray(a) && a.length <= max && a.every(ok);
const text = (x, max) => typeof x === 'string' && x.length <= max;
const word = (x) => text(x, 40) && x.length > 0 && [...x].every((c) => isLetter(c) || c === ' ' || c === '-');
export function valid(v) {
  if (!v || typeof v !== 'object' || !list(v.p, (p) => p && typeof p.name === 'string' && int(p.pkt, 0, 1e6) && int(p.siege, 0, 1e6), 16) || v.p.length < 2) return false;
  const N = v.p.length;
  const seat = (i) => int(i, 0, N - 1); const seatOr = (i) => i === null || seat(i);
  const l = v.last; const c = v.cfg;
  return ['wort', 'raten', 'offen', 'ende'].includes(v.phase) && seatOr(v.me) && seatOr(v.host) && seatOr(v.turn) && seatOr(v.von)
    && !!c && typeof c === 'object' && int(c.fehler, 1, 20) && int(v.nr, 1, 1e4) && int(v.total, 1, 1e4) && int(v.fehler, 0, c.fehler)
    && list(v.wort, (x) => x === '' || x === ' ' || x === '-' || isLetter(x), 24) && text(v.tipp, 60) && (v.geheim === null || word(v.geheim))
    && list(v.ri, isLetter, ABC.length) && list(v.fa, isLetter, ABC.length) && list(v.fw, word, 20) && list(v.schon, word, 60)
    && (l === null || (l && seat(l.seat) && int(l.n, 0, 24) && (isLetter(l.b) || word(l.w))))
    && list(v.plus, (x) => int(x, 0, 100), N) && v.plus.length === N && list(v.ready, seat, N) && list(v.need, seat, N)
    && (v.phase !== 'raten' || (v.turn !== null && v.wort.length > 0)) && (v.phase !== 'wort' || (v.turn !== null && v.von === v.turn))
    && (v.phase !== 'offen' || (!!v.res && seatOr(v.res.by) && v.wort.length > 0)) && (v.phase !== 'ende' || (list(v.places, (x) => int(x, 1, N), N) && v.places.length === N));
}

// ---------- Für partie.js ----------
// host: Gerät des Spielleiters, nur er startet nach dem Ende neu.
export const rulesFor = (host) => ({
  create({ players, cfg, rnd }) {
    const at = players.findIndex((p) => p.id === host);
    const c = normalize(cfg);
    const s = { cfg: c, host: at < 0 ? null : at, p: players.map((p) => ({ name: String(p.name), bot: !!p.bot, pkt: 0, siege: 0 })), total: wordsTotal(c, players.length), schon: [] };
    newGame(s, rnd);
    return s;
  },
  act(s, seat, a, rnd) {
    if (!Object.prototype.hasOwnProperty.call(acts, a.t) || (seat < 0 && a.t !== 'weiter')) no('Ungültiger Zug');
    acts[a.t](s, seat, a, rnd);
  },
  view(s, seat) {
    const me = seat !== null && s.p[seat] ? seat : null;
    const open = s.phase === 'offen' || s.phase === 'ende';
    const mine = me !== null && me === s.von;
    return {
      me, host: s.host, cfg: s.cfg, phase: s.phase, nr: s.nr, total: s.total, turn: s.turn, von: s.von,
      p: s.p.map((p) => ({ name: p.name, bot: p.bot, pkt: p.pkt, siege: p.siege })),
      // Verdeckte Stellen gehen als '' hinaus. Das ganze Wort bekommt vor der Auflösung nur, wer es sich ausgedacht hat.
      wort: s.wort === null ? [] : open ? [...s.wort] : muster(s),
      geheim: mine && s.phase === 'raten' ? s.wort : null,
      schon: mine && s.phase === 'wort' ? s.schon.slice(-60) : [], // schon gespielte Wörter, alle aufgelöst
      tipp: s.tipp, ri: s.ri, fa: s.fa, fw: s.fw, fehler: s.fehler, last: s.last, plus: s.plus, res: s.res, need: s.need, ready: s.ready,
      places: s.phase === 'ende' ? places(s) : null,
    };
  },
  turn: (s) => (s.turn === null ? [] : [s.turn]),
  over: (s) => s.phase === 'ende',
  auto: (s) => (s.phase === 'offen' ? { ms: Math.max(400, s.until - Date.now()), a: { t: 'weiter' } } : null),
  situation: (s) => [s.nr, s.phase, s.turn, s.ri.length, s.fa.length, s.fw.length],
  clock: (s) => (!s.cfg.zeit ? 0 : s.phase === 'wort' ? WORT_ZEIT : s.phase === 'raten' ? s.cfg.zeit : 0),
  valid,
});
