// Spielregeln ohne Netz und ohne Anzeige (siehe docs/spiele-schnittstelle.md, Abschnitt „Partie“).
// Fremde Karten und die geheimen Parteien stehen nur im vollen Stand s. view() gibt einem Platz seine Karten und von den
// Parteien nur, was er am Tisch selbst wissen kann (who.js). Ablehnungen, Zeiten und Ereignisse verraten nichts Geheimes.
import { RuleError } from '../partie.js';
import { normalize } from './config.js';
import { makeDeck, isCard, isRe, isFox, base, isTrump, trumpSuit, bestOf, legal, sortCards, augenOf, SOLOS } from './cards.js';
import { levelsFor, judge, share } from './score.js';
import { knownParties } from './who.js';
import { decide, safeMove } from './bots.js';

const SHOW = 1700; const SHOW_END = 45000;
const fail = (t) => { throw new RuleError(t); };
const say = (s, e) => { s.evs.push({ i: ++s.evn, ...e }); if (s.evs.length > 14) s.evs.shift(); };
const opt = (s) => ({ pigs: s.pig !== null, second: s.cfg.second });
const partyOf = (s, seat) => (s.re.includes(seat) ? 're' : 'ko');
const after = (s, seat, k = 1) => s.play[(s.play.indexOf(seat) + k) % 4];

// ---------- Geben ----------
// Es spielen die vier Plätze nach dem Geber. Sitzen mehr am Tisch, setzen Geber und die davor aus.
function deal(s, rnd) {
  const each = (f) => Array.from({ length: s.n }, f);
  Object.assign(s, {
    deal: s.deal + 1, phase: 'melden', play: [1, 2, 3, 4].map((k) => (s.dealer + k) % s.n), hands: each(() => []), pick: {},
    kind: 'normal', mode: 'n', solo: null, bride: null, re: [], clear: 0, pig: null, pigOn: false, armut: null,
    ann: { re: -1, ko: -1 }, late: { re: false, ko: false }, calls: [], trick: [], log: [], queens: [], turn: null, result: null,
    ready: each(() => false),
  });
  s.evs = []; // Ereignisse nennen gelegte Karten, die gehören nur zu ihrem Spiel.
  s.size = s.cfg.nines ? 12 : 10;
  rnd.shuffle(makeDeck(s.cfg.nines)).forEach((c, i) => s.hands[s.play[i % 4]].push(c));
  for (const i of s.play) s.hands[i] = sortCards(s.hands[i], 'n');
  say(s, { t: 'neu' });
}
function nextGame(s, rnd) {
  s.dealer = (s.dealer + 1) % s.n; s.round++;
  deal(s, rnd);
}

// ---------- Vorbehalte ----------
const trumps = (hand) => hand.filter((c) => isTrump(c, 'n')).length;
export const mayMarry = (hand) => hand.filter(isRe).length === 2;
export const mayBePoor = (hand, cfg) => cfg.armut && trumps(hand) <= 3;

function melde(s, seat, a) {
  if (!s.play.includes(seat) || s.pick[seat]) fail('Du hast schon gewählt');
  const { w } = a;
  if (w === 'solo') { if (!s.cfg.solos || !SOLOS.includes(a.m)) fail('Dieses Solo gibt es nicht'); }
  else if (w === 'hochzeit') { if (!mayMarry(s.hands[seat])) fail('Dafür brauchst du beide Kreuz-Damen'); }
  else if (w === 'armut') { if (!mayBePoor(s.hands[seat], s.cfg)) fail('Dafür hast du zu viele Trümpfe'); }
  else if (w !== 'gesund') fail('Unbekannte Meldung');
  s.pick[seat] = w === 'solo' ? { w, m: a.m } : { w };
  if (s.play.every((i) => s.pick[i])) settlePicks(s);
}
// Solo geht vor Armut, Armut vor Hochzeit. Bei gleichem Rang zählt, wer zuerst herauskommt.
function settlePicks(s) {
  const first = (w) => s.play.find((i) => s.pick[i].w === w);
  const solo = first('solo'); const poor = first('armut'); const bride = first('hochzeit');
  if (solo !== undefined) {
    Object.assign(s, { kind: 'solo', solo, mode: s.pick[solo].m, re: [solo] });
    say(s, { t: 'solo', seat: solo, m: s.mode });
  } else if (poor !== undefined) {
    const gives = s.hands[poor].filter((c) => isTrump(c, 'n'));
    s.hands[poor] = s.hands[poor].filter((c) => !gives.includes(c));
    Object.assign(s, { kind: 'armut', phase: 'armut', armut: { from: poor, k: gives.length, gives, taker: null, back: null }, turn: after(s, poor) });
    say(s, { t: 'armut', seat: poor, k: gives.length });
    return;
  } else if (bride !== undefined) {
    Object.assign(s, { kind: 'hochzeit', bride, re: [bride] });
    say(s, { t: 'hochzeit', seat: bride });
  } else {
    s.re = s.play.filter((i) => s.hands[i].some(isRe));
    if (s.re.length === 1) [s.solo] = s.re; // stilles Solo: weiß nur, wer es spielt
  }
  begin(s);
}
function begin(s) {
  s.phase = 'spiel'; [s.turn] = s.play;
  if (s.cfg.pigs && trumpSuit(s.mode) === 'r') { const i = s.play.find((x) => s.hands[x].filter(isFox).length === 2); s.pig = i === undefined ? null : i; }
  for (const i of s.play) s.hands[i] = sortCards(s.hands[i], s.mode, s.pig === i);
}

// ---------- Armut ----------
function answer(s, seat, yes, rnd) {
  const x = s.armut;
  if (yes) {
    x.taker = seat; s.re = [x.from, seat];
    s.hands[seat] = sortCards([...s.hands[seat], ...x.gives], 'n');
    say(s, { t: 'nimmt', seat, k: x.k });
    s.phase = 'geben'; s.turn = seat;
    if (!x.k) { x.back = 0; begin(s); }
    return;
  }
  say(s, { t: 'nimmtnicht', seat });
  const next = after(s, seat);
  if (next !== x.from) { s.turn = next; return; }
  deal(s, rnd); // Keiner will: neu geben, derselbe Geber
  say(s, { t: 'niemand', seat: x.from });
}
function giveBack(s, seat, cards) {
  const x = s.armut;
  if (!Array.isArray(cards) || cards.length !== x.k || new Set(cards).size !== x.k || !cards.every((c) => isCard(c) && s.hands[seat].includes(c))) fail(`Gib ${x.k === 1 ? 'eine Karte' : x.k + ' Karten'} zurück`);
  s.hands[seat] = s.hands[seat].filter((c) => !cards.includes(c));
  s.hands[x.from] = [...s.hands[x.from], ...cards];
  x.back = trumps(cards); x.gave = cards.slice();
  say(s, { t: 'zurueck', seat, k: x.k, tr: x.back });
  begin(s);
}

// ---------- Ansagen ----------
const open = (s) => s.kind === 'hochzeit' && s.re.length === 1 && !s.clear; // Partner noch nicht gefunden
export function levels(s, seat) {
  if (!['spiel', 'stich'].includes(s.phase) || !s.play.includes(seat) || open(s)) return [];
  const p = partyOf(s, seat); const o = p === 're' ? 'ko' : 're';
  return levelsFor({ cards: s.hands[seat].length, size: s.size, shift: Math.max(0, s.clear - 1), own: s.ann[p], opp: s.ann[o], late: s.late[p] });
}
function announce(s, seat, a) {
  if (a.r !== s.round || !['spiel', 'stich'].includes(s.phase)) fail('Dafür ist es zu spät');
  if (!s.play.includes(seat)) fail('Du spielst gerade nicht mit');
  if (open(s)) fail('Erst muss sich zeigen, wer mit wem spielt');
  if (!levels(s, seat).includes(a.l)) fail('Dafür ist es zu spät');
  const p = partyOf(s, seat);
  if (s.ann[p] < 0 && s.hands[seat].length < s.size - 1 - Math.max(0, s.clear - 1)) s.late[p] = true;
  const from = s.ann[p];
  s.ann[p] = a.l;
  s.calls.push({ seat, p, l: a.l, from });
  say(s, { t: 'ansage', seat, p, l: a.l });
}

// ---------- Stiche ----------
function lay(s, seat, c) {
  if (seat !== s.turn) fail('Du bist nicht dran');
  if (!isCard(c) || !s.hands[seat].includes(c)) fail('Diese Karte hast du nicht');
  if (!legal(s.hands[seat], s.trick.map((x) => x.c), s.mode).includes(c)) fail(isTrump(s.trick[0].c, s.mode) ? 'Du musst Trumpf bedienen' : 'Du musst die Farbe bedienen');
  s.hands[seat] = s.hands[seat].filter((x) => x !== c);
  s.trick.push({ seat, c });
  if (isRe(c)) s.queens.push(seat);
  say(s, { t: 'leg', seat, c });
  if (s.pig === seat && !s.pigOn && isFox(c)) { s.pigOn = true; say(s, { t: 'schwein', seat }); }
  if (s.trick.length < 4) { s.turn = after(s, seat); return; }
  s.phase = 'stich'; s.turn = null;
  const cards = s.trick.map((x) => x.c);
  const win = s.trick[bestOf(cards, s.mode, opt(s))].seat;
  s.log.push({ cards: s.trick, win });
  // Wer mit wem spielt, bleibt hier offen: Gemeldet wird nur, wessen Fuchs an wen geht.
  if (s.pig === null && trumpSuit(s.mode) === 'r' && s.kind !== 'solo' && s.cfg.fuchs) for (const x of s.trick) if (isFox(x.c) && x.seat !== win) say(s, { t: 'fuchs', seat: x.seat, to: win });
  if (s.cfg.doko && s.kind !== 'solo' && augenOf(cards) >= 40) say(s, { t: 'doko', seat: win, k: augenOf(cards) });
}
function collect(s, rnd) {
  const { win } = s.log[s.log.length - 1];
  s.trick = []; s.phase = 'spiel'; s.turn = win;
  if (open(s)) {
    if (win !== s.bride) { s.re.push(win); s.clear = s.log.length; say(s, { t: 'partner', seat: win, to: s.bride }); }
    else if (s.log.length === 3) { s.clear = 3; s.solo = s.bride; say(s, { t: 'allein', seat: s.bride }); }
  }
  if (s.log.length === s.size) finish(s, rnd);
}

// ---------- Abrechnung ----------
export function sums(s) {
  const augen = Array(s.n).fill(0); const tricks = Array(s.n).fill(0);
  for (const t of s.log) { augen[t.win] += augenOf(t.cards.map((x) => x.c)); tricks[t.win]++; }
  return { augen, tricks };
}
export function specials(s) {
  const out = []; if (s.solo !== null) return out;
  s.log.forEach((t, i) => {
    const p = partyOf(s, t.win); const cards = t.cards.map((x) => x.c);
    if (s.cfg.fuchs && s.pig === null) for (const x of t.cards) if (isFox(x.c) && partyOf(s, x.seat) !== p) out.push({ p, k: 'fuchs', seat: x.seat, to: t.win });
    if (s.cfg.doko && augenOf(cards) >= 40) out.push({ p, k: 'doko', to: t.win });
    if (s.cfg.karlchen && i === s.size - 1 && base(cards[t.cards.findIndex((x) => x.seat === t.win)]) === 'kB') out.push({ p, k: 'karlchen', to: t.win });
  });
  return out;
}
function finish(s) {
  const { augen, tricks } = sums(s); const solo = s.solo !== null;
  const by = (list) => { const x = { re: 0, ko: 0 }; for (const i of s.play) x[partyOf(s, i)] += list[i]; return x; };
  const r = judge({ augen: by(augen), tricks: by(tricks), ann: s.ann, solo, old: s.kind !== 'armut', special: specials(s) });
  const factor = s.bock > 0 ? 2 : 1;
  if (s.bock > 0) s.bock--;
  const gain = Array.from({ length: s.n }, (_, i) => (s.play.includes(i) ? share(r.value, s.re.includes(i), solo) * factor : 0));
  s.points = s.points.map((x, i) => x + gain[i]);
  // Bockrunde: 120 zu 120, verlorenes Solo oder ein angesagtes Re oder Kontra, das verloren geht.
  const total = by(augen);
  const lost = r.win === null ? null : r.win === 're' ? 'ko' : 're';
  const why = !s.cfg.bock ? null : total.re === 120 ? 'gleich' : solo && lost === 're' ? 'solo' : lost && s.ann[lost] >= 0 ? 'ansage' : null;
  if (why) s.bock = 4;
  s.result = { ...r, augen: total, tricks: by(tricks), re: s.re.slice(), solo: s.solo, silent: solo && s.kind === 'normal', factor, gain, bock: why };
  s.phase = s.cfg.rounds && s.round >= s.cfg.rounds ? 'aus' : 'ende';
  s.turn = null;
  say(s, { t: 'ende', win: r.win });
}

// ---------- Anschluss an die Spielleitung ----------
export const rules = {
  create({ players, cfg, rnd }) {
    const n = players.length;
    // Zu viert entscheidet das Los, wer herauskommt. Sonst fangen die ersten vier Plätze an.
    const s = { cfg: normalize(cfg), n, bots: players.map((p) => !!p.bot), dealer: n === 4 ? rnd.int(4) : n - 1, round: 1, deal: 0, points: players.map(() => 0), bock: 0, evs: [], evn: 0 };
    deal(s, rnd);
    return s;
  },

  act(s, seat, a, rnd) {
    if (seat === -1) {
      if (a.t !== 'weiter') fail('Unbekannter Zug');
      if (s.phase === 'stich') collect(s, rnd); else if (s.phase === 'ende') nextGame(s, rnd); else fail('Gerade nicht');
      return;
    }
    switch (a.t) {
      case 'bereit':
        if (s.phase !== 'ende' || a.r !== s.round || !s.play.includes(seat) || s.ready[seat]) fail('Es geht schon weiter');
        s.ready[seat] = true;
        if (s.play.every((i) => s.ready[i] || s.bots[i])) nextGame(s, rnd);
        return;
      case 'ansage': announce(s, seat, a); return;
      case 'melde': if (s.phase !== 'melden') fail('Das geht gerade nicht'); melde(s, seat, a); return;
      case 'nimm': if (s.phase !== 'armut' || seat !== s.turn) fail('Das geht gerade nicht'); answer(s, seat, a.ja === true, rnd); return;
      case 'gib': if (s.phase !== 'geben' || seat !== s.turn) fail('Das geht gerade nicht'); giveBack(s, seat, a.cards); return;
      case 'leg': if (s.phase !== 'spiel') fail('Warte kurz'); lay(s, seat, a.c); return;
      default: fail('Unbekannter Zug');
    }
  },

  view(s, seat) {
    const mine = seat !== null && s.play.includes(seat); const hand = mine ? s.hands[seat] : [];
    const end = s.phase === 'ende' || s.phase === 'aus'; const { augen, tricks } = sums(s); const x = s.armut;
    return {
      me: seat, mine, cfg: s.cfg, n: s.n, size: s.size, round: s.round, deal: s.deal, phase: s.phase, play: s.play, dealer: s.dealer, turn: s.turn,
      hand, counts: s.hands.map((h) => h.length), trick: s.trick, win: s.phase === 'stich' ? s.log[s.log.length - 1].win : null,
      log: s.log, augen, tricks, kind: s.kind, mode: s.mode,
      // Ein stilles Solo steht nur bei dem, der es spielt, bis es jeder sehen kann.
      solo: s.kind === 'normal' && s.solo !== seat && s.queens.length < 2 && !end ? null : s.solo,
      bride: s.bride, clear: s.clear, open: open(s), party: s.phase === 'melden' ? Array(s.n).fill(null) : end ? s.points.map((_, i) => (s.play.includes(i) ? partyOf(s, i) : null)) : knownParties(s, mine ? seat : null),
      picked: s.play.filter((i) => s.pick[i]), choice: mine ? s.pick[seat] || null : null,
      armut: x && { from: x.from, k: x.k, taker: x.taker, back: x.back, ...(mine && seat === x.from ? { gives: x.gives } : {}), ...(mine && seat === x.taker ? { gives: x.gives, gave: x.gave } : {}) },
      calls: s.calls, queens: s.queens, ann: s.ann, can: mine ? levels(s, seat) : [], legal: mine && s.phase === 'spiel' && s.turn === seat ? legal(hand, s.trick.map((t) => t.c), s.mode) : null,
      pigs: s.pigOn || (mine && s.pig === seat), pig: s.pigOn ? s.pig : null,
      points: s.points, bock: s.bock, ready: s.ready, result: s.result, evs: s.evs,
    };
  },
  turn(s) {
    if (s.phase === 'melden') return s.play.filter((i) => !s.pick[i]);
    return s.turn === null || !['spiel', 'armut', 'geben'].includes(s.phase) ? [] : [s.turn];
  },
  over: (s) => s.phase === 'aus',
  auto: (s) => (s.phase === 'stich' ? { ms: SHOW, a: { t: 'weiter' } } : s.phase === 'ende' ? { ms: SHOW_END, a: { t: 'weiter' } } : null),
  // Beide nennen ihr Spiel (r) und dürfen deshalb auch zu einem älteren Stand und außer der Reihe kommen.
  free: (a) => a.t === 'bereit' || a.t === 'ansage',
  situation: (s) => [s.deal, s.phase, s.turn, s.log.length, s.trick.length],
  // Bedenkzeiten hängen nie von den Karten oder Parteien ab.
  think: (s, seat, rnd) => (s.phase === 'melden' ? 150 : 350) + rnd.int(650),
  clock: (s) => (s.phase === 'stich' || s.phase === 'ende' ? 0 : s.cfg.timer),
  bot: (v, lvl, rnd, o) => decide(v, lvl, rnd, o),
  safe: (v) => safeMove(v),
};
