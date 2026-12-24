// Einstellungen im Warteraum (Formular-Klassen der App).
import { normalizeRoll, rollForm } from '../ui/dice.js';
import { nameOf } from '../names.js';
import { LIVES, TIMES, normalize, problems, chips } from './config.js';
import { esc } from './text.js';

const seg = (n, k, cur, list) => `<div class="seg ${n}">${list.map(([v, t, sub]) => { const on = cur === v; return `<button type="button" data-k="${k}" data-v="${v === true ? 1 : v === false ? '' : v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</button>`; }).join('')}</div>`;
export function formHTML(c) {
  const top = esc(nameOf('maexchen'));
  return `<div class="cfg">
<section><h4>Leben für jeden</h4>${seg('five', 'lives', c.lives, LIVES.map((n) => [n, n]))}</section>
<section><h4>${top} gelogen und erwischt</h4>${seg('two', 'lie', c.lie, [[1, 'Kostet 1 Leben'], [2, 'Kostet 2 Leben']])}<p class="hint">Wer ein echtes ${top} anzweifelt, verliert immer zwei Leben. Wer es glaubt, verliert eins.</p></section>
<section><h4>Ungesehen weitergeben</h4>${seg('two', 'blind', c.blind, [[false, 'Aus'], [true, 'An', 'Ohne Nachsehen mehr ansagen, statt selbst zu würfeln.']])}</section>
<section><h4>Zugzeit</h4>${seg('four', 'time', c.time, TIMES.map((t) => [t, t ? t + ' s' : 'Aus']))}<p class="hint">Ist sie um, spielt ein Computer den Zug.</p></section>
</div>`;
}
export const applyInput = (c, k, v) => normalize({ ...c, [k]: k === 'blind' ? !!v : Number(v) });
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
