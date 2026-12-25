// Einstellungen im Warteraum (nutzt die Formular-Klassen der App).
import { JANEIN, RUNDEN, TIMERS, normalize } from './config.js';

const btn = (k, v, on, title, sub = '') => `<button type="button" data-k="${k}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
const ja = (c, k, title, sub) => btn(k, 1, c[k], `${title}: ${c[k] ? 'an' : 'aus'}`, sub);

export function formHTML(c) {
  return `<div class="cfg">
<section><h4>Blatt</h4><div class="seg two">${btn('blatt', 'franz', c.blatt === 'franz', 'Französisch', 'Kreuz, Pik, Herz, Karo')}${btn('blatt', 'deutsch', c.blatt === 'deutsch', 'Deutsch', 'Eichel, Laub, Herz, Schellen')}</div></section>
<section><h4>Runden</h4><div class="seg three">${RUNDEN.map((r) => btn('runden', r, c.runden === r, r)).join('')}</div><p class="hint">In einer Runde gibt jeder einmal. Zu dritt ${c.runden === 1 ? 'ist 1 Runde' : `sind ${c.runden} Runden`} also ${c.runden * 3} Spiele.</p></section>
<section><h4>Punkte</h4><div class="opts">${btn('zaehl', 'einfach', c.zaehl === 'einfach', 'Einfach', 'Nur wer allein spielt, gewinnt oder verliert Punkte.')}${btn('zaehl', 'turnier', c.zaehl === 'turnier', 'Wie im Turnier', 'Gewonnen 50 dazu, verloren 50 weniger und 40 für jeden anderen, ab vier Leuten 30.')}</div></section>
<section><h4>Hilfen</h4><div class="opts">${ja(c, 'hilfe', 'Reizhilfe', 'Jeder sieht, wie weit sein eigenes Blatt reicht.')}${ja(c, 'augen', 'Augen mitzählen', 'Sonst zählt jeder selbst.')}</div></section>
<section><h4>Zusatzregeln</h4><div class="opts">${ja(c, 'ramsch', 'Ramsch', 'Passen alle, verliert, wer die meisten Augen macht.')}${ja(c, 'kontra', 'Kontra und Re', 'Verdoppelt das Spiel, Re noch einmal.')}${ja(c, 'bock', 'Bockrunden', 'Nach 60 zu 60, Grand Hand oder Re zählt eine Runde doppelt.')}</div></section>
<section><h4>Zugzeit</h4><div class="seg four">${TIMERS.map((t) => btn('timer', t, c.timer === t, t ? t + ' s' : 'Aus')).join('')}</div>${c.timer ? '<p class="hint">Ist die Zeit um, passt das Handy oder legt eine Karte. Zum Drücken gibt es doppelt so viel Zeit.</p>' : ''}</section>
</div>`;
}
export const applyInput = (c, k, v) => normalize(JANEIN.includes(k) ? { ...c, [k]: !c[k] } : { ...c, [k]: ['blatt', 'zaehl'].includes(k) ? v : Number(v) });

export const settings = {
  normalize: (raw) => normalize(raw),
  problems: () => [],
  chips(raw) {
    const c = normalize(raw);
    return [c.runden === 1 ? '1 Runde' : `${c.runden} Runden`, c.blatt === 'deutsch' ? 'Deutsches Blatt' : 'Französisches Blatt', ...(c.zaehl === 'turnier' ? ['Turnierzählung'] : []), ...(c.hilfe ? ['Reizhilfe'] : []), ...(c.augen ? [] : ['Augen selbst zählen']), ...(c.ramsch ? ['Ramsch'] : []), ...(c.kontra ? ['Kontra und Re'] : []), ...(c.bock ? ['Bockrunden'] : []), ...(c.timer ? [`${c.timer} s Zugzeit`] : [])];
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
