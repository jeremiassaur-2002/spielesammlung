// Schach: Regeln für die gemeinsame Spielleitung (src/partie.js).
// Die Plätze 0 und 1 spielen, alle weiteren schauen zu. Der Spielleiter prüft jeden Zug und führt die Uhr.
import { RuleError } from '../partie.js';
import { WEISS, SCHWARZ } from './brett.js';
import { Verlauf, ZUGNAME } from './verlauf.js';
import { botZug, nimmtRemis } from './denker.js';

// ---------- Einstellungen (der erste Wert gilt am Anfang) ----------
export const OPTIONS = { uhr: ['aus', '5', '10', '15'], felder: ['an', 'aus'], tipps: ['aus', 'an'], zurueck: ['aus', 'an'] };
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(Object.entries(OPTIONS).map(([k, list]) => [k, list.includes(String(r[k])) ? String(r[k]) : list[0]]));
}

const RUHE = 10; // Halbzüge, bis man nach einem Angebot das nächste Remis anbieten darf
const SPIELRAUM = 15000; // so lange wartet der Computer, bevor er für jemanden zieht, der gerade weg ist
const need = (ok, text) => { if (!ok) throw new RuleError(text); };
const who = (x) => x === 0 || x === 1;

// Platz mit dieser Farbe, Farbe dieses Platzes
export const platzVon = (s, farbe) => (farbe === WEISS ? s.weiss : 1 - s.weiss);
export const farbeVon = (s, seat) => (seat === s.weiss ? WEISS : SCHWARZ);
export const amZug = (s) => platzVon(s, s.zuege.length % 2 ? SCHWARZ : WEISS);

const frisch = (cfg) => ({ phase: 'play', zuege: [], ende: null, angebot: null, bitte: null, wieder: [0, 0], nein: [-1, -1], uhr: cfg.uhr === 'aus' ? null : { rest: [cfg.uhr * 60000, cfg.uhr * 60000], seit: null } });

// Zu jedem Spielstand gehört ein Verlauf. Einer reicht, er springt zum gefragten Stand.
const buch = new Verlauf();
const lies = (s) => { need(buch.folge(s.zuege), 'Der Spielstand ist beschädigt'); return buch; };

// jetzt: Uhr des Spielleiters in ms (uhr.js), sie steht, solange sein Handy schläft.
// gewollt(platz): Der Spielleiter lässt hier ausdrücklich einen Computer spielen.
export function makeRules({ jetzt = () => Date.now(), gewollt = () => false } = {}) {
  const laeuft = (s) => (s.uhr && s.phase === 'play' && s.uhr.seit !== null ? amZug(s) : null);
  const uebrig = (s, seat) => s.uhr.rest[seat] - (laeuft(s) === seat ? Math.max(0, jetzt() - s.uhr.seit) : 0);
  const buche = (s) => { const i = laeuft(s); if (i !== null) { s.uhr.rest[i] = Math.max(0, uebrig(s, i)); s.uhr.seit = jetzt(); } };

  const schluss = (s, ende) => { buche(s); s.phase = 'end'; s.ende = ende; s.angebot = null; s.bitte = null; if (ende.sieger === null) { s.punkte[0]++; s.punkte[1]++; } else s.punkte[ende.sieger] += 2; };
  // Die Zeit ist um. Kann der andere gar nicht mehr mattsetzen, ist es remis.
  const zeitUm = (s) => { const i = amZug(s); schluss(s, lies(s).p.kannMatt(farbeVon(s, 1 - i)) ? { art: 'zeit', sieger: 1 - i } : { art: 'zeitremis', sieger: null }); };
  const nimmZurueck = (s, seat) => {
    buche(s);
    s.zuege.splice(s.zuege.length - (amZug(s) === seat ? 2 : 1));
    if (s.uhr && !s.zuege.length) s.uhr.seit = null;
    s.bitte = null; s.angebot = null;
    s.wieder = s.wieder.map((n) => Math.min(n, s.zuege.length + RUHE)); s.nein = [-1, -1];
  };
  const gezogen = (s, seat) => s.zuege.length > (farbeVon(s, seat) === WEISS ? 0 : 1);
  const offen = (s, a) => { need(s.phase === 'play' && a.runde === s.runde, 'Die Partie ist schon vorbei'); };

  const ACTS = {
    zug(s, seat, { zug }) {
      need(s.phase === 'play', 'Die Partie ist vorbei');
      need(seat === amZug(s), 'Du bist nicht dran');
      if (laeuft(s) !== null && uebrig(s, seat) <= 0) { zeitUm(s); return; }
      need(typeof zug === 'string' && ZUGNAME.test(zug), 'Ungültiger Zug');
      const v = lies(s);
      need(v.p.finde(zug), 'Das geht nicht');
      buche(s);
      s.zuege.push(zug);
      if (s.uhr) s.uhr.seit = jetzt(); // Die Uhr läuft ab dem ersten Zug von Weiß.
      if (s.angebot && s.angebot.seat !== seat) s.angebot = null; // Weiterspielen heißt ablehnen.
      s.bitte = null;
      const e = lies(s).ende();
      if (e) schluss(s, { art: e.art, sieger: e.sieger === null ? null : platzVon(s, e.sieger) });
    },
    aufgeben(s, seat, a) { offen(s, a); schluss(s, { art: 'aufgabe', sieger: 1 - seat }); },
    remis(s, seat, a) {
      offen(s, a);
      if (s.angebot && s.angebot.seat !== seat) { schluss(s, { art: 'einigung', sieger: null }); return; }
      need(!s.angebot, 'Dein Angebot liegt schon auf dem Tisch');
      need(s.zuege.length >= 2, 'Dafür ist es noch zu früh');
      need(s.zuege.length >= s.wieder[seat], 'Du hast gerade erst Remis angeboten. Spiel erst ein paar Züge weiter.');
      s.angebot = { seat, n: s.zuege.length };
      s.wieder[seat] = s.zuege.length + RUHE;
    },
    zurueck(s, seat, a) {
      offen(s, a);
      need(s.cfg.zurueck === 'an', 'Zurücknehmen ist in dieser Partie ausgeschaltet');
      need(gezogen(s, seat), 'Du hast noch nichts gezogen');
      if (s.bots[1 - seat] || (s.bitte && s.bitte.seat !== seat)) { nimmZurueck(s, seat); return; }
      need(!s.bitte, 'Du hast schon gefragt');
      need(s.nein[seat] !== s.zuege.length, 'Das wurde gerade abgelehnt');
      s.bitte = { seat, n: s.zuege.length };
    },
    antwort(s, seat, { auf, ja, n }) {
      const x = auf === 'remis' ? s.angebot : auf === 'zurueck' ? s.bitte : null;
      need(s.phase === 'play' && x && x.seat === 1 - seat && x.n === n, 'Das hat sich schon erledigt');
      if (auf === 'remis') { if (ja === true) schluss(s, { art: 'einigung', sieger: null }); else s.angebot = null; return; }
      if (ja === true) nimmZurueck(s, x.seat); else { s.nein[x.seat] = s.zuege.length; s.bitte = null; }
    },
    weiter(s) {
      need(s.phase === 'end', 'Die Partie läuft noch');
      s.runde++; s.weiss = 1 - s.weiss;
      Object.assign(s, frisch(s.cfg));
    },
    // Der Wecker der Uhr. Hat das Handy zwischendurch geschlafen, ist noch Zeit übrig, dann wird er nur neu gestellt.
    zeit(s) { if (laeuft(s) !== null && uebrig(s, amZug(s)) <= 0) zeitUm(s); },
  };

  return {
    create({ players, cfg, rnd }) {
      const c = normalize(cfg);
      return { cfg: c, bots: [0, 1].map((i) => !!players[i].bot), runde: 1, weiss: rnd.int(2), punkte: [0, 0], ...frisch(c) };
    },
    act(s, seat, a) {
      need(Object.hasOwn(ACTS, a.t), 'Ungültiger Zug');
      need(seat === -1 ? a.t === 'weiter' || a.t === 'zeit' : a.t !== 'zeit', 'Ungültiger Zug');
      need(seat === -1 || who(seat), 'Du schaust zu');
      ACTS[a.t](s, seat, a);
    },
    // Alles liegt offen. Die Uhr geht als Restzeit hinaus, weil jedes Handy eine andere Uhrzeit hat.
    view: (s) => ({ ...s, dran: s.phase === 'play' ? amZug(s) : null, uhr: s.uhr && { rest: [0, 1].map((i) => Math.max(0, Math.round(uebrig(s, i)))), laeuft: laeuft(s) } }),
    valid: looksRight,
    turn: (s) => (s.phase === 'play' ? [amZug(s)] : []),
    over: () => false,
    // Aufgeben, Angebote und Antworten gehen immer. Sie sagen selbst dazu, welche Partie oder welches Angebot sie meinen.
    free: (a) => ['aufgeben', 'remis', 'zurueck', 'antwort'].includes(a.t),
    situation: (s) => [s.runde, s.phase, s.zuege.length],
    async bot(v, lvl, rnd, ctl) {
      const seat = v.dran;
      if (v.bots[seat] && v.angebot && v.angebot.seat !== seat && nimmtRemis(v.zuege, farbeVon(v, seat))) return { t: 'antwort', auf: 'remis', ja: true, n: v.angebot.n };
      const zug = await botZug(v.zuege, lvl, rnd, { ...ctl, rest: v.uhr ? v.uhr.rest[seat] : Infinity });
      return zug && { t: 'zug', zug };
    },
    safe: (v) => { buch.folge(v.zuege); return { t: 'zug', zug: buch.p.name(buch.p.legal()[0]) }; },
    // Ein Computer antwortet auf ein Angebot, während der andere noch überlegt. Für Menschen antwortet nie ein Computer.
    react(s, seat) {
      if (s.phase !== 'play' || !s.bots[seat] || !s.angebot || s.angebot.seat === seat) return null;
      return { ms: 1100, a: { t: 'antwort', auf: 'remis', ja: nimmtRemis(s.zuege, farbeVon(s, seat)), n: s.angebot.n } };
    },
    auto(s) {
      if (s.phase === 'end') return s.bots[0] && s.bots[1] ? { ms: 7000, a: { t: 'weiter' } } : null;
      return laeuft(s) === null ? null : { ms: uebrig(s, amZug(s)) + 25, a: { t: 'zeit' } };
    },
    think(s, seat, rnd) {
      if (s.bots[seat] || gewollt(seat)) return 350 + rnd.int(500);
      return s.uhr ? Math.min(SPIELRAUM, uebrig(s, seat) / 3) : SPIELRAUM;
    },
  };
}
export const rules = makeRules();

// ---------- Prüfen, was vom Spielleiter kommt ----------
const zahl = (x, bis = 1e6) => Number.isInteger(x) && x >= 0 && x <= bis;
const paar = (a, ok) => Array.isArray(a) && a.length === 2 && a.every(ok);
const frage = (x) => x === null || (!!x && typeof x === 'object' && who(x.seat) && zahl(x.n));
export const ENDEN = ['matt', 'patt', 'material', 'dreimal', 'fuenfzig', 'aufgabe', 'einigung', 'zeit', 'zeitremis'];
const geprueft = new Verlauf();
export function looksRight(v) {
  if (!v || typeof v !== 'object' || !v.cfg || typeof v.cfg !== 'object') return false;
  if (Object.entries(OPTIONS).some(([k, list]) => !list.includes(v.cfg[k]))) return false;
  return ['play', 'end'].includes(v.phase) && zahl(v.runde) && who(v.weiss) && paar(v.punkte, (x) => zahl(x)) && paar(v.bots, (b) => typeof b === 'boolean')
    && paar(v.wieder, (x) => zahl(x)) && paar(v.nein, (x) => x === -1 || zahl(x)) && frage(v.angebot) && frage(v.bitte)
    && (v.phase === 'play' ? v.ende === null && who(v.dran) : v.dran === null && !!v.ende && ENDEN.includes(v.ende.art) && (v.ende.sieger === null || who(v.ende.sieger)))
    && (v.uhr === null || (!!v.uhr && paar(v.uhr.rest, (x) => zahl(x, 9e5)) && (v.uhr.laeuft === null || who(v.uhr.laeuft))))
    && Array.isArray(v.zuege) && v.zuege.length < 12000 && geprueft.folge(v.zuege);
}
