// Regeln. Der volle Stand liegt nur beim Spielleiter, jeder Platz sieht nur die eigenen Karten.
import { RuleError } from '../partie.js';
import { cardOf, deckFor, drawEvents, eventOf, TRAITS, AGES, KLAU, URKUNDE, TROST } from './karten.js';
import { normalize, humorOf } from './config.js';
import { LOOKS, HAND, VORNAMEN, sum, traitOf, lastTrick, worth, isDefence, hurts, whyNot, options, cleanName, winners, eventNow } from './grund.js';
import { bot } from './bots.js';

const no = (text) => { throw new RuleError(text); };
const handSize = (s) => HAND + (eventNow(s).twist === 'hand' ? 1 : 0);
const say = (s, e) => { s.evs.push({ i: ++s.evn, ...e }); if (s.evs.length > 10) s.evs.shift(); };

function draw(s, seat, rnd) {
  while (s.hands[seat].length < handSize(s)) {
    if (!s.deck.length) { s.deck = rnd.shuffle(s.disc); s.disc = []; }
    if (!s.deck.length) return;
    s.hands[seat].push(s.deck.pop());
  }
}
function waitAll(s) { s.ready = s.bots.slice(); s.step++; }

function startAge(s, rnd) {
  s.disc = [];
  s.deck = deckFor(s.age, humorOf(s.cfg), rnd, eventNow(s).twist !== 'stumm');
  s.hands = s.kids.map(() => []);
  s.kids.forEach((_, i) => draw(s, i, rnd));
  Object.assign(s, { phase: 'alter', round: 1, moves: 0, plays: 1, play: null, award: null });
  waitAll(s);
  say(s, { t: 'alter', a: s.age });
}
function endAge(s) {
  const e = eventNow(s);
  const best = Math.max(...s.kids.map((k) => traitOf(k, e.t)));
  const low = Math.min(...s.kids.map(sum));
  const award = { t: e.t, best, seats: best > 0 ? s.kids.flatMap((k, i) => (traitOf(k, e.t) === best ? [i] : [])) : [], trost: e.twist === 'trost' ? s.kids.flatMap((k, i) => (sum(k) === low ? [i] : [])) : [] };
  // Urkunde: [Alter, Eigenschaft, Punkte]. Trostpunkte stehen mit '-' dabei.
  for (const i of award.seats) s.kids[i].urk.push([s.age, e.t, URKUNDE]);
  for (const i of award.trost) s.kids[i].urk.push([s.age, '-', TROST]);
  Object.assign(s, { phase: 'urkunde', award, play: null });
  waitAll(s);
  say(s, { t: 'urkunde', seats: award.seats });
}
function endTurn(s) {
  s.moves++;
  s.plays = 1;
  if (s.moves >= s.n) {
    s.moves = 0; s.round++;
    s.start = (s.start + 1) % s.n; // Jede Runde fängt der Nächste an.
    if (s.round > s.cfg.rounds) { s.round = s.cfg.rounds; endAge(s); return; }
  }
  s.turn = (s.start + s.moves) % s.n;
  s.phase = 'zug';
}

function add(s, seat, c, v, by) {
  const k = s.kids[seat];
  k.v[TRAITS.indexOf(cardOf(c).t)] += v;
  k.hist.push([c, v, by, s.age, 0]);
  s.play.d[seat] += v;
}
// Die Karte wirkt. from: von wem sie jetzt kommt, to: wen sie trifft (nach „Selber!“ vertauscht).
function resolve(s) {
  const p = s.play; const c = cardOf(p.c); const { from, to } = p;
  p.out = 'ok';
  if (c.kind === 'streich' || c.kind === 'brav') add(s, to, p.c, worth(c, eventNow(s)), from);
  else if (c.kind === 'klau') { add(s, to, p.c, -KLAU, from); add(s, from, p.c, KLAU, from); }
  else if (c.kind === 'frei') s.plays += 2;
  else {
    const x = lastTrick(s.kids[to]);
    if (!x) p.out = 'leer';
    else {
      p.old = x[0];
      if (c.kind === 'mit') add(s, from, x[0], x[1], from);
      else { x[4] = 1; s.kids[to].v[TRAITS.indexOf(cardOf(x[0]).t)] -= x[1]; p.d[to] -= x[1]; }
    }
  }
  show(s);
}
function show(s) { s.phase = 'zeigen'; s.step++; say(s, { t: 'karte', kind: cardOf(s.play.c).kind, by: s.play.by, to: s.play.to, out: s.play.out, d: s.play.d.slice() }); }
function take(s, seat, id) {
  const i = typeof id === 'string' ? s.hands[seat].indexOf(id) : -1;
  if (i < 0) no('Diese Karte hast du nicht');
  s.disc.push(s.hands[seat].splice(i, 1)[0]);
}

export const rules = {
  create({ players, cfg, rnd }) {
    const n = players.length;
    const looks = rnd.shuffle(Array.from({ length: LOOKS }, (_, i) => i));
    const names = rnd.shuffle(VORNAMEN);
    const c = normalize(cfg);
    const s = {
      n, cfg: c, phase: 'taufe', age: 0, round: 1, start: rnd.int(n), turn: 0, moves: 0, plays: 1, step: 1,
      bots: players.map((p) => !!p.bot), ready: players.map((p) => !!p.bot),
      kids: players.map((_, i) => ({ name: names[i], look: looks[i], v: [0, 0, 0, 0], urk: [], hist: [] })),
      hands: players.map(() => []), deck: [], disc: [], events: drawEvents(humorOf(c), rnd), play: null, award: null, evs: [], evn: 0,
    };
    if (c.pick === 'zufall') startAge(s, rnd);
    return s;
  },

  act(s, seat, a, rnd) {
    if (a.t === 'weiter') {
      if (seat !== -1) no('Das geht nicht');
      if (s.phase === 'zeigen') {
        s.play = null; s.step++;
        const again = s.plays > 0 && options(s.kids, s.turn, s.hands[s.turn]).length > 0;
        if (again) s.phase = 'zug'; else endTurn(s);
        // Erst nach der ganzen Aktion wird nachgezogen, beim Zusatzzug erst am Ende.
        if (s.phase !== 'urkunde') s.hands.forEach((_, i) => { if (!again || i !== s.turn) draw(s, i, rnd); });
      } else if (s.phase === 'alter') { s.phase = 'zug'; s.turn = s.start; s.step++; } else if (s.phase === 'urkunde') nextAge(s, rnd);
      else no('Das geht nicht');
      return;
    }
    if (!Number.isInteger(seat) || seat < 0 || seat >= s.n) no('Das geht nicht');
    if (a.t === 'los') {
      if (!['taufe', 'alter', 'urkunde'].includes(s.phase)) no('Es läuft schon');
      if (s.phase === 'taufe' && !s.ready[seat]) baptise(s, seat, a);
      s.ready[seat] = true;
      if (!s.ready.every(Boolean)) return;
      if (s.phase === 'taufe') startAge(s, rnd); else rules.act(s, -1, { t: 'weiter' }, rnd);
      return;
    }
    if (s.phase === 'abwehr') {
      const p = s.play;
      if (seat !== p.to) no('Hier darf sich nur das getroffene Kind wehren');
      if (a.t === 'gut') { resolve(s); return; }
      if (a.t !== 'nein') no('Unbekannter Zug');
      if (!isDefence(a.c)) no('Damit kannst du dich nicht wehren');
      take(s, seat, a.c);
      p.chain.push([seat, a.c]);
      if (cardOf(a.c).kind === 'noe') { p.out = 'noe'; show(s); return; }
      [p.from, p.to] = [p.to, p.from];
      s.step++;
      say(s, { t: 'selber', by: seat });
      return;
    }
    if (s.phase !== 'zug') no('Warte kurz');
    if (seat !== s.turn) no('Du bist nicht dran');
    if (a.t === 'neu') {
      s.disc.push(...s.hands[seat]); s.hands[seat] = [];
      s.step++;
      say(s, { t: 'neu', by: seat });
      s.plays = 0;
      draw(s, seat, rnd);
      endTurn(s);
      return;
    }
    if (a.t !== 'spiel') no('Unbekannter Zug');
    if (typeof a.c !== 'string' || !s.hands[seat].includes(a.c)) no('Diese Karte hast du nicht');
    const why = whyNot(s.kids, seat, a.c, a.to);
    if (why) no(why);
    const kind = cardOf(a.c).kind;
    const to = kind === 'frei' ? seat : a.to;
    take(s, seat, a.c);
    s.plays--;
    s.play = { c: a.c, by: seat, from: seat, to, chain: [], out: null, d: s.kids.map(() => 0), old: null };
    if (hurts(kind) && to !== seat && eventNow(s).twist !== 'stumm') { s.phase = 'abwehr'; s.step++; say(s, { t: 'angriff', by: seat, to }); return; }
    resolve(s);
  },

  view(s, seat) {
    const mine = seat !== null && seat >= 0;
    return {
      n: s.n, me: mine ? seat : null, cfg: s.cfg, phase: s.phase, age: s.age, round: s.round, turn: s.turn, plays: s.plays, step: s.step,
      kids: s.kids, ready: s.ready, counts: s.hands.map((h) => h.length), hand: mine ? s.hands[seat] : [],
      event: s.phase === 'taufe' ? null : s.events[s.age], play: s.play, award: s.award, evs: s.evs,
      win: s.phase === 'aus' ? winners(s.kids) : null,
    };
  },
  turn(s) {
    if (s.phase === 'zug') return [s.turn];
    if (s.phase === 'abwehr') return [s.play.to];
    if (['taufe', 'alter', 'urkunde'].includes(s.phase)) return s.ready.flatMap((x, i) => (x ? [] : [i]));
    return [];
  },
  over: (s) => s.phase === 'aus',
  bot,
  safe: (v) => ({ t: v.phase === 'zug' ? 'neu' : v.phase === 'abwehr' ? 'gut' : 'los' }),
  auto(s) {
    // Lange genug, um den Spruch auf der Karte zu lesen. Nach der Abwehr kennen ihn schon alle.
    if (s.phase === 'zeigen') return { ms: s.play.chain.length ? 2600 : hurts(cardOf(s.play.c).kind) && eventNow(s).twist !== 'stumm' ? 1500 : 2800, a: { t: 'weiter' } };
    if (s.phase === 'alter' || s.phase === 'urkunde') return { ms: 20000, a: { t: 'weiter' } };
    return null;
  },
  situation: (s) => [s.phase, s.step],
  // Die Bedenkzeit hängt nie von den Karten ab, sonst verriete sie, wer eine Abwehrkarte hat.
  think: (s, seat, rnd) => (s.phase === 'abwehr' ? 1700 + rnd.int(1100) : s.phase === 'zug' ? 1000 + rnd.int(900) : 400),
  clock: (s) => (s.phase === 'taufe' ? 90 : s.phase === 'abwehr' ? Math.min(s.cfg.timer || 25, 25) : s.phase === 'zug' ? s.cfg.timer : 0),
  valid: (v) => Array.isArray(v.kids) && v.kids.length === v.n && v.kids.every((k) => k && typeof k.name === 'string' && Array.isArray(k.v) && Array.isArray(k.urk) && Array.isArray(k.hist) && k.hist.every((x) => cardOf(x[0])))
    && Array.isArray(v.hand) && v.hand.every((c) => !!cardOf(c)) && (v.event === null || !!eventOf(v.event)) && (!v.play || !!cardOf(v.play.c)),
};

function nextAge(s, rnd) {
  if (s.age + 1 < AGES.length) { s.age++; startAge(s, rnd); return; }
  s.phase = 'aus'; s.step++;
  say(s, { t: 'aus' });
}
// Name und Gesicht aussuchen. Ohne Angaben bleibt der Vorschlag.
function baptise(s, seat, a) {
  const k = s.kids[seat];
  if (a.name !== undefined) k.name = cleanName(a.name) || no('Dein Kind braucht einen Namen');
  if (a.look === undefined || a.look === k.look) return;
  if (!Number.isInteger(a.look) || a.look < 0 || a.look >= LOOKS) no('Dieses Gesicht gibt es nicht');
  const other = s.kids.findIndex((x) => x.look === a.look);
  if (other >= 0 && s.ready[other]) no(`So sieht schon ${s.kids[other].name} aus`);
  if (other >= 0) s.kids[other].look = k.look; // Der andere hat sich noch nicht entschieden und bekommt den Vorschlag.
  k.look = a.look;
}
