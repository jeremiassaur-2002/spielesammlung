// Schach: Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { normalize } from './rules.js';

const FORM = {
  uhr: { title: 'Schachuhr', opts: { aus: 'Ohne', 5: '5 Min.', 10: '10 Min.', 15: '15 Min.' }, hint: (w) => (w === 'aus' ? 'Jeder überlegt, so lange er will.' : `Jeder hat ${w} Minuten für die ganze Partie. Wer keine Zeit mehr hat, verliert.`) },
  felder: { title: 'Zeigen, wohin eine Figur darf', opts: { an: 'Ja', aus: 'Nein' }, hint: (w) => (w === 'an' ? 'Tippt man eine Figur an, erscheinen Punkte auf den Feldern.' : 'Für Leute, die die Regeln kennen. Verbotene Züge gehen trotzdem nicht.') },
  tipps: { title: 'Tipps', opts: { aus: 'Aus', an: 'An' }, hint: (w) => (w === 'an' ? 'Wer dran ist, kann sich einen guten Zug zeigen lassen.' : 'Jeder spielt ohne Hilfe.') },
  zurueck: { title: 'Zug zurücknehmen', opts: { aus: 'Nein', an: 'Mit Erlaubnis' }, hint: (w) => (w === 'an' ? 'Der andere muss zustimmen. Der Computer sagt immer Ja.' : 'Was gezogen ist, bleibt gezogen.') },
};
const NAMES = { 2: 'two', 4: 'four' };
const ORDER = { uhr: ['aus', '5', '10', '15'] };
export const formHTML = (c) => `<div class="cfg">${Object.entries(FORM).map(([k, f]) => `<section><h4>${f.title}</h4><div class="seg ${NAMES[Object.keys(f.opts).length]}">${(ORDER[k] || Object.keys(f.opts)).map((x) => `<button type="button" data-k="${k}" data-v="${x}" class="${c[k] === x ? 'on' : ''}" aria-pressed="${c[k] === x}"><b>${f.opts[x]}</b></button>`).join('')}</div><p class="hint">${f.hint(c[k])}</p></section>`).join('')}
<p class="hint">Wer in der ersten Partie Weiß hat, wird ausgelost, danach wechselt es. Die Farben vom Brett stellt jeder im Spiel für sein eigenes Handy ein, oben links im Menü.</p></div>`;

export const settings = {
  normalize,
  problems: () => [],
  chips(cfg) {
    const c = normalize(cfg);
    return [c.uhr === 'aus' ? 'Ohne Uhr' : `${c.uhr} Minuten für jeden`, ...(c.felder === 'aus' ? ['Züge werden nicht gezeigt'] : []), ...(c.tipps === 'an' ? ['Mit Tipps'] : []), ...(c.zurueck === 'an' ? ['Zurücknehmen erlaubt'] : [])];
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
