// Budenbesitzer: Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { MINUTES, TIMERS, START_CASH, normalize, problems, chips } from './config.js';
import { rollForm } from '../ui/dice.js';

const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
export function formHTML(c) {
  return `<div class="cfg">
<section><h4>Wann ist Schluss?</h4><div class="seg two">${btn('end', 'zeit', c.end === 'zeit', 'Nach Zeit', 'der Reichste gewinnt')}${btn('end', 'letzter', c.end === 'letzter', 'Bis einer übrig ist', 'alle anderen sind pleite')}</div>
${c.end === 'zeit' ? `<div class="seg four bmin">${MINUTES.map((m) => btn('minutes', m, c.minutes === m, `${m} min`)).join('')}</div>` : '<p class="hint">Das kann lange dauern. Ab Runde 30 steigt der Eintritt, damit es ein Ende findet.</p>'}</section>
<section><h4>Eine Bude wird nicht gekauft</h4><div class="seg three">${btn('auction', 'verdeckt', c.auction === 'verdeckt', 'Verdeckt bieten', 'alle einmal')}${btn('auction', 'offen', c.auction === 'offen', 'Reihum bieten', 'immer höher')}${btn('auction', 'aus', c.auction === 'aus', 'Bleibt frei', 'schneller')}</div></section>
<section><h4>Spiegellabyrinth</h4><div class="seg two">${btn('mirror', 'rueck', c.mirror === 'rueck', 'Rückwärts', 'beim nächsten Wurf')}${btn('mirror', 'aussetzen', c.mirror === 'aussetzen', 'Aussetzen', 'einmal')}</div></section>
<section><h4>Spendenhut auf der Festwiese</h4><div class="seg two">${btn('hat', 'false', !c.hat, 'Aus')}${btn('hat', 'true', c.hat, 'An', 'wer dort landet, bekommt ihn')}</div></section>
<section><h4>Startgeld</h4><div class="seg three">${START_CASH.map((n, i) => btn('cash', n, c.cash === n, `${n} Taler`, ['knapp', 'normal', 'reichlich'][i])).join('')}</div></section>
<section><h4>Zugzeit</h4><div class="seg four">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div><p class="hint">Ist die Zeit um, wird für dich gewürfelt oder dein Zug beendet.</p></section>
</div>`;
}
const NUMBERS = new Set(['minutes', 'cash', 'timer']);
export const applyInput = (c, k, v) => normalize({ ...c, [k]: NUMBERS.has(k) ? Number(v) : k === 'hat' ? v === 'true' : v });

export const settings = {
  normalize: (raw) => normalize(raw),
  problems: (cfg, n) => problems(cfg, n),
  chips: (cfg) => chips(cfg),
  form(el, cfg, onChange) {
    let c = normalize(cfg);
    const box = document.createElement('div');
    const draw = () => { box.innerHTML = formHTML(c); };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b) return;
      const { k, v } = b.dataset;
      c = applyInput(c, k, v);
      draw();
      const again = box.querySelector(`[data-k="${k}"][data-v="${v}"]`);
      if (again) again.focus({ preventScroll: true });
      onChange(c);
    });
    draw();
    el.appendChild(box);
    rollForm(el, c.roll, (roll) => { c = normalize({ ...c, roll }); onChange(c); });
    onChange(c);
  },
};
