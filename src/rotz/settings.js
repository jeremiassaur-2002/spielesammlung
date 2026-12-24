// Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { ROUNDS, TIMERS, PICKS, normalize } from './config.js';

const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
const PICK = { selbst: ['Selbst aussuchen', 'Name und Gesicht wählt jeder vor der ersten Runde'], zufall: ['Zufällig', 'Es geht sofort los'] };
const MIN = { 2: 'kurz', 3: 'normal', 4: 'lang' };

export function formHTML(c) {
  return `<div class="cfg">
<section><h4>Humor</h4><div class="seg two">${btn('humor', 'h', c.h, `Harmlos: ${c.h ? 'an' : 'aus'}`, 'Für alle, auch mit Kindern')}${btn('humor', 'd', c.d, `Derb ab 18: ${c.d ? 'an' : 'aus'}`, 'Flüche, Klo und fertige Eltern')}</div>${c.h && c.d ? '<p class="hint">Beide Stapel werden gemischt.</p>' : ''}</section>
<section><h4>Das eigene Kind</h4><div class="seg two">${PICKS.map((k) => btn('pick', k, c.pick === k, ...PICK[k])).join('')}</div></section>
<section><h4>Runden je Alter</h4><div class="seg three">${ROUNDS.map((n) => btn('rounds', n, c.rounds === n, n, MIN[n])).join('')}</div><p class="hint">Es gibt vier Alter, also ${c.rounds * 4} Runden.</p></section>
<section><h4>Zugzeit</h4><div class="seg four">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div>${c.timer ? '<p class="hint">Ist die Zeit um, zieht ein Computer für dich.</p>' : ''}</section>
</div>`;
}

// Den letzten eingeschalteten Humor kann man nicht ausschalten, dann springt der andere an.
export function applyInput(c, k, v) {
  if (k === 'humor') { const x = { ...c, [v]: !c[v] }; if (!x.h && !x.d) x[v === 'h' ? 'd' : 'h'] = true; return normalize(x); }
  return normalize({ ...c, [k]: k === 'pick' ? v : Number(v) });
}

export const settings = {
  normalize: (raw) => normalize(raw),
  problems: () => [],
  chips(raw) {
    const c = normalize(raw);
    return [c.h && c.d ? 'Harmlos und derb (ab 18)' : c.d ? 'Nur derb (ab 18)' : 'Harmloser Humor', `4 × ${c.rounds} Runden`, ...(c.pick === 'zufall' ? ['Kinder zufällig'] : []), ...(c.timer ? [`${c.timer} s Zugzeit`] : [])];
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
