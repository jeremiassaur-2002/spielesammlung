// Kugelschieber: Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { normalize } from './rules.js';
import { QUIET } from './scholle.js';
import { startIcon } from './art.js';

const FORM = {
  ziel: { title: 'Wer gewinnt?', opts: { sechs: 'Sechs im Wasser', vier: 'Vier im Wasser' }, hint: { sechs: 'Die normale Runde.', vier: 'Für eine kurze Runde.' } },
  start: { title: 'Aufstellung', opts: { kolonie: 'Kolonie', fluegel: 'Flügel', gemischt: 'Gemischt', los: 'Auslosen' }, icon: startIcon, hint: { kolonie: 'Jeder steht dicht zusammen auf seiner Seite.', fluegel: 'Jeder steht am Rand und hat vorn eine Lücke.', gemischt: 'Beide stehen durcheinander, es kracht sofort.', los: 'Jede Runde wird neu gelost.' } },
  rand: { title: 'Wenn lange keiner ins Wasser fällt', opts: { bricht: 'Rand bricht ab', aus: 'Nichts passiert' }, hint: { bricht: `Nach ${QUIET} Zügen ohne Platscher verschwindet der äußere Ring. Vorher gibt es Risse.`, aus: 'Die Scholle bleibt ganz. Eine Runde kann dann sehr lang werden.' } },
};
const NAMES = { 2: 'two', 4: 'four' };
export const formHTML = (c) => `<div class="cfg">${Object.entries(FORM).map(([k, f]) => `<section><h4>${f.title}</h4><div class="seg ${NAMES[Object.keys(f.opts).length]}">${Object.entries(f.opts).map(([x, name]) => `<button type="button" data-k="${k}" data-v="${x}" class="${c[k] === x ? 'on' : ''}" aria-pressed="${c[k] === x}">${f.icon ? f.icon(x) : ''}<b>${name}</b></button>`).join('')}</div><p class="hint">${f.hint[c[k]]}</p></section>`).join('')}
<p class="hint">Bunt oder Schwarz-Weiß stellt jeder im Spiel für sein eigenes Handy ein, oben links im Menü.</p></div>`;

export const settings = {
  normalize,
  problems: () => [],
  chips(cfg) {
    const c = normalize(cfg);
    return [FORM.ziel.opts[c.ziel], c.start === 'los' ? 'Aufstellung ausgelost' : `Aufstellung ${FORM.start.opts[c.start]}`, c.rand === 'bricht' ? 'Rand bricht ab' : 'Rand bleibt'];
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
