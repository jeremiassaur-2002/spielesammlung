// Schiffe: Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { normalize } from './rules.js';

const FORM = {
  flotte: { title: 'Flotte', opts: { zehn: 'Zehn Boote', fuenf: 'Fünf Boote' }, hint: { zehn: 'Ein Fünfer, zwei Vierer, drei Dreier und vier Zweier.', fuenf: 'Ein Fünfer, ein Vierer, zwei Dreier und ein Zweier, für eine kurze Runde.' } },
  abstand: { title: 'Dürfen sich Boote berühren?', opts: { ja: 'Nein, mit Abstand', nein: 'Ja' }, hint: { ja: 'Um jedes Boot bleibt ein Feld frei, auch über Eck.', nein: 'Boote dürfen direkt nebeneinander liegen. Treffer sind dann schwerer zu deuten.' } },
  nochmal: { title: 'Nach einem Treffer', opts: { ja: 'Nochmal schießen', nein: 'Der andere ist dran' } },
  tipps: { title: 'Tipps', opts: { aus: 'Aus', an: 'An' }, hint: { aus: 'Gilt für beide.', an: 'Gilt für beide. Ein Knopf zeigt ein gutes Feld zum Schießen.' } },
};

export const formHTML = (c) => `<div class="cfg">${Object.entries(FORM).map(([k, f]) => `<section><h4>${f.title}</h4><div class="seg two">${Object.entries(f.opts).map(([x, name]) => `<button type="button" data-k="${k}" data-v="${x}" class="${c[k] === x ? 'on' : ''}" aria-pressed="${c[k] === x}"><b>${name}</b></button>`).join('')}</div>${f.hint ? `<p class="hint">${f.hint[c[k]]}</p>` : ''}</section>`).join('')}</div>`;

export const settings = {
  normalize,
  problems: () => [],
  chips(cfg) {
    const c = normalize(cfg);
    return [FORM.flotte.opts[c.flotte], c.abstand === 'ja' ? 'Mit Abstand' : 'Boote dürfen sich berühren', c.nochmal === 'ja' ? 'Nach Treffer nochmal' : 'Immer abwechselnd', c.tipps === 'an' ? 'Mit Tipps' : 'Ohne Tipps'];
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
