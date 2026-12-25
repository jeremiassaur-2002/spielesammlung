// Planetensiedler: Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { TIMERS, normalize, problems, chips } from './config.js';
import { SIZES } from './planet.js';
import { rollForm } from '../ui/dice.js';

const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
const count = (size) => SIZES[size].nums.length + 1;

export function formHTML(c) {
  return `<div class="cfg">
<section><h4>Gewonnen hat, wer zuerst</h4><div class="seg three">${[[10, 'normal'], [8, 'kürzer'], [6, 'schnell']].map(([t, s]) => btn('target', t, c.target === t, `${t} Punkte`, s)).join('')}</div></section>
<section><h4>Größe des Planeten</h4><div class="seg three">${btn('planet', 'auto', c.planet === 'auto', 'Passend', 'ab 5 Spielern groß')}${btn('planet', 'normal', c.planet === 'normal', 'Normal', count('normal') + ' Felder')}${btn('planet', 'gross', c.planet === 'gross', 'Groß', count('gross') + ' Felder')}</div></section>
<section><h4>Form des Planeten</h4><div class="seg two">${btn('world', 'neu', c.world === 'neu', 'Jedes Mal neu')}${btn('world', 'fest', c.world === 'fest', 'Immer derselbe')}</div></section>
<section><h4>Meilensteine</h4><div class="seg two">${btn('goals', 'zufall', c.goals === 'zufall', 'Zufällig', 'drei andere je Partie')}${btn('goals', 'fest', c.goals === 'fest', 'Immer dieselben', 'Tunnel, Landschaften, Grabungen')}</div></section>
<section><h4>Zugzeit</h4><div class="seg four">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div><p class="hint">Ist die Zeit um, wird für dich gewürfelt oder dein Zug beendet.</p></section>
</div>`;
}
export const applyInput = (c, k, v) => normalize({ ...c, [k]: k === 'target' || k === 'timer' ? Number(v) : v });

export const settings = {
  normalize: (raw) => normalize(raw),
  problems: (cfg, n) => problems(cfg, n),
  chips: (cfg, n) => chips(cfg, n),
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
