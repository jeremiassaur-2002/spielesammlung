// Uno: Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { VARIANTS, VARIANT_INFO, RULES, RULE_INFO, TARGETS, TIMERS, STAND_INS, normalize, withVariant, problems, chips } from './config.js';

const NAMES = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' };
const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;

export function formHTML(c) {
  let h = '<div class="cfg">';
  h += `<section><h4>Version</h4><div class="seg two">${VARIANTS.map((v) => btn('variant', v, c.variant === v, VARIANT_INFO[v].name, VARIANT_INFO[v].short)).join('')}</div></section>`;
  h += `<section><h4>Hausregeln</h4><div class="opts">${[...Object.keys(RULES[c.variant]), 'uno'].map((k) => btn('rule', k, c[k], `${RULE_INFO[k].name}: ${c[k] ? 'an' : 'aus'}`, RULE_INFO[k].on)).join('')}</div></section>`;
  h += `<section><h4>Dauer</h4><div class="seg two">${btn('length', 'runde', c.length === 'runde', 'Einzelne Runde', 'Danach ist Schluss oder ihr spielt noch eine.')}${btn('length', 'punkte', c.length === 'punkte', 'Nach Punkten', 'Restkarten der anderen zählen für den Gewinner.')}</div>`;
  if (c.length === 'punkte') h += `<div class="seg three" style="margin-top:6px">${TARGETS.map((t) => btn('target', t, c.target === t, 'Bis ' + t)).join('')}</div>`;
  h += '</section>';
  h += `<section><h4>Zugzeit</h4><div class="seg five">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div></section>`;
  h += `<section><h4>Vertretung</h4><div class="seg three">${STAND_INS.map((l) => btn('standIn', l, c.standIn === l, NAMES[l])).join('')}</div><p class="hint">So spielt der Computer für jemanden, der die Verbindung verliert oder dessen Zugzeit abläuft.</p></section>`;
  return h + '</div>';
}

export function applyInput(c, k, v) {
  if (k === 'variant') return withVariant(c, v);
  if (k === 'rule') return normalize({ ...c, [v]: !c[v] });
  if (k === 'target' || k === 'timer') return normalize({ ...c, [k]: Number(v) });
  if (k === 'length' || k === 'standIn') return normalize({ ...c, [k]: v });
  return c;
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
