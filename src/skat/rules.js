// Regeln und Ablauf. Der volle Stand liegt nur beim Spielleiter (siehe src/partie.js), view() gibt jedem Platz nur das,
// was er am echten Tisch auch sehen dürfte.
import { RuleError } from '../partie.js';
import { normalize } from './config.js';
import { ARTEN, DECK, erlaubt, sieger, sortiert, summe } from './spiel.js';
import { decide } from './bots.js';
import { REIZ, abrechnen, nullWert, ramsch, verteilen } from './wertung.js';

const fail = (t) => { throw new RuleError(t); };
const add = (a, k, x) => { a[k] += x; };

// Wer spielt: die drei Plätze links vom Geber. Zu dritt gibt Hinterhand.
export const spieler = (n, dealer) => [1, 2, 3].map((k) => (dealer + k) % n);

function geben(s, rnd) {
  s.game++; s.dealer = (s.dealer + 1) % s.n; s.act = spieler(s.n, s.dealer);
  const deck = rnd.shuffle(DECK);
  s.hands = Array(s.n).fill(null);
  s.act.forEach((i, k) => { s.hands[i] = deck.slice(k * 10, k * 10 + 10); });
  Object.assign(s, {
    skat: deck.slice(30), phase: 'reizen', solo: null, sp: null, weg: null, start: null, trick: [], last: null, hist: [], res: null,
    won: Array(s.n).fill(0), pts: Array(s.n).fill(0), kontra: 0, reOffen: false, ready: Array(s.n).fill(false), doppelt: s.bock > 0,
    // say reizt, hear hält oder passt. stufe 0: Mittelhand gegen Vorhand, 1: Hinterhand gegen den Sieger, 2: nur noch Vorhand
    reiz: { w: 0, say: s.act[1], hear: s.act[0], am: 'say', stufe: 0, last: Array(s.n).fill(null) },
  });
  s.turn = s.act[1]; s.k++;
}

function passe(s, seat) {
  const r = s.reiz; r.last[seat] = 'passe';
  if (r.stufe === 2) { alle(s); return; }
  const rest = seat === r.say ? r.hear : r.say;
  if (r.stufe === 0) { Object.assign(r, { say: s.act[2], hear: rest, am: 'say', stufe: 1 }); s.turn = r.say; return; }
  if (r.w) { gewinnt(s, rest); return; }
  Object.assign(r, { say: rest, hear: null, am: 'say', stufe: 2 }); s.turn = rest;
}
function gewinnt(s, seat) { s.solo = seat; s.phase = 'skat'; s.turn = seat; }
function alle(s) {
  if (!s.cfg.ramsch) { s.res = { art: 'passe', punkte: Array(s.n).fill(0) }; s.phase = 'ende'; s.turn = -1; return; }
  s.sp = { art: 'ramsch' }; los(s);
}
function los(s) { s.phase = 'stiche'; s.lead = s.act[0]; s.turn = s.lead; s.start = s.hands.map((h) => h && h.slice()); }

function ansage(s, a) {
  const hand = s.phase === 'skat'; const cards = s.hands[s.solo];
  if (!ARTEN.includes(a.art)) fail('Dieses Spiel gibt es nicht');
  const sp = { art: a.art, hand, ouvert: a.ouvert === true, schneider: a.schneider === true, schwarz: a.schwarz === true };
  if (a.art === 'null') {
    sp.schneider = false; sp.schwarz = false;
    if (nullWert(hand, sp.ouvert) < s.reiz.w) fail(`Null zählt nur ${nullWert(hand, sp.ouvert)}, du hast ${s.reiz.w} gereizt`);
  } else {
    if (!hand && (sp.ouvert || sp.schneider || sp.schwarz)) fail('Das geht nur, wenn du den Skat liegen lässt');
    if (sp.ouvert) sp.schwarz = true;
    if (sp.schwarz) sp.schneider = true;
  }
  if (!hand) {
    const w = a.weg;
    if (!Array.isArray(w) || w.length !== 2 || w[0] === w[1] || !w.every((c) => cards.includes(c))) fail('Drücke genau zwei Karten');
    s.skat = w.slice(); s.hands[s.solo] = cards.filter((c) => !w.includes(c)); s.weg = true;
  }
  s.sp = sp; los(s);
}

const gegner = (s) => s.act.filter((i) => i !== s.solo);
export const darfKontra = (s, i) => s.cfg.kontra && s.phase === 'stiche' && s.solo !== null && s.kontra === 0 && gegner(s).includes(i) && s.hands[i].length === 10;
export const darfRe = (s, i) => s.phase === 'stiche' && s.kontra === 1 && s.reOffen && i === s.solo;

function legen(s, seat, c) {
  const hand = s.hands[seat];
  if (typeof c !== 'string' || !hand.includes(c)) fail('Diese Karte hast du nicht');
  if (!erlaubt(hand, s.trick[0] && s.trick[0][1], s.sp.art).includes(c)) fail('Du musst bedienen');
  s.hands[seat] = hand.filter((x) => x !== c); s.trick.push([seat, c]); s.hist.push([seat, c]);
  if (seat === s.solo) s.reOffen = false;
  if (s.trick.length < 3) { s.turn = s.act[(s.act.indexOf(seat) + 1) % 3]; return; }
  const w = s.trick[sieger(s.trick.map((t) => t[1]), s.sp.art)][0];
  add(s.won, w, 1); add(s.pts, w, summe(s.trick.map((t) => t[1])));
  s.last = { cards: s.trick.slice(), w }; s.lead = w; s.phase = 'stich'; s.turn = -1;
}
// Der Stich ist gesehen: weiter mit dem nächsten oder abrechnen.
function raeumen(s) {
  s.trick = [];
  const { sp, solo } = s; const left = s.hands[s.act[0]].length;
  const early = solo !== null && ((sp.art === 'null' && s.won[solo] > 0) || (sp.schwarz && gegner(s).some((i) => s.won[i] > 0)));
  if (left && !early) { s.phase = 'stiche'; s.turn = s.lead; return; }
  fertig(s);
}
function fertig(s) {
  const { sp, solo, n } = s; const bock = s.doppelt ? 2 : 1;
  s.phase = 'ende'; s.turn = -1;
  if (sp.art === 'ramsch') {
    add(s.pts, s.lead, summe(s.skat));
    const r = ramsch(n, s.act, s.pts, s.won, bock);
    s.res = { art: 'ramsch', ...r, pts: s.pts.slice(), skat: s.skat, letzter: s.lead, mal: bock, doppelt: s.doppelt, bock: false };
  } else {
    const mal = bock * 2 ** s.kontra;
    const r = abrechnen({ cards: [...s.start[solo], ...s.skat], sp, augen: s.pts[solo] + summe(s.skat), stiche: s.won[solo], reiz: s.reiz.w, mal });
    const punkte = verteilen(n, solo, r, s.cfg.zaehl);
    // Nach 60 zu 60, einem gewonnenen Grand Hand und jedem Re zählt danach eine ganze Runde doppelt.
    const anlass = s.cfg.bock && (sp.art !== 'null' && r.augen === 60 && s.hands[solo].length === 0 ? 'sechzig' : sp.art === 'grand' && sp.hand && r.won ? 'grand' : s.kontra === 2 ? 're' : '');
    s.res = { ...r, art: sp.art, solo, sp, doppelt: s.doppelt, mal, kontra: s.kontra, solopunkte: r.punkte, punkte, skat: s.skat, reiz: s.reiz.w, bock: anlass || false, stiche: s.won[solo] };
    s.siege[solo][r.won ? 0 : 1]++;
    if (anlass) s.neuBock = n;
  }
  if (s.doppelt) s.bock--;
  s.bock += s.neuBock || 0; s.neuBock = 0;
  s.res.punkte.forEach((x, i) => add(s.score, i, x));
}

export const rangliste = (score) => score.map((x, seat) => ({ seat, place: 1 + score.filter((y) => y > x).length })).sort((a, b) => a.place - b.place || a.seat - b.seat);

export const rules = {
  create({ players, cfg, rnd }) {
    const n = players.length;
    const s = { cfg: normalize(cfg), n, bots: players.map((p) => !!p.bot), game: 0, dealer: n - 2, k: 0, bock: 0, neuBock: 0, score: Array(n).fill(0), siege: players.map(() => [0, 0]) };
    s.total = s.cfg.runden * n;
    geben(s, rnd);
    return s;
  },
  act(s, seat, a, rnd) {
    if (a.t === 'bereit') {
      if (s.phase !== 'ende' || a.g !== s.game || seat < 0) fail('Es geht schon weiter');
      s.ready[seat] = true; return;
    }
    if (a.t === 'kontra' || a.t === 're') {
      if (a.g !== s.game || !(a.t === 'kontra' ? darfKontra : darfRe)(s, seat)) fail(a.t === 'kontra' ? 'Dafür ist es zu spät' : 'Re geht jetzt nicht');
      s.kontra++; s.reOffen = a.t === 'kontra'; return;
    }
    if (a.t === 'weiter') {
      if (seat !== -1) fail('Das geht von selbst');
      if (s.phase === 'stich') raeumen(s);
      else if (s.phase === 'ende') { if (s.game >= s.total) { s.phase = 'aus'; s.k++; return; } geben(s, rnd); return; }
      s.k++; return;
    }
    if (seat < 0 || seat !== s.turn) fail('Du bist gerade nicht dran');
    s.k++;
    const r = s.reiz;
    if (s.phase === 'reizen') {
      if (a.t === 'passe') { passe(s, seat); return; }
      if (r.am === 'say') {
        if (a.t !== 'sag' || !REIZ.includes(a.w) || a.w <= r.w) fail('Sag eine höhere Zahl oder passe');
        r.w = a.w; r.last[seat] = a.w;
        if (r.stufe === 2) { gewinnt(s, seat); return; }
        r.am = 'hear'; s.turn = r.hear; return;
      }
      if (a.t !== 'ja') fail('Sag Ja oder passe');
      r.last[seat] = 'ja'; r.am = 'say'; s.turn = r.say; return;
    }
    if (s.phase === 'skat') {
      if (a.t === 'nimm') { s.hands[seat] = [...s.hands[seat], ...s.skat]; s.skat = []; s.phase = 'druecken'; return; }
      if (a.t === 'spiel') { ansage(s, a); return; }
    }
    if (s.phase === 'druecken' && a.t === 'spiel') { ansage(s, a); return; }
    if (s.phase === 'stiche' && a.t === 'karte') { legen(s, seat, a.c); return; }
    fail('Das geht gerade nicht');
  },
  view(s, seat) {
    const me = seat === null || seat < 0 ? null : seat; const mine = me === null ? null : s.hands[me];
    const mySkat = me !== null && me === s.solo && s.weg; const { solo } = s;
    const lies = s.phase === 'stiche' || s.phase === 'stich';
    const v = {
      n: s.n, me, cfg: s.cfg, bots: s.bots, game: s.game, total: s.total, dealer: s.dealer, act: s.act, k: s.k, phase: s.phase, turn: s.turn,
      reiz: s.reiz, solo, sp: s.sp, auf: !!s.weg || s.phase === 'druecken', trick: s.trick, last: s.last, won: s.won,
      cnt: s.hands.map((h) => (h ? h.length : 0)), mine: mine && mine.slice(), skat: mySkat ? s.skat : null,
      // Offen liegen Karten nur beim Ouvert-Spiel.
      offen: solo !== null && s.sp && s.sp.ouvert && lies ? s.hands[solo] : null,
      legal: s.phase === 'stiche' && me === s.turn ? erlaubt(mine, s.trick[0] && s.trick[0][1], s.sp.art) : null,
      pts: s.cfg.augen && lies && s.sp.art !== 'null' ? s.pts : null,
      kontra: s.kontra, kann: me === null ? null : darfKontra(s, me) ? 'kontra' : darfRe(s, me) ? 're' : null,
      doppelt: s.doppelt, bock: s.bock, score: s.score, siege: s.siege, res: s.res, ready: s.ready,
      rank: s.phase === 'aus' ? rangliste(s.score) : null,
    };
    // Computer zählen mit. Für Menschen steht hier nichts: Wer mitzählen will, muss es selbst tun.
    if (me !== null && s.bots[me]) v.hist = s.hist;
    return v;
  },
  turn: (s) => (s.turn >= 0 ? [s.turn] : []),
  over: (s) => s.phase === 'aus',
  auto(s) {
    if (s.phase === 'stich') return { ms: 1500, a: { t: 'weiter' } };
    if (s.phase !== 'ende') return null;
    const human = s.bots.map((b, i) => (b ? -1 : i)).filter((i) => i >= 0); const ok = human.filter((i) => s.ready[i]).length;
    return { ms: ok === human.length ? 250 : ok ? 6000 : s.res.art === 'passe' ? 5000 : 14000, a: { t: 'weiter' } };
  },
  free: (a) => ['bereit', 'kontra', 're'].includes(a.t),
  situation: (s) => [s.game, s.phase, s.k],
  // Die Bedenkzeit hängt nie von den Karten ab, sonst verrät sie etwas.
  think: (s, seat, rnd) => (s.phase === 'skat' || s.phase === 'druecken' ? 1300 : s.phase === 'reizen' ? 800 : 650) + rnd.int(600),
  bot: (v, lvl, rnd, o) => decide(v, lvl, rnd, o),
  safe(v) {
    if (v.phase === 'reizen') return { t: 'passe' };
    if (v.phase === 'skat') return { t: 'nimm' };
    if (v.phase === 'druecken') return { t: 'spiel', art: 'grand', weg: sortiert(v.mine).slice(-2) };
    return { t: 'karte', c: sortiert(v.legal, v.sp.art).at(-1) };
  },
  clock: (s) => (s.turn >= 0 ? (s.phase === 'druecken' || s.phase === 'skat' ? s.cfg.timer * 2 : s.cfg.timer) : 0),
  valid,
};

// Läuft einem Menschen, der da ist, die Zeit ab, passt er oder legt eine kleine Karte. Nur wer weg ist, bekommt einen
// Computer. standIn(platz): spielt dort gerade ein Computer für einen Menschen?
export const patient = (r, standIn) => ({ ...r, bot: (v, lvl, rnd, o) => (v.bots[v.me] || standIn(v.me) ? r.bot(v, lvl, rnd, o) : r.safe(v)) });

// Prüft die Form einer Sicht, bevor sie gezeichnet wird: Alles, was ins Bild kommt, ist eine Zahl, ein Ja/Nein, eine Karte
// oder ein bekanntes Wort.
function valid(v) {
  const num = (x) => Number.isInteger(x) && Math.abs(x) < 1e9; const bool = (x) => typeof x === 'boolean'; const oder = (f) => (x) => x === null || f(x);
  const wort = (...l) => (x) => l.includes(x); const obj = (x) => !!x && typeof x === 'object';
  if (!obj(v) || !num(v.n) || v.n < 3 || v.n > 16) return false;
  const seat = (x) => num(x) && x >= 0 && x < v.n; const all = (f) => (a) => Array.isArray(a) && a.length === v.n && a.every(f); const bis = (k, f) => (a) => Array.isArray(a) && a.length <= k && a.every(f);
  const karte = (c) => DECK.includes(c); const karten = (k) => bis(k, karte); const paar = (f, g) => (x) => Array.isArray(x) && x.length === 2 && f(x[0]) && g(x[1]); const stich = bis(3, paar(seat, karte));
  const spiel = (x) => obj(x) && [...ARTEN, 'ramsch'].includes(x.art) && [x.hand, x.ouvert, x.schneider, x.schwarz].every((y) => y === undefined || bool(y));
  const STUFEN = ['mit', 'ohne', 'spiel', 'hand', 'schneider', 'schneiderAn', 'schwarz', 'schwarzAn', 'ouvert'];
  const ergebnis = (r) => {
    if (!obj(r) || !all(num)(r.punkte)) return false;
    if (r.art === 'passe') return true;
    if (!num(r.mal) || !bool(r.doppelt) || !karten(2)(r.skat)) return false;
    if (r.art === 'ramsch') return oder(seat)(r.durch) && bis(3, seat)(r.verlierer) && (r.durch !== null || r.verlierer.length > 0) && bis(3, seat)(r.jungfern) && all(num)(r.pts);
    return ARTEN.includes(r.art) && spiel(r.sp) && seat(r.solo) && [r.wert, r.grund, r.faktor, r.augen, r.kontra, r.reiz].every(num) && bool(r.won) && bool(r.ueber)
      && bis(9, paar(wort(...STUFEN), num))(r.stufen) && wort('', 'augen', 'schwarz', 'schneider', 'ueber', 'stich')(r.warum) && wort(false, 'sechzig', 'grand', 're')(r.bock);
  };
  const z = v.reiz; const lies = v.phase === 'stiche' || v.phase === 'stich';
  return wort('reizen', 'skat', 'druecken', 'stiche', 'stich', 'ende', 'aus')(v.phase) && [v.game, v.total, v.k, v.kontra, v.bock].every(num) && seat(v.dealer) && oder(seat)(v.me) && (v.turn === -1 || seat(v.turn))
    && Array.isArray(v.act) && v.act.length === 3 && v.act.every(seat) && new Set(v.act).size === 3 && all(bool)(v.bots) && all(bool)(v.ready) && [v.auf, v.doppelt].every(bool)
    && obj(z) && num(z.w) && seat(z.say) && oder(seat)(z.hear) && wort('say', 'hear')(z.am) && num(z.stufe) && all((x) => x === null || x === 'ja' || x === 'passe' || num(x))(z.last)
    && oder(seat)(v.solo) && oder(spiel)(v.sp) && (!lies || !!v.sp) && (!['skat', 'druecken'].includes(v.phase) || v.solo !== null) && stich(v.trick) && oder((l) => obj(l) && stich(l.cards) && l.cards.length === 3 && seat(l.w))(v.last)
    && (v.phase !== 'stich' || !!v.last) && [v.won, v.cnt, v.score].every(all(num)) && all(paar(num, num))(v.siege) && [v.mine, v.legal].every(oder(karten(12))) && oder(karten(2))(v.skat) && oder(karten(10))(v.offen)
    && (v.me === null || !v.act.includes(v.me) || !!v.mine) && (v.phase !== 'stiche' || v.turn !== v.me || (!!v.legal && v.legal.length > 0)) && oder(all(num))(v.pts) && wort(null, 'kontra', 're')(v.kann)
    && oder(ergebnis)(v.res) && (!['ende', 'aus'].includes(v.phase) || !!v.res) && oder(all((x) => obj(x) && seat(x.seat) && num(x.place)))(v.rank) && (v.phase !== 'aus' || !!v.rank)
    && JSON.stringify(v.cfg) === JSON.stringify(normalize(v.cfg));
}
