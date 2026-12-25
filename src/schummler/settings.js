// Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { DECKS, DOUBTS, ENDS, ROUNDS, TIMERS, normalize } from './config.js';

const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
const DECK = { 0: ['Passend', 'Bis vier Spieler 32, ab fünf 52'], 32: ['Klein', '32 Karten, ab 7'], 52: ['Groß', '52 Karten, ab 2'] };
const DOUBT = { naechster: ['Nur der Nächste', 'Wer dran ist, glaubt es oder zweifelt'], jeder: ['Jeder', 'Wer zuerst tippt, zählt'] };
const END = { erster: ['Erster gewinnt', 'Wer zuerst keine Karten hat, bekommt einen Sieg'], letzter: ['Bis zum Letzten', 'Wer übrig bleibt, bekommt einen Strich'] };

export function formHTML(c) {
  return `<div class="cfg">
<section><h4>Wer darf zweifeln?</h4><div class="seg two">${DOUBTS.map((d) => btn('doubt', d, c.doubt === d, ...DOUBT[d])).join('')}</div></section>
<section><h4>Kartendeck</h4><div class="seg three">${DECKS.map((d) => btn('deck', d, c.deck === d, ...DECK[d])).join('')}</div></section>
<section><h4>Wann endet eine Runde?</h4><div class="seg two">${ENDS.map((d) => btn('end', d, c.end === d, ...END[d])).join('')}</div></section>
<section><h4>Regeln</h4><div class="opts">${btn('four', 1, c.four, `Vier Gleiche offen weglegen: ${c.four ? 'an' : 'aus'}`, 'Wer alle vier Karten eines Werts hat, ist sie los. Den Wert kann dann keiner mehr ansagen.')}</div></section>
<section><h4>Runden</h4><div class="seg four">${ROUNDS.map((n) => btn('rounds', n, c.rounds === n, n || 'Offen')).join('')}</div>${c.rounds ? '' : '<p class="hint">Ihr spielt, bis der Spielleiter die Partie beendet.</p>'}</section>
<section><h4>Zugzeit</h4><div class="seg four">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div>${c.timer ? '<p class="hint">Ist die Zeit um, zieht ein Computer für dich.</p>' : ''}</section>
</div>`;
}

export function applyInput(c, k, v) {
  if (k === 'four') return normalize({ ...c, four: !c.four });
  return normalize({ ...c, [k]: k === 'doubt' || k === 'end' ? v : Number(v) });
}

export const settings = {
  normalize: (raw) => normalize(raw),
  problems: () => [],
  chips(raw) {
    const c = normalize(raw);
    return [c.doubt === 'jeder' ? 'Jeder darf zweifeln' : 'Nur der Nächste zweifelt', c.deck ? `${c.deck} Karten` : 'Deck nach Spielerzahl', ...(c.end === 'letzter' ? ['Bis zum Letzten'] : []), ...(c.four ? [] : ['Vier Gleiche bleiben']), c.rounds ? `${c.rounds} Runden` : 'Offenes Ende', ...(c.timer ? [`${c.timer} s Zugzeit`] : [])];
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
