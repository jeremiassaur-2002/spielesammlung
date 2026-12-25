// Einstellungen im Warteraum: Powerups an und aus, Verbindungsart.
import { nameOf } from '../names.js';
import { POWERS, POWER_IDS, GROUPS, normalizeCfg, powersOn, goalFor } from './rules.js';
import { drawPower } from './icons.js';

export const settings = {
  normalize: (cfg) => normalizeCfg(cfg),
  chips(cfg) {
    const n = powersOn(cfg).length;
    return [n === POWER_IDS.length ? 'Alle Powerups' : n ? n + ' von ' + POWER_IDS.length + ' Powerups' : 'Ohne Powerups', '10 Punkte je Gegner', normalizeCfg(cfg).direct ? 'Handys direkt verbunden' : 'Über Vermittler'];
  },
  problems: (cfg, n) => (n < 2 ? [nameOf('kurve') + ' braucht mindestens 2 Personen.'] : n > 6 ? [nameOf('kurve') + ' geht mit höchstens 6 Personen.'] : []),

  form(el, cfg, onChange) {
    let c = normalizeCfg(cfg);
    const paint = () => {
      const on = new Set(powersOn(c));
      const tog = (id) => `<button type="button" class="${on.has(id) ? 'on' : ''}" data-pow="${id}" aria-pressed="${on.has(id)}"><canvas width="96" height="96" aria-hidden="true"></canvas><b>${POWERS[id].name}</b></button>`;
      el.innerHTML = `<div class="cfg kv-cfg">
        <section><h4>Powerups</h4><div class="seg two"><button type="button" data-all="1" class="${on.size === POWER_IDS.length ? 'on' : ''}"><b>Alle an</b></button><button type="button" data-all="0" class="${on.size ? '' : 'on'}"><b>Alle aus</b><small>klassisch</small></button></div></section>
        ${GROUPS.map(([g, title]) => `<section><h4>${title}</h4><div class="kv-pows">${POWER_IDS.filter((id) => POWERS[id].group === g).map(tog).join('')}</div></section>`).join('')}
        <section><h4>Verbindung</h4><div class="seg two"><button type="button" data-direct="1" class="${c.direct ? 'on' : ''}" aria-pressed="${c.direct}"><b>Direkt</b><small>am schnellsten</small></button><button type="button" data-direct="0" class="${c.direct ? '' : 'on'}" aria-pressed="${!c.direct}"><b>Über Vermittler</b><small>etwas träger</small></button></div>
        <p class="hint">Direkt heißt von Handy zu Handy. Der Spielleiter könnte dabei technisch die IP-Adressen der anderen sehen und sie seine. Klappt es in einem Netz nicht, geht es von selbst über die Vermittler.</p></section>
        <p class="hint">Ziel: 10 Punkte je Gegner (zu dritt also ${goalFor(3)}) und 2 Punkte Vorsprung. Nach „Achtung, die Kurve!“ von Eigil Nikolajsen, <a href="https://achtung.life" target="_blank" rel="noopener">achtung.life</a>, <a href="src/kurve/LIZENZ-achtung.txt" target="_blank">MIT-Lizenz</a>.</p>
      </div>`;
      el.querySelectorAll('canvas').forEach((cv) => {
        const x = cv.getContext('2d');
        x.translate(48, 48);
        drawPower(x, cv.parentElement.dataset.pow, 44);
      });
    };
    const set = (patch) => { c = normalizeCfg({ ...c, ...patch }); onChange(c); paint(); };
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b || !el.contains(b)) return;
      const d = b.dataset;
      if (d.pow) set({ off: c.off.includes(d.pow) ? c.off.filter((x) => x !== d.pow) : [...c.off, d.pow] });
      else if (d.all) set({ off: d.all === '1' ? [] : [...POWER_IDS] });
      else if (d.direct) set({ direct: d.direct === '1' });
    };
    paint();
  },
};
