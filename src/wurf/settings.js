// Noch ein Wurf: Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { rollForm } from '../ui/dice.js';
import { PEAKS, TIMERS, RULES, WORDS, normalize, problems, chips } from './config.js';

const DAUER = { 2: 'kurz', 3: 'normal', 4: 'lang' };
const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;

export function formHTML(c) {
  let h = '<div class="cfg">';
  h += `<section><h4>Wie viele Gipfel gewinnen?</h4><div class="seg three">${PEAKS.map((n) => btn('peaks', n, c.peaks === n, WORDS[n], DAUER[n])).join('')}</div></section>`;
  h += `<section><h4>Regeln</h4><div class="opts">${Object.keys(RULES).map((k) => btn('rule', k, c[k], `${RULES[k].name}: ${c[k] ? 'an' : 'aus'}`, RULES[k].on)).join('')}</div></section>`;
  h += `<section><h4>Zugzeit</h4><div class="seg four">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div><p class="hint">Gilt für jeden Wurf. Läuft sie ab, spielt ein Computer den Zug zu Ende.</p></section>`;
  return h + '</div>';
}

export function applyInput(c, k, v) {
  if (k === 'rule') return Object.hasOwn(RULES, v) ? normalize({ ...c, [v]: !c[v] }) : c;
  if (k === 'peaks' || k === 'timer') return normalize({ ...c, [k]: Number(v) });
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
