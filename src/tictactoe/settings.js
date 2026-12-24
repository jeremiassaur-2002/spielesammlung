// Tic Tac Toe: Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { normalize } from './rules.js';

const FORM = {
  fassung: { title: 'Fassung', opts: { klassisch: 'Klassisch', gross: 'Groß' }, hint: { klassisch: 'Drei mal drei Kästchen, drei in einer Reihe gewinnen.', gross: 'Neun kleine Felder in einem großen. Dein Kästchen bestimmt, in welches Feld der andere muss.' } },
  voll: { title: 'Wenn keiner drei Felder in einer Reihe hat', opts: { remis: 'Unentschieden', mehr: 'Mehr Felder gewinnt' }, only: (c) => c.fassung === 'gross' },
  tipps: { title: 'Tipps', opts: { aus: 'Aus', drei: '3 pro Runde', immer: 'Immer' }, hint: { aus: 'Gilt für beide.', drei: 'Gilt für beide. Der andere sieht, wenn du einen Tipp nimmst.', immer: 'Gilt für beide. Der andere sieht, wenn du einen Tipp nimmst.' } },
};

export const formHTML = (c) => `<div class="cfg">${Object.entries(FORM).filter(([, f]) => !f.only || f.only(c)).map(([k, f]) => `<section><h4>${f.title}</h4><div class="seg ${Object.keys(f.opts).length === 3 ? 'three' : 'two'}">${Object.entries(f.opts).map(([x, name]) => `<button type="button" data-k="${k}" data-v="${x}" class="${c[k] === x ? 'on' : ''}" aria-pressed="${c[k] === x}"><b>${name}</b></button>`).join('')}</div>${f.hint ? `<p class="hint">${f.hint[c[k]]}</p>` : ''}</section>`).join('')}
<p class="hint">Seinen Stift sucht sich jeder im Spiel selbst aus: einfach auf den eigenen Namen tippen.</p></div>`;

export const settings = {
  normalize,
  problems: () => [],
  chips(cfg) {
    const c = normalize(cfg);
    return [c.fassung === 'gross' ? 'Große Fassung' : 'Klassisch', ...(c.fassung === 'gross' && c.voll === 'mehr' ? ['Mehr Felder gewinnt'] : []), { aus: 'Ohne Tipps', drei: '3 Tipps pro Runde', immer: 'Tipps, so oft ihr wollt' }[c.tipps]];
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
