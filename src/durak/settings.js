// Durak: Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { DECKS, STARTS, UNTIL, TIMERS, STAND_INS, normalize, problems, chips } from './config.js';

const LEVEL = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' };
const DECK = { 24: 'Kleines Deck, von der Neun an', 36: 'Üblich, von der Sechs an', 52: 'Großes Deck, von der Zwei an' };
const START = {
  links: ['Links vom Durak', 'Der Durak gibt, der Nächste greift an.'],
  durak: ['Gegen den Durak', 'Der Durak wird zuerst angegriffen.'],
  trumpf: ['Niedrigster Trumpf', 'Jede Runde beginnt wie die erste.'],
};
const RULES = {
  shift: ['Weiterschieben', 'Mit gleichem Wert geht der Angriff an den Nächsten weiter.'],
  others: ['Alle legen nach', 'Aus heißt: Nur der Angreifer legt nach.'],
  swap: ['Trumpf tauschen', 'Der niedrigste Trumpf darf gegen den offenen getauscht werden.'],
};
const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;

export function formHTML(c) {
  return `<div class="cfg">
<section><h4>Deck</h4><div class="seg three">${DECKS.map((d) => btn('deck', d, c.deck === d, `${d} Karten`, DECK[d])).join('')}</div>${c.deck === 24 ? '<p class="hint">Bei fünf oder sechs Spielern bekommt jeder vier Karten statt sechs.</p>' : ''}</section>
<section><h4>Regeln</h4><div class="opts">${Object.keys(RULES).map((k) => btn('rule', k, c[k], `${RULES[k][0]}: ${c[k] ? 'an' : 'aus'}`, RULES[k][1])).join('')}</div></section>
<section><h4>Wer beginnt die nächste Runde?</h4><div class="seg three">${STARTS.map((k) => btn('start', k, c.start === k, ...START[k])).join('')}</div></section>
<section><h4>Dauer</h4><div class="seg three">${UNTIL.map((n) => btn('until', n, c.until === n, n ? `${n}-mal Durak` : 'Offen', n ? 'Dann ist die Partie vorbei.' : 'Ihr spielt, so lange ihr wollt.')).join('')}</div></section>
<section><h4>Zugzeit</h4><div class="seg four">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div></section>
<section><h4>Vertretung</h4><div class="seg three">${STAND_INS.map((l) => btn('standIn', l, c.standIn === l, LEVEL[l])).join('')}</div><p class="hint">So spielt der Computer für jemanden, der die Verbindung verliert oder dessen Zugzeit abläuft.</p></section>
</div>`;
}

export function applyInput(c, k, v) {
  if (k === 'rule') return normalize({ ...c, [v]: !c[v] });
  if (k === 'deck' || k === 'until' || k === 'timer') return normalize({ ...c, [k]: Number(v) });
  return normalize({ ...c, [k]: v });
}

export const settings = {
  normalize: (raw) => normalize(raw),
  problems: (cfg, n) => problems(cfg, n),
  chips: (cfg) => chips(cfg),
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
