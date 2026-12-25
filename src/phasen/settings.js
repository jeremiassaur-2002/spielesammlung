// Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { MODES, LENGTHS, ORDERS, SKIPS, TIMERS, normalize, problems, chips } from './config.js';

const MODE = { stock: ['Zuerst oben', 'Nur wer seine Aufgabe schafft, steigt auf.'], punkte: ['Wenigste Punkte', 'Alle steigen nach jeder Runde auf.'] };
const LEN = { 10: 'Das ganze Haus', 7: 'Etwas kürzer', 5: 'Kurze Partie' };
const ORDER = { fest: ['Der Reihe nach', 'Aufgabe 1 zuerst, dann 2 und so weiter.'], frei: ['Frei wählen', 'Jeder legt aus, welche offene Aufgabe passt.'] };
const SKIP = { wahl: ['Aussuchen', 'Wer sie ablegt, sucht aus.'], naechster: ['Der Nächste', 'Ohne Auswahl.'] };
const FLAGS = { hint: ['Hilfe beim Auslegen', '„Auslegen“ leuchtet auf und schlägt Karten vor.'], swap: ['Joker tauschen', 'Echte Karte hinlegen und den Joker auf die Hand nehmen.'] };
const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
const seg = (cols, list) => `<div class="seg ${cols}">${list.join('')}</div>`;

export function formHTML(c) {
  const stock = c.mode === 'stock';
  return `<div class="cfg">
<section><h4>Wer gewinnt?</h4>${seg('two', MODES.map((k) => btn('mode', k, c.mode === k, ...MODE[k])))}</section>
<section><h4>Dauer</h4>${seg('three', LENGTHS.map((n) => btn('length', n, c.length === n, stock ? `${n} Stockwerke` : `${n} Runden`, LEN[n])))}</section>
${stock ? `<section><h4>Aufgaben</h4>${seg('two', ORDERS.map((k) => btn('order', k, c.order === k, ...ORDER[k])))}</section>` : ''}
<section><h4>Wen trifft „Aussetzen“?</h4>${seg('two', SKIPS.map((k) => btn('skip', k, c.skip === k, ...SKIP[k])))}</section>
<section><h4>Regeln</h4><div class="opts">${Object.keys(FLAGS).map((k) => btn('flag', k, c[k], `${FLAGS[k][0]}: ${c[k] ? 'an' : 'aus'}`, FLAGS[k][1])).join('')}</div></section>
<section><h4>Zugzeit</h4>${seg('four', TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')))}<p class="hint">Ist die Zeit um, spielt der Computer diesen einen Zug.</p></section>
</div>`;
}

export function applyInput(c, k, v) {
  if (k === 'flag') return normalize({ ...c, [v]: !c[v] });
  return normalize({ ...c, [k]: k === 'length' || k === 'timer' ? Number(v) : v });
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
