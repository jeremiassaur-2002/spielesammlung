// Mühle: Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { normalize } from './rules.js';

const BOTH = 'Gilt für beide. Der andere sieht, wenn du einen Tipp nimmst.';
const FORM = {
  springen: { title: 'Mit nur noch drei Steinen springen', opts: { ja: 'Ja', nein: 'Nein' }, hint: { ja: 'Wer nur noch drei hat, darf auf jeden freien Punkt.', nein: 'Auch mit dreien geht es nur bis zum nächsten Punkt.' } },
  doppel: { title: 'Zwei Mühlen mit einem Zug', opts: { eins: 'Einen wegnehmen', zwei: 'Zwei wegnehmen' } },
  tipps: { title: 'Tipps', opts: { aus: 'Aus', drei: '3 pro Runde', immer: 'Immer' }, hint: { aus: 'Gilt für beide.', drei: BOTH, immer: BOTH } },
};
export const formHTML = (c) => `<div class="cfg">${Object.entries(FORM).map(([k, f]) => `<section><h4>${f.title}</h4><div class="seg ${Object.keys(f.opts).length === 3 ? 'three' : 'two'}">${Object.entries(f.opts).map(([x, name]) => `<button type="button" data-k="${k}" data-v="${x}" class="${c[k] === x ? 'on' : ''}" aria-pressed="${c[k] === x}"><b>${name}</b></button>`).join('')}</div>${f.hint ? `<p class="hint">${f.hint[c[k]]}</p>` : ''}</section>`).join('')}</div>`;

export const settings = {
  normalize,
  problems: () => [],
  chips(cfg) {
    const c = normalize(cfg);
    return [c.springen === 'ja' ? 'Mit dreien springen' : 'Ohne Springen', c.doppel === 'zwei' ? 'Doppelmühle nimmt zwei' : 'Doppelmühle nimmt eins', { aus: 'Ohne Tipps', drei: '3 Tipps pro Runde', immer: 'Tipps, so oft ihr wollt' }[c.tipps]];
  },
  form(el, cfg, onChange) {
    let c = normalize(cfg);
    const draw = () => { el.innerHTML = formHTML(c); };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b || !el.contains(b)) return;
      c = normalize({ ...c, [b.dataset.k]: b.dataset.v });
      draw();
      const again = el.querySelector(`[data-k="${b.dataset.k}"][data-v="${b.dataset.v}"]`);
      if (again) again.focus({ preventScroll: true });
      onChange(c);
    });
    draw();
    onChange(c);
  },
};
