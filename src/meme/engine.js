// Regeln der Meme-Runde als reine Funktionen: Stand + Aktion -> neuer Stand.
// Den vollen Stand (Stapel, alle Hände, wer was gelegt hat) kennt nur das Handy des Spielleiters.
// Nach außen gehen sicht(S) an alle und hand(S, id) an einen einzelnen Spieler.
import { spruch } from './sprueche.js';
import { jokerZahl } from './config.js';

export const HAND = 7;
export const TEXT_MAX = 110;
const VIELE = 999; // „immer selbst tippen“ (Infinity übersteht JSON nicht)

const kopie = (x) => JSON.parse(JSON.stringify(x));
const nein = (grund) => { throw new Error(grund); };

function mischen(liste, rnd) {
  const a = [...liste];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const eines = (liste, rnd) => liste[Math.floor(rnd() * liste.length)];

// Getippte Sprüche: eine Zeile, keine Steuer- und Richtungszeichen, höchstens 110 Zeichen.
// Der Verbinder U+200D bleibt, sonst zerfallen zusammengesetzte Emojis.
export function saubererText(t) {
  if (typeof t !== 'string') return '';
  const s = t.slice(0, 2000).normalize('NFC')
    .replace(/\s+/gu, ' ')
    .replace(/[\p{Cc}\p{Cs}\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, '')
    .replace(/ +/g, ' ').trim();
  if (!/[^\s\u200d\ufe0f]/u.test(s)) return '';
  return [...s].slice(0, TEXT_MAX).join('').trim();
}

// Nur bekannte Bildformen, sonst null. Adressen ausschließlich von i.imgflip.com.
export function bildOk(b) {
  if (!b || typeof b !== 'object') return null;
  if (b.src === 'frei' && /^[\w-]{1,40}$/.test(b.id)) return { src: 'frei', id: String(b.id) };
  if (b.src === 'imgflip' && /^\d{1,14}$/.test(b.id) && typeof b.url === 'string' && /^https:\/\/i\.imgflip\.com\/[\w-]{1,40}\.(jpg|jpeg|png|webp)$/.test(b.url)) {
    return { src: 'imgflip', id: String(b.id), url: b.url, name: saubererText(b.name).slice(0, 80) };
  }
  if (b.src === 'eigen' && typeof b.id === 'string' && /^[0-9a-f]{8,32}$/.test(b.id) && typeof b.von === 'string') return { src: 'eigen', id: b.id, von: b.von };
  return null;
}
const QUELLE = { frei: 'frei', imgflip: 'imgflip', eigen: 'eigene' };
export const bildKey = (b) => b.src + ':' + b.id;

const da = (S) => S.players.filter((p) => !S.weg[p.id]).map((p) => p.id);
const kennt = (S, id) => S.players.some((p) => p.id === id);
const spielVon = (S, id) => S.spiele.find((x) => x.id === id) || null;

function naechster(S, nach) {
  const n = S.players.length;
  const i = S.players.findIndex((p) => p.id === nach);
  for (let k = 1; k <= n; k++) {
    const p = S.players[(i + k + n) % n];
    if (!S.weg[p.id]) return p.id;
  }
  return nach;
}

function auffuellen(S, id, rnd) {
  if (S.cfg.tippen === 'nur') return;
  const h = S.haende[id];
  while (h.length < HAND) {
    if (!S.stapel.length) {
      if (!S.ablage.length) return;
      S.stapel = mischen(S.ablage, rnd);
      S.ablage = [];
    }
    h.push(S.stapel.pop());
  }
}

function neuerKey(S, rnd) {
  for (;;) {
    const k = Math.floor(rnd() * 36 ** 8).toString(36).padStart(8, '0');
    if (!S.spiele.some((x) => x.key === k)) return k;
  }
}

function neueRunde(S, waehler) {
  S.waehler = waehler;
  S.richter = S.cfg.sieger === 'abstimmung' ? null : waehler;
  S.phase = 'bild';
  S.bild = null;
  S.spiele = [];
  S.folge = [];
  S.gezeigt = 0;
  S.stimmen = {};
  S.ergebnis = null;
}

export function neu({ players, cfg, karten, rnd }) {
  const S = {
    cfg: kopie(cfg), players: players.map((p) => ({ id: p.id, name: p.name })), runde: 1,
    stapel: mischen(karten, rnd), ablage: [], haende: {}, joker: {}, punkte: {}, weg: {}, gespielt: [], sieger: null,
  };
  const j = jokerZahl(cfg);
  for (const { id } of S.players) {
    S.haende[id] = [];
    S.joker[id] = j === Infinity ? VIELE : j;
    S.punkte[id] = [];
  }
  for (const { id } of S.players) auffuellen(S, id, rnd);
  neueRunde(S, eines(S.players, rnd).id);
  return S;
}

function zurueckAufDieHand(S, x) {
  if (x.card) S.haende[x.id].push(x.card);
  else if (S.joker[x.id] !== VIELE) S.joker[x.id]++;
  S.spiele = S.spiele.filter((y) => y !== x);
}

function zumLesen(S, rnd) {
  S.folge = mischen(S.spiele.map((x) => x.key), rnd);
  S.gezeigt = 0;
  S.phase = 'lesen';
}

// Wer hat noch eine Stimme, die er abgeben kann (es gibt einen fremden Spruch)?
const waehlbar = (S) => da(S).filter((id) => S.spiele.some((x) => x.id !== id));

function entscheiden(S, keys) {
  const sieger = S.spiele.filter((x) => keys.includes(x.key) && x.id);
  for (const x of sieger) S.punkte[x.id].push({ bild: S.bild, text: x.text });
  S.ergebnis = { sieger: sieger.map((x) => x.id), keys };
  S.phase = 'ergebnis';
}

function auszaehlen(S) {
  const zahl = {};
  for (const k of Object.values(S.stimmen)) zahl[k] = (zahl[k] || 0) + 1;
  const max = Math.max(0, ...Object.values(zahl));
  entscheiden(S, max ? S.folge.filter((k) => zahl[k] === max) : []);
}

// Nach jeder Änderung: Geht es von selbst weiter, weil niemand Anwesendes mehr fehlt?
function pruefen(S, rnd) {
  if (S.phase === 'legen' && S.spiele.length && da(S).every((id) => id === S.richter || spielVon(S, id))) zumLesen(S, rnd);
  if (S.phase === 'lesen' && S.gezeigt >= S.folge.length) S.phase = 'wahl';
  if (S.phase === 'wahl' && S.richter === null) {
    const w = waehlbar(S);
    if (Object.keys(S.stimmen).length && w.every((id) => S.stimmen[id])) auszaehlen(S);
  }
  return S;
}

const AKTIONEN = {
  bild(S, by, a) {
    if (S.phase !== 'bild' || by !== S.waehler) nein('Gerade wählst du kein Bild.');
    const b = bildOk(a.bild);
    if (!b || !S.cfg.bilder[QUELLE[b.src]]) nein('Dieses Bild geht hier nicht.');
    S.bild = b;
    S.gespielt.push(bildKey(b));
    S.phase = 'legen';
  },
  anderes(S, by, a, o) {
    if (S.phase !== 'legen' || (by !== S.waehler && by !== o.host)) nein('Das Bild lässt sich gerade nicht ändern.');
    for (const x of [...S.spiele]) zurueckAufDieHand(S, x);
    S.bild = null;
    S.phase = 'bild';
  },
  lege(S, by, a, o) {
    if (S.phase !== 'legen') nein('Gerade kannst du nichts legen.');
    if (by === S.richter) nein('Der Richter legt nicht.');
    const alt = spielVon(S, by);
    if (alt) zurueckAufDieHand(S, alt);
    if (a.card !== undefined) {
      const i = S.haende[by].indexOf(a.card);
      if (i < 0) nein('Diese Karte hast du nicht.');
      S.haende[by].splice(i, 1);
      S.spiele.push({ id: by, key: neuerKey(S, o.rnd), text: spruch(a.card), card: a.card });
      return;
    }
    const text = saubererText(a.text);
    if (!text) nein('Schreib erst einen Spruch.');
    if (S.joker[by] < 1) nein('Du hast keinen Joker mehr.');
    if (S.joker[by] !== VIELE) S.joker[by]--;
    S.spiele.push({ id: by, key: neuerKey(S, o.rnd), text, card: null });
  },
  tausch(S, by, a, o) {
    if (!S.cfg.tausch || S.cfg.tippen === 'nur') nein('Tauschen ist ausgeschaltet.');
    if (S.phase !== 'legen' || by === S.richter || spielVon(S, by)) nein('Tauschen geht nur, bevor du legst.');
    if (!S.punkte[by].length) nein('Zum Tauschen brauchst du ein gewonnenes Bild.');
    S.punkte[by].pop();
    const alt = S.haende[by];
    S.haende[by] = [];
    auffuellen(S, by, o.rnd);
    S.ablage.push(...alt);
    auffuellen(S, by, o.rnd);
  },
  zeig(S, by, a, o) {
    if (S.phase !== 'lesen' || by !== (S.richter || o.host)) nein('Gerade deckst du nicht auf.');
    S.gezeigt++;
  },
  wahl(S, by, a) {
    if (S.phase !== 'wahl' || by !== S.richter) nein('Gerade entscheidest du nicht.');
    if (!S.folge.includes(a.key)) nein('Diesen Spruch gibt es nicht.');
    entscheiden(S, [a.key]);
  },
  stimme(S, by, a) {
    if (S.phase !== 'wahl' || S.richter !== null) nein('Gerade wird nicht abgestimmt.');
    if (!S.folge.includes(a.key)) nein('Diesen Spruch gibt es nicht.');
    if (spielVon(S, by)?.key === a.key) nein('Für den eigenen Spruch darfst du nicht stimmen.');
    S.stimmen[by] = a.key;
  },
  weiter(S, by, a, o) {
    if (by !== o.host) nein('Nur der Spielleiter drückt Weiter.');
    if (S.phase !== 'ergebnis') nein('Die Runde läuft noch.');
    S.ablage.push(...S.spiele.map((x) => x.card).filter(Boolean));
    const sieger = S.ergebnis.sieger.filter((id) => !S.weg[id]);
    S.spiele = [];
    const max = Math.max(...S.players.map((p) => S.punkte[p.id].length));
    if (max >= S.cfg.ziel) {
      S.sieger = S.players.map((p) => p.id).filter((id) => S.punkte[id].length === max);
      S.phase = 'ende';
      return;
    }
    for (const { id } of S.players) auffuellen(S, id, o.rnd);
    S.runde++;
    neueRunde(S, S.cfg.sieger !== 'reihum' && sieger.length ? eines(sieger, o.rnd) : naechster(S, S.waehler));
  },
  // Notausgang des Spielleiters: macht ohne die weiter, auf die gerade alle warten.
  ohne(S, by, a, o) {
    if (by !== o.host) nein('Das kann nur der Spielleiter.');
    if (S.phase === 'bild') neueRunde(S, naechster(S, S.waehler));
    else if (S.phase === 'legen') { if (S.spiele.length) zumLesen(S, o.rnd); else { S.phase = 'bild'; S.bild = null; } }
    else if ((S.phase === 'lesen' || S.phase === 'wahl') && S.richter !== null) S.richter = null;
    else if (S.phase === 'lesen') S.gezeigt = S.folge.length;
    else if (S.phase === 'wahl') auszaehlen(S);
    else nein('Hier wartet niemand.');
  },
};

// Eine Aktion eines Spielers. Wirft bei allem, was gerade nicht erlaubt ist; der alte Stand bleibt unberührt.
export function tu(alt, by, a, o) {
  if (!kennt(alt, by)) nein('Du spielst nicht mit.');
  if (!a || !Object.hasOwn(AKTIONEN, a.t)) nein('Das kenne ich nicht.');
  const S = kopie(alt);
  delete S.weg[by];
  AKTIONEN[a.t](S, by, a, o);
  return pruefen(S, o.rnd);
}

// Jemand ist weg oder wieder da. Auf Fehlende wartet die Runde nicht.
export function weg(alt, id, fort, o) {
  if (!kennt(alt, id) || !!alt.weg[id] === !!fort) return alt;
  const S = kopie(alt);
  if (!fort) { delete S.weg[id]; return S; }
  S.weg[id] = true;
  if (S.phase === 'bild' && id === S.waehler) neueRunde(S, naechster(S, id));
  else if (id === S.richter && ['legen', 'lesen', 'wahl'].includes(S.phase)) S.richter = null;
  return pruefen(S, o.rnd);
}

// Was alle sehen dürfen: keine Karten, und vor dem Ergebnis nicht, von wem ein Spruch ist.
export function sicht(S) {
  const text = new Map(S.spiele.map((x) => [x.key, x.text]));
  const fertig = S.phase === 'ergebnis';
  const zahl = (k) => Object.values(S.stimmen).filter((x) => x === k).length;
  return {
    runde: S.runde, phase: S.phase, richter: S.richter, waehler: S.waehler, bild: S.bild,
    gelegt: S.spiele.map((x) => x.id).sort(),
    anzahl: S.folge.length,
    gezeigt: S.folge.slice(0, S.gezeigt).map((key) => ({ key, text: text.get(key) || '' })),
    gestimmt: S.phase === 'wahl' ? Object.keys(S.stimmen).sort() : [],
    ergebnis: fertig ? { sieger: S.ergebnis.sieger, keys: S.ergebnis.keys, spiele: S.folge.map((k) => S.spiele.find((x) => x.key === k)).map((x) => ({ id: x.id, key: x.key, text: x.text, stimmen: zahl(x.key) })) } : null,
    punkte: Object.fromEntries(S.players.map((p) => [p.id, S.punkte[p.id].length])),
    weg: Object.keys(S.weg).sort(),
    gespielt: S.gespielt,
    sieger: S.sieger,
    tafel: S.phase === 'ende' ? S.punkte : null,
  };
}

export function hand(S, id) {
  const x = spielVon(S, id);
  return { karten: S.haende[id] || [], joker: S.joker[id] ?? 0, mein: x ? { key: x.key, text: x.text, card: x.card } : null, stimme: S.stimmen[id] || null };
}

// Der Spielleiter ist ausgefallen: Ein anderes Handy baut den Stand aus der letzten öffentlichen Sicht und den
// Meldungen der Spieler (jeweils ihr hand(...)) neu auf. Was niemand meldet, kommt zurück in den Stapel.
export function retten(s, meldungen, { players, cfg, karten, tafel, rnd }) {
  const S = {
    cfg: kopie(cfg), players: players.map((p) => ({ id: p.id, name: p.name })), runde: s.runde, stapel: [], ablage: [],
    haende: {}, joker: {}, punkte: {}, weg: Object.fromEntries((s.weg || []).map((id) => [id, true])),
    gespielt: [...(s.gespielt || [])], sieger: s.sieger, phase: s.phase, richter: s.richter, waehler: s.waehler, bild: s.bild,
    spiele: [], folge: [], gezeigt: 0, stimmen: {}, ergebnis: null,
  };
  const frei = new Set(karten);
  const nimm = (k) => frei.delete(k);
  const j = jokerZahl(cfg);
  for (const { id } of S.players) {
    const m = meldungen[id] || {};
    S.haende[id] = (Array.isArray(m.karten) ? m.karten : []).slice(0, HAND).filter(nimm);
    S.joker[id] = j === Infinity ? VIELE : Math.max(0, Math.min(j, Number.isInteger(m.joker) ? m.joker : j));
    const n = s.punkte?.[id] || 0;
    const t = (Array.isArray(tafel?.[id]) ? tafel[id] : []).slice(0, n);
    while (t.length < n) t.push({ bild: null, text: '' });
    S.punkte[id] = t;
    const x = m.mein;
    if (x && typeof x.key === 'string' && saubererText(x.text) && (s.gelegt || []).includes(id) && !s.ergebnis) {
      const card = x.card && nimm(x.card) ? x.card : null;
      S.spiele.push({ id, key: x.key, text: card ? spruch(card) : saubererText(x.text), card });
    }
  }
  if (s.ergebnis) {
    for (const x of s.ergebnis.spiele) {
      const card = meldungen[x.id]?.mein?.card;
      S.spiele.push({ id: x.id, key: x.key, text: x.text, card: card && nimm(card) ? card : null });
    }
    S.folge = s.ergebnis.spiele.map((x) => x.key);
    S.gezeigt = S.folge.length;
    S.ergebnis = { sieger: s.ergebnis.sieger, keys: s.ergebnis.keys };
  } else if (s.phase === 'lesen' || s.phase === 'wahl') {
    const offen = (s.gezeigt || []).map((g) => g.key);
    // Schon vorgelesen, aber der Spieler meldet sich nicht: Der Spruch bleibt liegen, nur ohne Namen.
    for (const g of s.gezeigt || []) if (!S.spiele.some((x) => x.key === g.key)) S.spiele.push({ id: null, key: g.key, text: g.text, card: null });
    S.folge = [...offen, ...mischen(S.spiele.map((x) => x.key).filter((k) => !offen.includes(k)), rnd)];
    S.gezeigt = offen.length;
    for (const { id } of S.players) if (S.folge.includes(meldungen[id]?.stimme)) S.stimmen[id] = meldungen[id].stimme;
    // Offene Stimmen zählen erst, wenn wieder jemand stimmt; ausgezählt wird in pruefen().
  }
  S.stapel = mischen([...frei], rnd);
  for (const { id } of S.players) if (!spielVon(S, id)?.card || S.phase === 'bild') { if (S.haende[id].length < HAND) auffuellen(S, id, rnd); }
  return S;
}
