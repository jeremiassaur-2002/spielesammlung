// Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { ENDS, STACKS, STEPS, BUYS, DECKS, TIMERS, BLINDS, normalize } from './config.js';

const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
const STACK = { 500: 'kurz', 1000: 'normal', 2000: 'lang' };
const DECK = { 52: ['52 Karten', 'Von der 2 bis zum Ass'], 36: ['36 Karten', 'Ab der 6, Flush schlägt Full House'] };

export function formHTML(c) {
  return `<div class="cfg">
<section><h4>Wann ist Schluss?</h4><div class="opts">${btn('end', 0, c.end === 0, 'Einer hat alle Chips')}</div><div class="seg three" style="margin-top:6px">${ENDS.filter(Boolean).map((m) => btn('end', m, c.end === m, `${m} min`)).join('')}</div>${c.end ? '<p class="hint">Nach der Zeit wird die Hand noch fertig gespielt, dann gewinnt der Reichste.</p>' : ''}</section>
<section><h4>Chips am Anfang</h4><div class="seg three">${STACKS.map((n) => btn('stack', n, c.stack === n, n, STACK[n])).join('')}</div></section>
<section><h4>Pflichteinsätze steigen</h4><div class="seg four">${STEPS.map((n) => btn('step', n, c.step === n, n ? `alle ${n}` : 'nie', n ? 'Hände' : '')).join('')}</div><p class="hint">Zwei Spieler setzen in jeder Hand ${BLINDS[0][0]} und ${BLINDS[0][1]}, bevor es Karten gibt.${c.step ? ` Nach ${c.step} Händen sind es ${BLINDS[1][0]} und ${BLINDS[1][1]}, dann ${BLINDS[2][0]} und ${BLINDS[2][1]}.` : ''}</p></section>
<section><h4>Nachkaufen, wenn alles weg ist</h4><div class="seg three">${BUYS.map((n) => btn('buy', n, c.buy === n, n ? `${n}-mal` : 'nie')).join('')}</div>${c.buy && c.end ? '<p class="hint">Nachgekaufte Chips werden am Ende abgezogen.</p>' : ''}</section>
<section><h4>Deck</h4><div class="seg two">${DECKS.map((d) => btn('deck', d, c.deck === d, ...DECK[d])).join('')}</div></section>
<section><h4>Hilfe</h4><div class="opts">${btn('help', 1, c.help, `Blatt ansagen: ${c.help ? 'an' : 'aus'}`, 'Jeder sieht bei seinen Karten, was sie wert sind.')}</div></section>
<section><h4>Zugzeit</h4><div class="seg four">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div>${c.timer ? '<p class="hint">Ist die Zeit um, wird für dich geschoben oder gepasst.</p>' : ''}</section>
</div>`;
}
export const applyInput = (c, k, v) => normalize(k === 'help' ? { ...c, help: !c.help } : { ...c, [k]: Number(v) });

export const settings = {
  normalize: (raw) => normalize(raw),
  problems: () => [],
  chips(raw) {
    const c = normalize(raw);
    return [c.end ? `${c.end} Minuten` : 'Bis einer alles hat', `${c.stack} Chips`, c.step ? `Einsätze steigen alle ${c.step} Hände` : 'Einsätze bleiben gleich', ...(c.buy ? [`${c.buy}-mal nachkaufen`] : []), ...(c.deck === 36 ? ['36 Karten'] : []), ...(c.help ? ['Blatt ansagen'] : []), ...(c.timer ? [`${c.timer} s Zugzeit`] : [])];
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
