// Simulierte Mitspieler, nur für die Testfassung ohne Netz (Teilnehmer mit bot: true). Die echte App hat keine.
// Sie handeln nur auf dem Handy, das führt, und gehen denselben Weg wie Wünsche echter Mitspieler.
import { FREI } from './frei.js';
import { STAPEL } from './sprueche.js';

export const PROBE_NAMEN = ['Mira', 'Jonas', 'Elif'];
const eines = (l, rnd) => l[Math.floor(rnd() * l.length)];

// Was täte dieser simulierte Mitspieler gerade? null, wenn er nichts zu tun hat.
export function zug(S, id, rnd) {
  const mein = S.spiele.find((x) => x.id === id);
  if (S.phase === 'bild' && S.waehler === id) {
    const neu = FREI.filter((f) => !S.gespielt.includes('frei:' + f.id));
    return { t: 'bild', bild: { src: 'frei', id: eines(neu.length ? neu : FREI, rnd).id } };
  }
  if (S.phase === 'legen' && S.richter !== id && !mein) {
    if (S.haende[id].length) return { t: 'lege', card: eines(S.haende[id], rnd) };
    return S.joker[id] > 0 ? { t: 'lege', text: eines(STAPEL.dh, rnd) } : null;
  }
  if (S.phase === 'lesen' && S.richter === id) return { t: 'zeig' };
  if (S.phase === 'wahl' && S.richter === id) return { t: 'wahl', key: eines(S.folge, rnd) };
  if (S.phase === 'wahl' && S.richter === null && !S.stimmen[id]) {
    const fremd = S.folge.filter((k) => k !== mein?.key);
    return fremd.length ? { t: 'stimme', key: eines(fremd, rnd) } : null;
  }
  return null;
}

// Nötige Bedenkzeit in Millisekunden, damit man mitlesen kann.
const DENKT = { bild: 2600, legen: 1800, lesen: 2800, wahl: 3000 };

export function starteProbe({ runde, bots, rnd = Math.random, tempo = 1 }) {
  let dran = null; // { schluessel, ab, id }
  const uhr = setInterval(() => {
    const L = runde.leiter;
    if (!L) return;
    const S = L.S;
    const id = bots.find((b) => zug(S, b, rnd));
    if (!id) { dran = null; return; }
    const schluessel = [S.runde, S.phase, id, S.gezeigt].join(' ');
    if (dran?.schluessel !== schluessel) { dran = { schluessel, ab: Date.now() + DENKT[S.phase] * (.6 + rnd() * .8) * tempo }; return; }
    if (Date.now() < dran.ab) return;
    dran = null;
    L.fuehreAus(id, zug(S, id, rnd));
  }, Math.max(5, 200 * tempo));
  return () => clearInterval(uhr);
}
