// Einstellungen im Warteraum (Formular-Klassen der App).
import { RUNDEN, ANZAHL, FEHLER, ZEITEN, normalize, problems, chips } from './config.js';

const seg = (n, k, cur, list) => `<div class="seg ${n}">${list.map(([v, t, sub]) => { const on = cur === v; return `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</button>`; }).join('')}</div>`;
export function formHTML(c) {
  return `<div class="cfg">
<section><h4>Bild</h4>${seg('two', 'bild', c.bild, [['maennchen', 'Männchen', 'wächst bei jedem Fehler'], ['schneemann', 'Schneemann', 'schmilzt bei jedem Fehler']])}</section>
<section><h4>Woher kommen die Wörter?</h4>${seg('two', 'quelle', c.quelle, [['reihum', 'Von euch', 'reihum denkt sich einer eins aus'], ['computer', 'Vom Computer', 'alle raten mit']])}</section>
${c.quelle === 'computer'
    ? `<section><h4>Wie viele Wörter?</h4>${seg('four', 'anzahl', c.anzahl, ANZAHL.map((n) => [n, n]))}</section>
<section><h4>Wie schwer?</h4>${seg('three', 'schwere', c.schwere, [['leicht', 'Leicht'], ['mittel', 'Mittel'], ['schwer', 'Schwer']])}</section>`
    : `<section><h4>Wörter von jedem</h4>${seg('three', 'runden', c.runden, RUNDEN.map((n) => [n, n]))}</section>`}
<section><h4>Fehler, bis es vorbei ist</h4>${seg('three', 'fehler', c.fehler, FEHLER.map((n) => [n, n]))}</section>
<section><h4>Nach einem richtigen Buchstaben</h4>${seg('two', 'weiter', c.weiter, [['naechster', 'Der Nächste'], ['nochmal', 'Derselbe nochmal']])}</section>
<section><h4>Zugzeit</h4>${seg('four', 'zeit', c.zeit, ZEITEN.map((t) => [t, t ? t + ' s' : 'Aus']))}<p class="hint">Ist sie um, rät ein Computer für dich.${c.quelle === 'computer' ? '' : ' Zum Ausdenken eines Worts sind es 90 Sekunden.'}</p></section>
</div>`;
}
const ZAHL = ['runden', 'anzahl', 'fehler', 'zeit'];
export const applyInput = (c, k, v) => normalize({ ...c, [k]: ZAHL.includes(k) ? Number(v) : v });
export const settings = {
  normalize: (raw) => normalize(raw),
  problems,
  chips,
  form(el, cfg, onChange) {
    let c = normalize(cfg);
    const draw = () => { el.innerHTML = formHTML(c); };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b) return;
      const { k, v } = b.dataset;
      c = applyInput(c, k, v);
      draw();
      const again = el.querySelector(`[data-k="${k}"][data-v="${v}"]`);
      if (again) again.focus({ preventScroll: true });
      onChange(c);
    });
    draw();
  },
};
