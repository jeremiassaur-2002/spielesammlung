// Einstellungen im Warteraum (Formular-Klassen der App).
import { normalizeRoll, rollForm } from '../ui/dice.js';
import { DICE, TIMES, normalize, problems, chips } from './config.js';

const seg = (n, k, cur, list) => `<div class="seg ${n}">${list.map(([v, t, sub]) => { const on = cur === v; return `<button type="button" data-k="${k}" data-v="${v === true ? 1 : v === false ? '' : v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</button>`; }).join('')}</div>`;
export function formHTML(c) {
  return `<div class="cfg">
<section><h4>Würfel für jeden</h4>${seg('four', 'dice', c.dice, DICE.map((n) => [n, n]))}</section>
<section><h4>Wer falsch liegt, verliert</h4>${seg('two', 'loss', c.loss, [['eins', 'Einen Würfel'], ['daneben', 'So viele wie daneben']])}<p class="hint">Stimmt ein Gebot ganz genau, verlieren alle außer dem Bieter einen Würfel.</p></section>
<section><h4>Wer darf zweifeln?</h4>${seg('two', 'doubt', c.doubt, [['naechster', 'Nur der Nächste'], ['jeder', 'Jeder', 'Wer zuerst tippt, zählt.']])}</section>
<section><h4>Zeigen und neu würfeln</h4>${seg('two', 'show', c.show, [[false, 'Aus'], [true, 'An', 'Beim Bieten Würfel offen hinlegen, den Rest neu werfen.']])}</section>
<section><h4>Tipps</h4>${seg('two', 'tips', c.tips, [[false, 'Aus'], [true, 'An', 'Vorschlag und Chance in Prozent']])}</section>
<section><h4>Zugzeit</h4>${seg('four', 'time', c.time, TIMES.map((t) => [t, t ? t + ' s' : 'Aus']))}<p class="hint">Ist sie um, spielt ein Computer den Zug.</p></section>
</div>`;
}
export function applyInput(c, k, v) {
  if (k === 'dice' || k === 'time') return normalize({ ...c, [k]: Number(v) });
  if (k === 'show' || k === 'tips') return normalize({ ...c, [k]: !!v });
  return normalize({ ...c, [k]: v });
}
export const settings = {
  normalize: (raw) => normalize(raw),
  problems,
  chips,
  form(el, cfg, onChange) {
    let c = normalize(cfg);
    const roll = document.createElement('div'); const rest = document.createElement('div');
    el.append(roll, rest);
    rollForm(roll, c.roll, (x) => { c = { ...c, roll: normalizeRoll(x) }; onChange(c); });
    const draw = () => { rest.innerHTML = formHTML(c); };
    rest.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b) return;
      const { k, v } = b.dataset;
      c = applyInput(c, k, v);
      draw();
      const again = rest.querySelector(`[data-k="${k}"][data-v="${v}"]`);
      if (again) again.focus({ preventScroll: true });
      onChange(c);
    });
    draw();
  },
};
