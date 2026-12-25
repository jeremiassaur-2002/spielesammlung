// Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { DECKS, STARTS, ROUNDS, TIMERS, normalize, deckOf } from './config.js';
import { TITLES, esc } from './text.js';

const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
const DECK = { 0: ['Passend', 'Bis vier Spieler 32, ab fünf 52'], 32: ['32 Karten', 'Von der 7 bis zum Ass'], 52: ['52 Karten', 'Von der 2 bis zum Ass'] };
const RULES = {
  equal: ['Gleich hoch legen', 'Dann setzt der Nächste aus. Aus heißt: Es muss höher sein.'],
  again: ['Nach dem Passen wieder einsteigen', 'Aus heißt: Wer passt, ist für den Stich raus.'],
  two: ['Die 2 schlägt das Ass', 'Gilt nur mit 52 Karten. Aus heißt: Die 2 ist am niedrigsten.'],
};

export function formHTML(c) {
  const start = { letzter: esc(TITLES.letzter), koenig: esc(TITLES.koenig) };
  return `<div class="cfg">
<section><h4>Deck</h4><div class="seg three">${DECKS.map((d) => btn('deck', d, c.deck === d, ...DECK[d])).join('')}</div></section>
<section><h4>Regeln</h4><div class="opts">${Object.keys(RULES).map((k) => btn('rule', k, c[k], `${RULES[k][0]}: ${c[k] ? 'an' : 'aus'}`, RULES[k][1])).join('')}</div></section>
<section><h4>Wer beginnt die nächste Runde?</h4><div class="seg two">${STARTS.map((k) => btn('start', k, c.start === k, start[k])).join('')}</div></section>
<section><h4>Runden</h4><div class="seg four">${ROUNDS.map((n) => btn('rounds', n, c.rounds === n, n || 'Offen')).join('')}</div>${c.rounds ? '' : '<p class="hint">Ihr spielt, bis der Spielleiter die Partie beendet.</p>'}</section>
<section><h4>Zugzeit</h4><div class="seg four">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div>${c.timer ? '<p class="hint">Ist die Zeit um, zieht ein Computer für dich.</p>' : ''}</section>
</div>`;
}

export function applyInput(c, k, v) {
  if (k === 'rule') return normalize({ ...c, [v]: !c[v] });
  return normalize({ ...c, [k]: k === 'start' ? v : Number(v) });
}

export const settings = {
  normalize: (raw) => normalize(raw),
  problems: () => [],
  chips(raw, n = 4) {
    const c = normalize(raw);
    return [c.deck ? `${c.deck} Karten` : 'Deck nach Spielerzahl', ...(c.equal ? ['Gleich hoch erlaubt'] : []), ...(c.again ? ['Wieder einsteigen'] : []), ...(c.two && deckOf(c, n) !== 32 ? ['2 am höchsten'] : []),
      ...(c.start === 'koenig' ? [TITLES.koenig + ' beginnt'] : []), c.rounds ? `${c.rounds} Runden` : 'Offenes Ende', ...(c.timer ? [`${c.timer} s Zugzeit`] : [])];
  },
  form(el, cfg, onChange) {
    let c = normalize(cfg);
    const draw = () => { el.innerHTML = formHTML(c); };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b || !el.contains(b)) return;
      const { k, v } = b.dataset;
      c = applyInput(c, k, v);
      draw();
      const again = el.querySelector(`[data-k="${k}"][data-v="${v}"]`);
      if (again) again.focus({ preventScroll: true });
      onChange(c);
    });
    draw();
    onChange(c);
  },
};
