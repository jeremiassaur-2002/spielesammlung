// Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { rollForm } from '../ui/dice.js';
import { SHUT, TIMERS, chips, normalize, problems } from './config.js';

const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;

export function formHTML(c) {
  return `<div class="cfg"><section><h4>Wann kommt eine Haube auf einen Teller?</h4><div class="opts">${Object.keys(SHUT).map((k) => btn('shut', k, c.shut === k, SHUT[k].name, SHUT[k].text)).join('')}</div></section>
<section><h4>Hilfe</h4><div class="opts">${btn('chance', '', c.chance, `Chance in Prozent: ${c.chance ? 'an' : 'aus'}`, 'Zeigt allen, wie wahrscheinlich der nächste Wurf gut geht.')}</div></section>
<section><h4>Zugzeit</h4><div class="seg four">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div><p class="hint">Gilt für jeden Wurf. Läuft sie ab, spielt ein Computer den Zug zu Ende.</p></section></div>`;
}

export function applyInput(c, k, v) {
  if (k === 'chance') return normalize({ ...c, chance: !c.chance });
  if (k === 'shut') return Object.hasOwn(SHUT, v) ? normalize({ ...c, shut: v }) : c;
  if (k === 'timer') return normalize({ ...c, timer: Number(v) });
  return c;
}

export const settings = {
  normalize: (raw) => normalize(raw),
  problems,
  chips,
  form(el, cfg, onChange) {
    let c = normalize(cfg);
    el.innerHTML = '<div></div>';
    const box = el.firstElementChild;
    const draw = () => { box.innerHTML = formHTML(c); };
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
    rollForm(el, c.roll, (roll) => { c = { ...c, roll }; onChange(c); });
    onChange(c);
  },
};
